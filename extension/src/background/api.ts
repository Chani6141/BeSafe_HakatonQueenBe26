import type {
  AnalyzeRequest,
  AnalyzeResponse,
  EventRequest,
  ReportRequest,
  RulesResponse,
  WatchlistIncidentRequest,
} from "@besafe/shared";
import { WATCHLIST_TOKEN } from "../config";
import { redactPersonalInfo } from "../redaction";
import { isAnalyzeResponse, isReportConfirmation, isRulesResponse } from "./validate";

export type RulesAnswer = { status: "updated"; response: RulesResponse } | { status: "unchanged" };

/** The server as the service worker sees it. Every function throws ApiError when it fails. */
export interface Api {
  /** Pass the version of the saved copy, or null when there is none. */
  getRules(savedVersion: number | null): Promise<RulesAnswer>;
  sendEvent(event: EventRequest): Promise<void>;
  /** Resolves only after the server confirmed that the report was saved. */
  sendReport(report: ReportRequest): Promise<void>;
  /** Opt-in AI analysis of one text (T22: also drafts). The text is masked here and never kept. */
  analyze(request: AnalyzeRequest): Promise<AnalyzeResponse>;
  /**
   * AI mode (T22): grooming signals or unwanted sexual content, with the sender's username, for the watchlist.
   * Without a watchlist token it does nothing: no request at all.
   */
  reportIncident(incident: WatchlistIncidentRequest): Promise<void>;
}

export class ApiError extends Error {
  /** `status` is null when no answer arrived: no connection, or it took too long. */
  constructor(readonly status: number | null, message: string) {
    super(message);
    this.name = "ApiError";
  }

  /** 502-504 come from a proxy in front of a server that is down. */
  get reachedServer(): boolean {
    return this.status !== null && !(this.status >= 502 && this.status <= 504);
  }

  /** The same request may work later. Other 4xx answers will never change. */
  get canRetry(): boolean {
    return this.status === null || this.status >= 500 || this.status === 408 || this.status === 429;
  }
}

const TIMEOUT_MS = 8_000;
const MAX_TEXT_POINTS = 5000;

export interface ApiOptions {
  /** The Bearer token for /watchlist/incidents only. null turns the watchlist off. Default: config. */
  watchlistToken?: string | null;
}

export function createApi(baseUrl: string, { watchlistToken = WATCHLIST_TOKEN }: ApiOptions = {}): Api {
  const base = baseUrl.replace(/\/+$/, "");

  async function request(path: string, init?: RequestInit): Promise<Response> {
    try {
      // Keep the default cache mode. With "no-store" or "reload" Chrome adds "Cache-Control: no-cache",
      // and then the server sends all the rules again instead of 304.
      return await fetch(base + path, { credentials: "omit", signal: AbortSignal.timeout(TIMEOUT_MS), ...init });
    } catch {
      throw new ApiError(null, `${path}: no answer`);
    }
  }

  function post(path: string, body: object, headers: Record<string, string> = {}): Promise<Response> {
    return request(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  }

  return {
    async getRules(savedVersion) {
      const response = await request("/rules", {
        headers: savedVersion === null ? {} : { "If-None-Match": `"${savedVersion}"` },
      });
      if (response.status === 304 && savedVersion !== null) return { status: "unchanged" };
      const body = await readBody(response, "/rules");
      if (!isRulesResponse(body)) throw new ApiError(response.status, "/rules: invalid answer");
      return { status: "updated", response: body };
    },

    async sendEvent({ eventId, source, language, matchedRuleIds }) {
      // Only these four fields, so text can never slip in with an event.
      const response = await post("/events", { eventId, source, language, matchedRuleIds });
      if (response.status !== 204) throw new ApiError(response.status, `/events: status ${response.status}`);
    },

    async sendReport(report) {
      const response = await post("/reports", report);
      const body = await readBody(response, "/reports");
      if (!isReportConfirmation(body, report.eventId ?? report.submissionId)) {
        throw new ApiError(response.status, "/reports: invalid confirmation");
      }
    },

    async analyze({ source, text, languageHint }) {
      // Mask personal details first, then limit, so a mask is never cut and nothing raw leaves the browser.
      const masked = Array.from(redactPersonalInfo(String(text)).trim()).slice(0, MAX_TEXT_POINTS).join("").trim();
      if (masked === "") throw new ApiError(400, "/analyze: blank text");
      // Only these three fields, so nothing else can slip in with the text.
      const response = await post("/analyze", { source, text: masked, languageHint });
      const body = await readBody(response, "/analyze");
      if (!isAnalyzeResponse(body)) throw new ApiError(response.status, "/analyze: invalid answer");
      return body;
    },

    async reportIncident({ source, text, languageHint, eventId, username }) {
      // Never a draft, whatever the caller does (contract T20).
      if ((source as string) === "dm_draft") throw new ApiError(400, "/watchlist/incidents: drafts are never sent");
      // No token: the watchlist is off, and nothing is sent.
      if (watchlistToken === null) return;
      const masked = Array.from(redactPersonalInfo(String(text)).trim()).slice(0, MAX_TEXT_POINTS).join("").trim();
      if (masked === "") throw new ApiError(400, "/watchlist/incidents: blank text");
      // Exactly the contract's fields: the server checks the text again by itself.
      // The token goes only to this route, and never into an error message or a log.
      const response = await post(
        "/watchlist/incidents",
        { source, text: masked, languageHint, eventId, username },
        { Authorization: `Bearer ${watchlistToken}` },
      );
      if (response.status !== 204) {
        throw new ApiError(response.status, `/watchlist/incidents: status ${response.status}`);
      }
    },
  };
}

async function readBody(response: Response, path: string): Promise<unknown> {
  if (response.status !== 200) throw new ApiError(response.status, `${path}: status ${response.status}`);
  try {
    return await response.json();
  } catch {
    throw new ApiError(null, `${path}: the answer was cut off or is not JSON`);
  }
}
