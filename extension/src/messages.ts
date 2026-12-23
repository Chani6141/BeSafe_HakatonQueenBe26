/**
 * The messages between the parts of the extension (T11 and T12).
 *
 *   content script (T11) ─┐
 *                         ├─ sendToBackground() ─> service worker (T12)
 *   popup (T12) ──────────┘
 *   content script (T11) <─ RulesChangedMessage ── service worker (T12)
 *
 * Privacy: SEND_REPORT and ANALYZE are the only messages that carry text from the page. SEND_REPORT is
 * sent only when the user presses Report; ANALYZE only when the user turned Warnly AI on and opened the
 * explanation of one flagged item.
 */
import type { AnalyzeRequest, AnalyzeResponse, EventRequest, ReportRequest, Rule } from "@besafe/shared";

/** What the content script needs to know before it scans. */
export type RulesState =
  /** Scan with these rules. Compile again when rulesVersion changes. */
  | { status: "ready"; rulesVersion: number; rules: Rule[] }
  /** The user turned the extension off: do not scan, and remove what is on the page. */
  | { status: "off" }
  /** There is no copy of the rules and the server did not answer: show a notice with retry. */
  | { status: "unavailable" };

/** What the popup shows. */
export interface ExtensionStatus {
  enabled: boolean;
  /** Did the last request reach the server? Null: there was no request yet. */
  online: boolean | null;
  rulesVersion: number | null;
  /** When the server last confirmed the rules (also with "no change"), in ms since 1970. */
  rulesCheckedAt: number | null;
  /** The user turned Warnly AI on (it is off until then). It only works while protection is on too. */
  aiEnabled: boolean;
}

/** The answer to ANALYZE: what the popover shows in its Warnly AI block. */
export type AiOutcome =
  /** The server analyzed the text (contract T20, POST /analyze). */
  | { status: "ok"; analysis: AnalyzeResponse }
  /** Warnly AI is off, or protection is off: nothing is sent and the popover shows no AI block. */
  | { status: "off" }
  /** Timeout, no connection, rate limit, server error or an invalid answer: the block offers "Try again". */
  | { status: "unavailable" };

/** `ok: false` means the server did not confirm the report, so the user may try again. */
export interface ReportResult {
  ok: boolean;
}

/** Every request to the service worker, with its answer. */
interface BackgroundMessages {
  GET_RULES: { request: object; response: RulesState };
  /** Sent by the popup when it opens, and by "retry" in the page notice. */
  REFRESH_RULES: { request: object; response: ExtensionStatus };
  /** Metadata of one match, never text. Every detection gets a new eventId. */
  MATCH_EVENT: { request: { event: EventRequest }; response: null };
  /** To try again, send the same report with the same submissionId. */
  SEND_REPORT: { request: { report: ReportRequest }; response: ReportResult };
  GET_STATUS: { request: object; response: ExtensionStatus };
  SET_ENABLED: { request: { enabled: boolean }; response: ExtensionStatus };
  /** The Warnly AI switch of the popup. */
  SET_AI_ENABLED: { request: { aiEnabled: boolean }; response: ExtensionStatus };
  /** Sent when the reader opens the explanation of one flagged item and Warnly AI is on. Carries text. */
  ANALYZE: { request: { analysis: AnalyzeRequest }; response: AiOutcome };
  /**
   * Asked by an Instagram page that opened while the extension is off: may it remind the user?
   * Yes once until the browser closes, and never after the user turned it off in this session.
   */
  OFF_REMINDER: { request: object; response: boolean };
}

export type BackgroundMessageType = keyof BackgroundMessages;

export type BackgroundMessage = {
  [T in BackgroundMessageType]: { type: T } & BackgroundMessages[T]["request"];
}[BackgroundMessageType];

export type ResponseTo<T extends BackgroundMessageType> = BackgroundMessages[T]["response"];

/** Sent to every open Instagram tab when the rules change or the extension is turned on or off. */
export interface RulesChangedMessage {
  type: "RULES_CHANGED";
  state: RulesState;
}

/** Sends a message to the service worker. The answer has the type that fits the message. */
export function sendToBackground<M extends BackgroundMessage>(message: M): Promise<ResponseTo<M["type"]>> {
  return chrome.runtime.sendMessage(message);
}
