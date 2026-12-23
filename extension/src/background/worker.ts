import type { AnalyzeRequest, EventRequest, ReportRequest, WatchlistIncidentRequest } from "@besafe/shared";
import type { LocalModel } from "../ai/localModel";
import type { AiVerdict, BackgroundMessage, ExtensionStatus, ReportResult, RulesState } from "../messages";
import { redactPersonalInfo } from "../../../packages/shared/src/redaction";
import { analyzeText } from "./analysis";
import { ApiError, type Api } from "./api";
import { createEventQueue } from "./events";
import { readOffReminderDone, readSaved, save, saveOffReminderDone } from "./storage";
import { tellInstagramTabs } from "./tabs";

export const REFRESH_ALARM = "refresh-rules";
const REFRESH_MINUTES = 5;

/** The logic of the service worker. index.ts connects it to Chrome's events. */
export function createWorker(api: Api, model: LocalModel) {
  let refreshing: Promise<boolean> | null = null;
  let reminding: Promise<boolean> = Promise.resolve(false);
  const events = createEventQueue((event) => rememberOnline(api.sendEvent(event)));

  /** Remembers if the server could be reached, for the "offline" notice in the popup. */
  async function rememberOnline<T>(request: Promise<T>): Promise<T> {
    try {
      const answer = await request;
      await save({ online: true });
      return answer;
    } catch (error) {
      if (error instanceof ApiError) await save({ online: error.reachedServer });
      throw error;
    }
  }

  /** Asks the server for newer rules. When that fails, the saved copy stays. */
  function refreshRules(): Promise<boolean> {
    refreshing ??= downloadRules().finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  async function downloadRules(): Promise<boolean> {
    const { enabled, rules } = await readSaved();
    if (!enabled) return false;
    try {
      const answer = await rememberOnline(api.getRules(rules?.rulesVersion ?? null));
      const checkedAt = Date.now();
      if (answer.status === "updated") {
        await save({ rules: { ...answer.response, checkedAt } });
        if (answer.response.rulesVersion !== rules?.rulesVersion) await tellInstagramTabs(await currentRules());
      } else if (rules) {
        await save({ rules: { ...rules, checkedAt } });
      } else return false;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return false;
    }
    inBackground(events.sendAll());
    return true;
  }

  async function currentRules(): Promise<RulesState> {
    const { enabled, aiEnabled, rules } = await readSaved();
    if (!enabled) return { status: "off" };
    if (!rules) return { status: "unavailable" };
    return { status: "ready", rulesVersion: rules.rulesVersion, rules: rules.items, ai: aiEnabled };
  }

  async function getRules(): Promise<RulesState> {
    const state = await currentRules();
    if (state.status !== "unavailable") return state;
    await refreshRules();
    return currentRules();
  }

  async function getStatus(): Promise<ExtensionStatus> {
    const { enabled, aiEnabled, online, rules } = await readSaved();
    return {
      enabled,
      aiEnabled,
      online,
      rulesVersion: rules?.rulesVersion ?? null,
      rulesCheckedAt: rules?.checkedAt ?? null,
    };
  }

  /** One answer at a time, so two Instagram tabs that open together do not both remind. */
  function offReminder(): Promise<boolean> {
    reminding = reminding.then(decideOffReminder, decideOffReminder);
    return reminding;
  }

  async function decideOffReminder(): Promise<boolean> {
    if ((await readSaved()).enabled || (await readOffReminderDone())) return false;
    await saveOffReminderDone();
    return true;
  }

  async function setEnabled(enabled: boolean): Promise<void> {
    await save({ enabled });
    if (!enabled) {
      // She just chose this, so no reminder until the browser closes.
      await saveOffReminderDone();
      await chrome.alarms.clear(REFRESH_ALARM);
      await events.clear();
      await tellInstagramTabs(await currentRules());
      return;
    }
    await startRefreshAlarm();
    // Pages can start at once with the saved copy, before the server answers.
    const before = await currentRules();
    if (before.status === "ready") await tellInstagramTabs(before);
    await refreshRules();
    const after = await currentRules();
    if (after.status === "unavailable") await tellInstagramTabs(after);
  }

  async function matchEvent(event: EventRequest): Promise<null> {
    // Not awaited: the icon on the page must not wait for the server.
    if ((await readSaved()).enabled) inBackground(events.add(event));
    return null;
  }

  async function sendReport(report: ReportRequest): Promise<ReportResult> {
    if (!(await readSaved()).enabled) return { ok: false };
    try {
      await rememberOnline(api.sendReport(report));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return { ok: false };
    }
    inBackground(events.sendAll());
    return { ok: true };
  }

  /** The switch changes the way every open page checks, so the pages are told at once. */
  async function setAiEnabled(aiEnabled: boolean): Promise<void> {
    await save({ aiEnabled });
    const state = await currentRules();
    if (state.status === "ready") await tellInstagramTabs(state);
  }

  /**
   * AI mode (T22). Any failure gives null, and the page uses the rules: the AI never makes the
   * extension stop working. The text is masked, judged and forgotten: never saved, logged or queued.
   */
  async function analyze(request: AnalyzeRequest): Promise<AiVerdict | null> {
    const { enabled, aiEnabled, rules } = await readSaved();
    if (!enabled || !aiEnabled || !rules) return null;
    return analyzeText(request, { version: rules.rulesVersion, items: rules.items }, {
      model,
      server: (masked) => rememberOnline(api.analyze(masked)),
    });
  }

  /** Not awaited by the page. A failure is lost: nothing with a username is kept to send again. */
  async function reportIncident(incident: WatchlistIncidentRequest): Promise<null> {
    const { enabled, aiEnabled } = await readSaved();
    if (!enabled || !aiEnabled || (incident.source as string) === "dm_draft") return null;
    // Masked like every text that leaves the computer. The username is the one detail that stays.
    const masked = { ...incident, text: redactPersonalInfo(incident.text) };
    inBackground(rememberOnline(api.reportIncident(masked)).catch((error: unknown) => {
      if (!(error instanceof ApiError)) throw error;
    }));
    return null;
  }

  async function startRefreshAlarm(): Promise<void> {
    await chrome.alarms.create(REFRESH_ALARM, { periodInMinutes: REFRESH_MINUTES });
  }

  return {
    refreshRules,

    /** Chrome does not promise to keep alarms, so this runs every time the service worker starts. */
    async restoreRefreshAlarm(): Promise<void> {
      if ((await readSaved()).enabled && !(await chrome.alarms.get(REFRESH_ALARM))) await startRefreshAlarm();
    },

    async answer(
      message: BackgroundMessage,
    ): Promise<RulesState | ExtensionStatus | ReportResult | AiVerdict | boolean | null> {
      switch (message.type) {
        case "GET_RULES":
          return getRules();
        case "GET_STATUS":
          return getStatus();
        case "REFRESH_RULES":
          await refreshRules();
          return getStatus();
        case "SET_ENABLED":
          await setEnabled(message.enabled);
          return getStatus();
        case "MATCH_EVENT":
          return matchEvent(message.event);
        case "SEND_REPORT":
          return sendReport(message.report);
        case "OFF_REMINDER":
          return offReminder();
        case "ANALYZE_TEXT":
          return analyze(message.request);
        case "REPORT_INCIDENT":
          return reportIncident(message.incident);
        case "SET_AI_ENABLED":
          await setAiEnabled(message.aiEnabled);
          return getStatus();
      }
    },
  };
}

/** For work that nobody waits for: a failure is logged instead of being lost. */
export function inBackground(work: Promise<unknown>): void {
  work.catch((error: unknown) => console.error("Warnly:", error));
}
