import {
  AdminLoginRequestSchema,
  AdminReportsQuerySchema,
  AdminRuleParamsSchema,
  AdminRuleSchema,
  AdminRuleUpdateSchema,
  AdminStatsQuerySchema,
  AdminWatchlistPatchSchema,
  AdminWatchlistQuerySchema,
  type AdminEvent,
  type AdminRule,
} from "@besafe/shared";
import officialReports from "../../../docs/mocks/admin.reports.response.json";
import officialRules from "../../../docs/mocks/admin.rules.response.json";
import officialWatchlist from "../../../docs/mocks/admin.watchlist.response.json";
import error400 from "../../../docs/mocks/error-400.json";
import error401 from "../../../docs/mocks/error-401.json";
import error404 from "../../../docs/mocks/error-404.json";
import error500 from "../../../docs/mocks/error-500.json";
import type { Transport, TransportResponse } from "./client";
import { demoEvents } from "./demoReports";
import { demoRules } from "./demoRules";
import { demoWatchlist, type DemoWatchlistEntry } from "./demoWatchlist";
import { computeStats, queryReports } from "./mockReports";
import type { MockScenario } from "./scenarios";

/**
 * MOCK-ONLY password. It is not a credential: it exists so the demo and the tests have one
 * value that signs in. Every other password gets the official 401 body.
 */
export const MOCK_PASSWORD = "warnly-demo";

const DEFAULT_LATENCY_MS = 250;
const WATCHLIST_PAGE = 20;
/** The server's 403 body (backend errorHandler). Not in the shared error schemas, so the client reports it by status. */
const error403 = { error: { code: "FORBIDDEN", message: "Access denied." } };
const SLOW_LATENCY_MS = 2500;

export type MockOptions = {
  scenario?: MockScenario;
  /** Simulated network delay. Tests pass 0. */
  latencyMs?: number;
  /** Start with a valid session (later phases use this to render pages directly). */
  signedIn?: boolean;
};

// Answers are cloned so a consumer that mutates one can never change the official mock.
function reply(status: number, body?: unknown): TransportResponse {
  return body === undefined ? { status } : { status, body: structuredClone(body) };
}

/**
 * The rules and the report events one scenario starts from. The rules and the events always
 * belong together (same rule ids), so the reports and statistics agree with the rules list.
 */
function datasetFor(scenario: MockScenario): { rules: AdminRule[]; events: AdminEvent[] } {
  if (scenario === "demo" || scenario === "saveError" || scenario === "watchlistDenied") return { rules: demoRules, events: demoEvents };
  if (scenario === "empty") return { rules: [], events: [] };
  return { rules: officialRules.items as AdminRule[], events: officialReports.items as AdminEvent[] };
}

/** The watchlist entries one scenario starts from: the demo fixture, none, or the one-entry official mock. */
function watchlistFor(scenario: MockScenario): DemoWatchlistEntry[] {
  if (scenario === "demo" || scenario === "saveError" || scenario === "watchlistDenied") return demoWatchlist;
  if (scenario === "empty") return [];
  return officialWatchlist.entries as DemoWatchlistEntry[];
}

/**
 * A tiny in-memory stand-in for the Admin API (due 2026-12-21). Replies use the official bodies.
 * It is stateful per instance: a rule saved with PATCH is what the next GET /admin/rules returns.
 */
export function createMockTransport(options: MockOptions = {}): Transport {
  const scenario = options.scenario ?? "default";
  const latencyMs = options.latencyMs ?? (scenario === "slow" ? SLOW_LATENCY_MS : DEFAULT_LATENCY_MS);
  let signedIn = options.signedIn ?? false;

  const dataset = datasetFor(scenario);
  // Copies, so editing a rule here never touches the official mock or the demo fixture.
  const rules: AdminRule[] = structuredClone(dataset.rules);
  const events: AdminEvent[] = structuredClone(dataset.events);
  let watchlist: DemoWatchlistEntry[] = structuredClone(watchlistFor(scenario));

  /** Pages of 20 ordered by id; the cursor is the last id of the previous page (the server's is opaque). */
  function handleWatchlistList(query: Record<string, string>): TransportResponse {
    const parsed = AdminWatchlistQuerySchema.safeParse(query);
    if (!parsed.success) return reply(400, error400);
    const { cursor } = parsed.data;
    if (cursor !== undefined && !watchlist.some((entry) => entry.id === cursor)) return reply(400, error400);
    const after = watchlist.filter((entry) => cursor === undefined || entry.id > cursor);
    const entries = after.slice(0, WATCHLIST_PAGE);
    const nextCursor = after.length > WATCHLIST_PAGE ? entries.at(-1)!.id : null;
    return reply(200, { entries, nextCursor });
  }

  function handleWatchlistUpdate(body: unknown): TransportResponse {
    const parsed = AdminWatchlistPatchSchema.safeParse(body);
    if (!parsed.success) return reply(400, error400);
    if (!watchlist.some((entry) => entry.id === parsed.data.id)) return reply(404);
    // Dismiss and remove both take the entry off the list; they differ only in what the server keeps.
    watchlist = watchlist.filter((entry) => entry.id !== parsed.data.id);
    return reply(204);
  }

  function handleRuleUpdate(ruleId: string, body: unknown): TransportResponse {
    const params = AdminRuleParamsSchema.safeParse({ ruleId });
    const update = AdminRuleUpdateSchema.safeParse(body);
    if (!params.success || !update.success) return reply(400, error400);
    if (scenario === "saveError") return reply(500, error500);

    const index = rules.findIndex((rule) => rule.ruleId === params.data.ruleId);
    const current = rules[index];
    if (!current) return reply(404, error404);

    // Every supplied field replaces the stored one in full; the merged rule must be valid on its own
    // (for example a rule turned into self_harm must have no alternatives).
    const merged = AdminRuleSchema.safeParse({ ...current, ...update.data });
    if (!merged.success) return reply(400, error400);
    rules[index] = merged.data;
    return reply(200, merged.data);
  }

  function handle(
    method: string,
    path: string,
    query: Record<string, string>,
    body: unknown,
  ): TransportResponse {
    if (method === "POST" && path === "/admin/session") {
      const parsed = AdminLoginRequestSchema.safeParse(body);
      if (!parsed.success) return reply(400, error400);
      if (parsed.data.password !== MOCK_PASSWORD) return reply(401, error401);
      signedIn = true;
      return reply(204);
    }
    if (method === "GET" && path === "/admin/session") {
      // The expired-session scenario: the browser's session is gone, as on every other protected route.
      if (!signedIn || scenario === "unauthorized") return reply(401, error401);
      if (scenario === "error") return reply(500, error500);
      return reply(204);
    }
    if (method === "DELETE" && path === "/admin/session") {
      if (!signedIn) return reply(401, error401);
      signedIn = false;
      return reply(204);
    }

    if (path === "/admin/watchlist" && (method === "GET" || method === "PATCH")) {
      if (!signedIn || scenario === "unauthorized") return reply(401, error401);
      if (scenario === "error") return reply(500, error500);
      if (scenario === "watchlistDenied") return reply(403, error403);
      return method === "GET" ? handleWatchlistList(query) : handleWatchlistUpdate(body);
    }

    const ruleUpdate = method === "PATCH" ? /^\/admin\/rules\/([^/]+)$/.exec(path) : null;
    const isDataRoute =
      ruleUpdate !== null ||
      (method === "GET" && (path === "/admin/rules" || path === "/admin/reports" || path === "/admin/stats"));
    if (!isDataRoute) return reply(404, error404);

    // Every data route needs a session (the expired-session scenario always answers 401) and can
    // be made to fail as a whole by the error scenario.
    if (!signedIn || scenario === "unauthorized") return reply(401, error401);
    if (scenario === "error") return reply(500, error500);

    if (ruleUpdate) return handleRuleUpdate(decodeURIComponent(ruleUpdate[1]!), body);

    if (path === "/admin/rules") return reply(200, { items: rules });
    if (path === "/admin/reports") {
      const parsed = AdminReportsQuerySchema.safeParse(query);
      return parsed.success ? reply(200, queryReports(events, parsed.data)) : reply(400, error400);
    }
    const parsed = AdminStatsQuerySchema.safeParse(query);
    return parsed.success ? reply(200, computeStats(events, parsed.data)) : reply(400, error400);
  }

  return async ({ method, path, query, body }) => {
    if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
    return handle(method, path, query ?? {}, body);
  };
}
