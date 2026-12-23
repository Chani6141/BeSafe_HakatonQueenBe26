/**
 * The messages between the parts of the extension (T11 and T12).
 *
 *   content script (T11) ─┐
 *                         ├─ sendToBackground() ─> service worker (T12)
 *   popup (T12) ──────────┘
 *   content script (T11) <─ RulesChangedMessage ── service worker (T12)
 *
 * Privacy: three messages carry text from the page. SEND_REPORT, only when the user presses
 * Report. ANALYZE_TEXT and REPORT_INCIDENT, only in AI mode (T22): the service worker masks the
 * text, judges it and forgets it. It goes to the server only when the browser's model is not sure.
 */
import type { AnalyzeRequest, EventRequest, ReportRequest, Rule, WatchlistIncidentRequest } from "@besafe/shared";
import type { AiVerdict } from "./ai/verdict";

export type { AiVerdict };

/** What the content script needs to know before it scans. */
export type RulesState =
  /** Scan with these rules. Compile again when rulesVersion changes. */
  | {
      status: "ready";
      rulesVersion: number;
      rules: Rule[];
      /** AI mode (T22): the AI decides, and the rules are the fallback when it has no answer. */
      ai: boolean;
    }
  /** The user turned the extension off: do not scan, and remove what is on the page. */
  | { status: "off" }
  /** There is no copy of the rules and the server did not answer: show a notice with retry. */
  | { status: "unavailable" };

/** What the popup shows. */
export interface ExtensionStatus {
  enabled: boolean;
  /** The "Warnly AI" switch. It works only while protection is on. */
  aiEnabled: boolean;
  /** Did the last request reach the server? Null: there was no request yet. */
  online: boolean | null;
  rulesVersion: number | null;
  /** When the server last confirmed the rules (also with "no change"), in ms since 1970. */
  rulesCheckedAt: number | null;
}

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
  /**
   * AI mode (T22): the AI's verdict on one text. Null when there is none (AI mode is off, the
   * model was not sure and the server did not answer): then the page uses the rules.
   */
  ANALYZE_TEXT: { request: { request: AnalyzeRequest }; response: AiVerdict | null };
  /**
   * AI mode (T22): the server said "severe sexual offense" about an incoming text. Sent at once,
   * with the sender's username, for the watchlist. Never for a draft.
   */
  REPORT_INCIDENT: { request: { incident: WatchlistIncidentRequest }; response: null };
  SET_AI_ENABLED: { request: { aiEnabled: boolean }; response: ExtensionStatus };
  GET_STATUS: { request: object; response: ExtensionStatus };
  SET_ENABLED: { request: { enabled: boolean }; response: ExtensionStatus };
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
