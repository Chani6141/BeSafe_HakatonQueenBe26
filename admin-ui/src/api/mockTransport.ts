import { AdminLoginRequestSchema, type AdminRulesResponse } from "@besafe/shared";
import officialRules from "../../../docs/mocks/admin.rules.response.json";
import error400 from "../../../docs/mocks/error-400.json";
import error401 from "../../../docs/mocks/error-401.json";
import error404 from "../../../docs/mocks/error-404.json";
import error500 from "../../../docs/mocks/error-500.json";
import type { Transport, TransportResponse } from "./client";
import { demoRules } from "./demoRules";
import type { MockScenario } from "./scenarios";

/**
 * MOCK-ONLY password. It is not a credential: it exists so the demo and the tests have one
 * value that signs in. Every other password gets the official 401 body.
 */
export const MOCK_PASSWORD = "warnly-demo";

const DEFAULT_LATENCY_MS = 250;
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

function rulesFor(scenario: MockScenario): AdminRulesResponse {
  if (scenario === "demo") return { items: demoRules };
  if (scenario === "empty") return { items: [] };
  return officialRules as AdminRulesResponse;
}

/** A tiny in-memory stand-in for the Admin API (due 2026-12-21). Replies use the official bodies. */
export function createMockTransport(options: MockOptions = {}): Transport {
  const scenario = options.scenario ?? "default";
  const latencyMs = options.latencyMs ?? (scenario === "slow" ? SLOW_LATENCY_MS : DEFAULT_LATENCY_MS);
  let signedIn = options.signedIn ?? false;

  function handle(method: string, path: string, body: unknown): TransportResponse {
    if (method === "POST" && path === "/admin/session") {
      const parsed = AdminLoginRequestSchema.safeParse(body);
      if (!parsed.success) return reply(400, error400);
      if (parsed.data.password !== MOCK_PASSWORD) return reply(401, error401);
      signedIn = true;
      return reply(204);
    }
    if (method === "DELETE" && path === "/admin/session") {
      if (!signedIn) return reply(401, error401);
      signedIn = false;
      return reply(204);
    }
    if (method === "GET" && path === "/admin/rules") {
      if (!signedIn || scenario === "unauthorized") return reply(401, error401);
      if (scenario === "error") return reply(500, error500);
      return reply(200, rulesFor(scenario));
    }
    return reply(404, error404);
  }

  return async ({ method, path, body }) => {
    if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
    return handle(method, path, body);
  };
}
