/**
 * Connects the scanner to the service worker (T12). index.ts calls it with the real Chrome.
 *
 *   start          GET_RULES -> scan with them, or stay off, or show the notice
 *   start, off     after OFF_REMINDER_DELAY_MS, OFF_REMINDER -> maybe remind that protection is off
 *   rules change   RULES_CHANGED from the service worker -> the same, without a page refresh
 *   a detection    MATCH_EVENT (metadata only)
 *   Report         SEND_REPORT (with text, only when she presses Report)
 *   AI mode (T22)  ANALYZE for each new text and draft, REPORT_INCIDENT on grooming signals or unwanted sexual content
 */
import type { EventRequest, Source } from "@besafe/shared";
import { detectLanguage, normalize } from "../../../packages/rule-engine/src/rule-engine";
import type { BackgroundMessage, ResponseTo, RulesState } from "../messages";
import { createDraftChecker } from "./draftChecker";
import { createReporter } from "./reports";
import { createOffReminder, createRulesNotice } from "./rulesNotice";
import { createScanner } from "./scanner";

/** Instagram builds its page first, so the reminder does not jump out in the first moment. */
export const OFF_REMINDER_DELAY_MS = 2500;

export interface Runtime {
  send<M extends BackgroundMessage>(message: M): Promise<ResponseTo<M["type"]>>;
  /** Called every time the service worker says that the rules or the on/off state changed. */
  onRulesChanged(listener: (state: RulesState) => void): void;
}

export interface ContentScriptOptions {
  doc: Document;
  getPath: () => string;
  runtime: Runtime;
}

export function startContentScript({ doc, getPath, runtime }: ContentScriptOptions) {
  // The extension may be reloaded while the page stays open. Then nothing can reach the
  // service worker, and the page must keep working: a failed event is simply lost.
  const sendEvent = (event: EventRequest): void => {
    runtime.send({ type: "MATCH_EVENT", event }).catch(() => {});
  };

  // A failure is "no verdict": the rules decide, as without AI.
  const analyze = (text: string, source: Source) =>
    runtime
      .send({ type: "ANALYZE", analysis: { source, text, languageHint: detectLanguage(normalize(text)) } })
      .then((outcome) => (outcome?.status === "ok" ? outcome.analysis : null))
      .catch(() => null);

  const scanner = createScanner({
    doc,
    getPath,
    sendEvent,
    reports: createReporter((report) => runtime.send({ type: "SEND_REPORT", report })),
    analyze,
    sendIncident: (incident) => {
      runtime.send({ type: "REPORT_INCIDENT", incident }).catch(() => {});
    },
  });
  const drafts = createDraftChecker({ doc, sendEvent, analyze: (text) => analyze(text, "dm_draft") });
  const notice = createRulesNotice(doc, async () => {
    await runtime.send({ type: "REFRESH_RULES" });
    apply(await runtime.send({ type: "GET_RULES" }));
  });

  // Only when the page opens while protection is off. Turning it off here never shows it:
  // the service worker remembers that she chose it.
  const offReminder = createOffReminder(doc, async () => {
    await runtime.send({ type: "SET_ENABLED", enabled: true });
    apply(await runtime.send({ type: "GET_RULES" }));
  });

  /** Counts the changes, so an old answer never replaces a newer state. */
  let changes = 0;
  let status: RulesState["status"] | null = null;

  function apply(state: RulesState): void {
    changes += 1;
    status = state.status;
    if (state.status !== "off") offReminder.hide();
    if (state.status === "ready") {
      notice.hide();
      scanner.setRules({ version: state.rulesVersion, items: state.rules, ai: state.ai });
      drafts.setRules({ items: state.rules, ai: state.ai });
      return;
    }
    // Off, or no rules: nothing is checked and nothing is on the page. Instagram works as usual.
    scanner.setRules(null);
    drafts.setRules(null);
    if (state.status === "unavailable") notice.show();
    else notice.hide();
  }

  runtime.onRulesChanged(apply);

  const before = changes;
  const ready = runtime.send({ type: "GET_RULES" }).then(
    (state) => {
      if (changes === before) apply(state);
      if (status === "off") setTimeout(remindIfStillOff, OFF_REMINDER_DELAY_MS);
    },
    () => {},
  );

  async function remindIfStillOff(): Promise<void> {
    if (status !== "off") return;
    // The service worker says yes once until the browser closes, for all the tabs together.
    const remind = await runtime.send({ type: "OFF_REMINDER" }).catch(() => false);
    if (remind && status === "off") offReminder.show();
  }

  return {
    /** Resolves when the first answer about the rules was handled (for tests). */
    ready,
  };
}
