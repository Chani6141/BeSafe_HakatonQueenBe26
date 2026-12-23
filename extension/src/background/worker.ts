import type { AnalyzeRequest, EventRequest, ReportRequest, WatchlistIncidentRequest } from "@besafe/shared";
import type { AiOutcome, BackgroundMessage, ExtensionStatus, ReportResult, RulesState } from "../messages";
import { ApiError, type Api } from "./api";
import { createEventQueue } from "./events";
import { readOffReminderDone, readSaved, save, saveOffReminderDone } from "./storage";
import { tellInstagramTabs } from "./tabs";

export const REFRESH_ALARM = "refresh-rules";
const REFRESH_MINUTES = 5;

/** The logic of the service worker. index.ts connects it to Chrome's events. */
export function createWorker(api: Api) {
  let refreshing: Promise<boolean> | null = null;
  let reminding: Promise<boolean> = Promise.resolve(false);
  /** Settles when every match event so far was saved and one attempt to send it is over. */
  let eventsAdded: Promise<void> = Promise.resolve();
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
    return { enabled, aiEnabled, online, rulesVersion: rules?.rulesVersion ?? null, rulesCheckedAt: rules?.checkedAt ?? null };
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
    const adding = readSaved().then(({ enabled }) => (enabled ? events.add(event) : undefined));
    // A watchlist incident waits for this: the server accepts an incident only for a known event.
    eventsAdded = Promise.all([eventsAdded, adding.catch(() => {})]).then(() => {});
    inBackground(adding);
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

  async function setAiEnabled(aiEnabled: boolean): Promise<ExtensionStatus> {
    const before = (await readSaved()).aiEnabled;
    await save({ aiEnabled });
    // The switch changes the way every open page checks, so the pages are told at once.
    if (before !== aiEnabled) await tellInstagramTabs(await currentRules());
    return getStatus();
  }

  /**
   * AI mode (T22): every new text, drafts too. Any failure gives "unavailable", and the page uses
   * the rules: the AI never makes the extension stop working. The text is masked (in api.analyze),
   * sent and forgotten: never saved, logged or queued.
   */
  async function analyze(request: AnalyzeRequest): Promise<AiOutcome> {
    const { enabled, aiEnabled } = await readSaved();
    if (!enabled || !aiEnabled) return { status: "off" };
    // Not rememberOnline: a failing AI endpoint must not mark the rules server as offline.
    try {
      const analysis = await api.analyze(request);
      // Confidence 0 is the server's own rules fallback (contract T21), not an AI verdict:
      // the page keeps its own rules result.
      if (analysis.confidence === 0) return { status: "unavailable" };
      return { status: "ok", analysis };
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      return { status: "unavailable" };
    }
  }

  /**
   * Not awaited by the page. A failure is lost: nothing with a username is kept to send again.
   * The server accepts an incident only for an event it already has, so the waiting events go
   * first. When they cannot be delivered the incident is still tried once (the server answers 400).
   */
  async function reportIncident(incident: WatchlistIncidentRequest): Promise<null> {
    const { enabled, aiEnabled } = await readSaved();
    if (!enabled || !aiEnabled || (incident.source as string) === "dm_draft") return null;
    inBackground((async () => {
      await eventsAdded;
      await events.sendAll().catch((error: unknown) => console.error("Warnly:", error));
      await api.reportIncident(incident).catch((error: unknown) => {
        if (!(error instanceof ApiError)) throw error;
      });
    })());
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

    async answer(message: BackgroundMessage): Promise<RulesState | ExtensionStatus | ReportResult | AiOutcome | boolean | null> {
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
        case "SET_AI_ENABLED":
          return setAiEnabled(message.aiEnabled);
        case "ANALYZE":
          return analyze(message.analysis);
        case "MATCH_EVENT":
          return matchEvent(message.event);
        case "SEND_REPORT":
          return sendReport(message.report);
        case "OFF_REMINDER":
          return offReminder();
        case "REPORT_INCIDENT":
          return reportIncident(message.incident);
      }
    },
  };
}

/** For work that nobody waits for: a failure is logged instead of being lost. */
export function inBackground(work: Promise<unknown>): void {
  work.catch((error: unknown) => console.error("Warnly:", error));
}
