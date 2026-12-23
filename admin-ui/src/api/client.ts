import {
  AdminReportsResponseSchema,
  AdminRuleSchema,
  AdminRulesResponseSchema,
  AdminStatsResponseSchema,
  AdminWatchlistResponseSchema,
  ErrorResponseSchema,
  type AdminLoginRequest,
  type AdminReportsQuery,
  type AdminReportsResponse,
  type AdminRule,
  type AdminRuleUpdate,
  type AdminRulesResponse,
  type AdminStatsQuery,
  type AdminStatsResponse,
  type AdminWatchlistPatch,
  type AdminWatchlistResponse,
} from "@besafe/shared";
import { ApiError } from "./errors";

/** What the UI needs from the backend. Every successful body is validated with the official schemas. */
export interface ApiClient {
  /** POST /admin/session. Resolves on success; throws ApiError (401 = wrong password). */
  login(password: string): Promise<void>;
  /**
   * GET /admin/session. Resolves true for a valid session and false for a missing or expired one (401).
   * Anything else (the server is unreachable, or it answers 5xx) throws ApiError, so the caller can tell
   * "not signed in" from "could not find out".
   */
  checkSession(): Promise<boolean>;
  /** DELETE /admin/session. Ends the server session; throws ApiError (401 = no session). */
  logout(): Promise<void>;
  /** GET /admin/rules. Resolves with a response validated against the official schema. */
  listRules(): Promise<AdminRulesResponse>;
  /**
   * PATCH /admin/rules/{ruleId}. Sends only the fields in `update` (a nonempty subset; every
   * supplied map replaces the stored one in full) and resolves with the complete updated rule.
   * Throws ApiError: 400 invalid update, 401 no session, 404 unknown rule, 500 save failed.
   */
  updateRule(ruleId: string, update: AdminRuleUpdate): Promise<AdminRule>;
  /** GET /admin/reports. Omitted filters use the contract defaults (reportedOnly=true, limit=20, offset=0). */
  listReports(query?: Partial<AdminReportsQuery>): Promise<AdminReportsResponse>;
  /** GET /admin/stats, optionally limited to a creation-time window (`from` inclusive, `to` exclusive). */
  getStats(query?: AdminStatsQuery): Promise<AdminStatsResponse>;
  /**
   * GET /admin/watchlist. Up to 20 AI-flagged accounts per page; pass the previous page's `nextCursor`
   * for the next one. Throws ApiError: 401 no session, 403 the watchlist is off or this reviewer has no grant.
   */
  listWatchlist(cursor?: string): Promise<AdminWatchlistResponse>;
  /**
   * PATCH /admin/watchlist. "dismiss" hides a false positive (its evidence cannot bring it back);
   * "remove" deletes the entry and its evidence. Resolves on 204; throws ApiError (401, 403, 404 unknown id).
   */
  updateWatchlist(id: string, action: AdminWatchlistPatch["action"]): Promise<void>;
}

export type TransportRequest = {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
  /** Query-string values, already serialized as text. Absent filters are not included. */
  query?: Record<string, string>;
  body?: unknown;
};

/** An HTTP-shaped answer. `body` is untrusted until the client has validated it. */
export type TransportResponse = { status: number; body?: unknown };

/**
 * The seam between the client and "the network". Two implementations: the in-memory mock
 * (mockTransport.ts, for `npm run dev` and tests) and the real same-origin `fetch` one
 * (fetchTransport.ts, used by the production build).
 */
export type Transport = (request: TransportRequest) => Promise<TransportResponse>;

/** The part of a Zod schema the client relies on (this package has no Zod dependency of its own). */
type Schema<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

function toApiError(response: TransportResponse): ApiError {
  const parsed = ErrorResponseSchema.safeParse(response.body);
  if (parsed.success) {
    const { code, message } = parsed.data.error;
    return new ApiError(response.status, code, message);
  }
  return new ApiError(response.status, "INVALID_RESPONSE", "Unexpected error response.");
}

async function send(transport: Transport, request: TransportRequest): Promise<TransportResponse> {
  try {
    return await transport(request);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, "NETWORK", "The server could not be reached.");
  }
}

/** Sends a request that must answer 200 with a body matching `schema`. */
async function fetchValidated<T>(
  transport: Transport,
  request: TransportRequest,
  schema: Schema<T>,
  invalidMessage: string,
): Promise<T> {
  const response = await send(transport, request);
  if (response.status !== 200) throw toApiError(response);
  const parsed = schema.safeParse(response.body);
  if (!parsed.success) throw new ApiError(response.status, "INVALID_RESPONSE", invalidMessage);
  return parsed.data;
}

/** Serializes filters as the contract's query text: booleans and numbers as text, absent ones skipped. */
function toQuery(values: Record<string, string | number | boolean | undefined>): Record<string, string> {
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) query[key] = String(value);
  }
  return query;
}

export function createApiClient(transport: Transport): ApiClient {
  return {
    async login(password) {
      const body: AdminLoginRequest = { password };
      const response = await send(transport, { method: "POST", path: "/admin/session", body });
      if (response.status !== 204) throw toApiError(response);
    },

    async checkSession() {
      const response = await send(transport, { method: "GET", path: "/admin/session" });
      if (response.status === 204) return true;
      if (response.status === 401) return false;
      throw toApiError(response);
    },

    async logout() {
      const response = await send(transport, { method: "DELETE", path: "/admin/session" });
      if (response.status !== 204) throw toApiError(response);
    },

    listRules() {
      return fetchValidated(
        transport,
        { method: "GET", path: "/admin/rules" },
        AdminRulesResponseSchema,
        "The rules response is invalid.",
      );
    },

    updateRule(ruleId, update) {
      return fetchValidated(
        transport,
        { method: "PATCH", path: `/admin/rules/${encodeURIComponent(ruleId)}`, body: update },
        AdminRuleSchema,
        "The updated rule is invalid.",
      );
    },

    listReports(query = {}) {
      return fetchValidated(
        transport,
        { method: "GET", path: "/admin/reports", query: toQuery(query) },
        AdminReportsResponseSchema,
        "The reports response is invalid.",
      );
    },

    getStats(query = {}) {
      return fetchValidated(
        transport,
        { method: "GET", path: "/admin/stats", query: toQuery(query) },
        AdminStatsResponseSchema,
        "The statistics response is invalid.",
      );
    },

    listWatchlist(cursor) {
      return fetchValidated(
        transport,
        { method: "GET", path: "/admin/watchlist", query: toQuery({ cursor }) },
        AdminWatchlistResponseSchema,
        "The watchlist response is invalid.",
      );
    },

    async updateWatchlist(id, action) {
      const body: AdminWatchlistPatch = { id, action };
      const response = await send(transport, { method: "PATCH", path: "/admin/watchlist", body });
      if (response.status !== 204) throw toApiError(response);
    },
  };
}
