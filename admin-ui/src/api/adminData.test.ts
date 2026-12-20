import type { AdminRuleUpdate } from "@besafe/shared";
import { describe, expect, it, vi } from "vitest";
import officialReportsQuery from "../../../docs/mocks/admin.reports.query.json";
import officialReports from "../../../docs/mocks/admin.reports.response.json";
import officialRuleUpdate from "../../../docs/mocks/admin.rule.update.json";
import officialRules from "../../../docs/mocks/admin.rules.response.json";
import officialStats from "../../../docs/mocks/admin.stats.response.json";
import error401 from "../../../docs/mocks/error-401.json";
import error404 from "../../../docs/mocks/error-404.json";
import error500 from "../../../docs/mocks/error-500.json";
import { demoRules } from "./demoRules";
import { ApiError, createApiClient, createMockApiClient, createMockTransport, MOCK_PASSWORD, type Transport } from "./index";

const fast = { latencyMs: 0 };

async function signedInClient(options: Parameters<typeof createMockApiClient>[0] = {}) {
  const client = createMockApiClient({ ...fast, ...options });
  await client.login(MOCK_PASSWORD);
  return client;
}

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected the promise to reject");
}

const ids = (items: { eventId: string }[]) => items.map((item) => item.eventId);

describe("updateRule (PATCH /admin/rules/{ruleId})", () => {
  it("sends exactly the official update body to the rule's path", async () => {
    const transport = vi.fn<Transport>().mockResolvedValue({ status: 200, body: { ...officialRules.items[0], active: false } });
    await createApiClient(transport).updateRule("rule_12", officialRuleUpdate);
    expect(transport).toHaveBeenCalledWith({ method: "PATCH", path: "/admin/rules/rule_12", body: { active: false } });
  });

  it("requires a session", async () => {
    const error = await rejection(createMockApiClient(fast).updateRule("rule_12", { active: false }));
    expect(error.status).toBe(401);
    expect(error.code).toBe("UNAUTHENTICATED");
  });

  it("returns the complete updated rule and the next list shows it", async () => {
    const client = await signedInClient();
    const updated = await client.updateRule("rule_12", officialRuleUpdate);
    expect(updated).toEqual({ ...officialRules.items[0], active: false });
    expect((await client.listRules()).items).toEqual([updated]);
  });

  it("changes only the rule that was patched", async () => {
    const client = await signedInClient({ scenario: "demo" });
    await client.updateRule("rule_03", { severity: "medium" });
    const { items } = await client.listRules();
    expect(items.find((rule) => rule.ruleId === "rule_03")?.severity).toBe("medium");
    expect(items.filter((rule) => rule.ruleId !== "rule_03")).toEqual(demoRules.filter((rule) => rule.ruleId !== "rule_03"));
  });

  it("replaces a supplied map in full and leaves the others alone", async () => {
    const client = await signedInClient({ scenario: "demo" });
    const patterns = { he: ["חדש"], en: ["new one"] };
    const updated = await client.updateRule("rule_01", { patternsByLanguage: patterns });
    expect(updated.patternsByLanguage).toEqual(patterns);
    expect(updated.explanationsByLanguage).toEqual(demoRules[0]!.explanationsByLanguage);
    expect(updated.alternativesByLanguage).toEqual(demoRules[0]!.alternativesByLanguage);
  });

  it("never changes the official mock or the demo fixture, and each client has its own state", async () => {
    const client = await signedInClient();
    await client.updateRule("rule_12", { active: false });
    expect((await (await signedInClient()).listRules()).items[0]?.active).toBe(true);
    expect(officialRules.items[0]?.active).toBe(true);

    const demo = await signedInClient({ scenario: "demo" });
    await demo.updateRule("rule_01", { active: false });
    expect(demoRules[0]?.active).toBe(true);
  });

  it("answers 404 with the official body for an unknown rule", async () => {
    const error = await rejection((await signedInClient()).updateRule("rule_999", { active: false }));
    expect(error.status).toBe(404);
    expect(error.code).toBe("NOT_FOUND");
    expect(error.message).toBe(error404.error.message);
  });

  it.each([
    ["an empty update", {}],
    ["an unknown key", { active: false, extra: 1 }],
    ["a ruleId change", { ruleId: "other_rule", active: false }],
    ["a blank explanation", { explanationsByLanguage: { he: "   ", en: "ok" } }],
    ["a pattern list with no Hebrew keyword", { patternsByLanguage: { he: [], en: ["x"] } }],
    ["an unknown severity", { severity: "critical" }],
  ])("rejects %s with the official 400", async (_name, update) => {
    const error = await rejection((await signedInClient()).updateRule("rule_12", update as unknown as AdminRuleUpdate));
    expect(error.status).toBe(400);
    expect(error.code).toBe("INVALID_INPUT");
  });

  it("rejects alternatives on a self_harm rule, and a switch to self_harm that keeps them", async () => {
    const client = await signedInClient({ scenario: "demo" });
    const alternatives = { he: ["משפט"], en: ["a sentence"] };
    expect((await rejection(client.updateRule("rule_07", { alternativesByLanguage: alternatives }))).status).toBe(400);
    // rule_01 still has alternatives, so the merged rule would be invalid.
    expect((await rejection(client.updateRule("rule_01", { category: "self_harm" }))).status).toBe(400);
    // Clearing them in the same update is fine.
    const updated = await client.updateRule("rule_01", {
      category: "self_harm",
      alternativesByLanguage: { he: [], en: [] },
    });
    expect(updated.category).toBe("self_harm");
  });

  it("saveError scenario: the save fails with the official 500 and nothing changes", async () => {
    const client = await signedInClient({ scenario: "saveError" });
    const error = await rejection(client.updateRule("rule_01", { active: false }));
    expect(error.status).toBe(500);
    expect(error.code).toBe("INTERNAL_ERROR");
    expect(error.message).toBe(error500.error.message);
    const { items } = await client.listRules();
    expect(items).toHaveLength(8);
    expect(items[0]?.active).toBe(true);
  });

  it("error scenario: the official 500; unauthorized scenario: the official 401", async () => {
    expect((await rejection((await signedInClient({ scenario: "error" })).updateRule("rule_12", { active: false }))).status).toBe(500);
    const expired = await rejection((await signedInClient({ scenario: "unauthorized" })).updateRule("rule_12", { active: false }));
    expect(expired.status).toBe(401);
    expect(expired.message).toBe(error401.error.message);
  });

  it("is a 401 again after signing out", async () => {
    const client = await signedInClient();
    await client.logout();
    expect((await rejection(client.updateRule("rule_12", { active: false }))).status).toBe(401);
  });

  it("rejects a 200 whose rule breaks the shared schema, and maps a failing transport to NETWORK", async () => {
    const broken: Transport = async () => ({ status: 200, body: { ruleId: "rule_12" } });
    expect((await rejection(createApiClient(broken).updateRule("rule_12", { active: false }))).code).toBe("INVALID_RESPONSE");
    const offline: Transport = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect((await rejection(createApiClient(offline).updateRule("rule_12", { active: false }))).code).toBe("NETWORK");
  });
});

describe("listReports (GET /admin/reports)", () => {
  it("serializes filters exactly like the official query example", async () => {
    const transport = vi.fn<Transport>().mockResolvedValue({ status: 200, body: { total: 0, items: [] } });
    await createApiClient(transport).listReports({ reportedOnly: false, source: "comment", limit: 20, offset: 0 });
    expect(transport).toHaveBeenCalledWith({ method: "GET", path: "/admin/reports", query: officialReportsQuery });
  });

  it("sends no filters when none are given (the contract defaults apply)", async () => {
    const transport = vi.fn<Transport>().mockResolvedValue({ status: 200, body: { total: 0, items: [] } });
    await createApiClient(transport).listReports();
    expect(transport).toHaveBeenCalledWith({ method: "GET", path: "/admin/reports", query: {} });
  });

  it("requires a session", async () => {
    expect((await rejection(createMockApiClient(fast).listReports())).status).toBe(401);
  });

  it("default scenario: all flags are exactly the official reports mock", async () => {
    const result = await (await signedInClient()).listReports({ reportedOnly: false });
    expect(result).toEqual(officialReports);
  });

  it("shows only user reports unless told otherwise", async () => {
    const result = await (await signedInClient()).listReports();
    expect(ids(result.items)).toEqual(["evt_123"]);
    expect(result.total).toBe(1);
  });

  it("demo: user reports, newest first, each with its masked excerpt", async () => {
    const result = await (await signedInClient({ scenario: "demo" })).listReports();
    expect(ids(result.items)).toEqual(["evt_d01", "evt_d03", "evt_d05", "evt_d08", "evt_d12"]);
    expect(result.total).toBe(5);
    for (const item of result.items) {
      expect(item.reportedAt).not.toBeNull();
      expect("excerpt" in item && item.excerpt).toBeTruthy();
    }
  });

  it("an unreported flag never carries an excerpt", async () => {
    const result = await (await signedInClient({ scenario: "demo" })).listReports({ reportedOnly: false, limit: 100 });
    expect(result.total).toBe(12);
    const unreported = result.items.filter((item) => item.reportedAt === null);
    expect(unreported).toHaveLength(7);
    for (const item of unreported) expect("excerpt" in item).toBe(false);
  });

  it("filters by rule (any linked rule), severity and source", async () => {
    const client = await signedInClient({ scenario: "demo" });
    const all = { reportedOnly: false, limit: 100 } as const;
    expect(ids((await client.listReports({ ...all, ruleId: "rule_04" })).items)).toEqual(["evt_d06", "evt_d10", "evt_d12"]);
    expect(ids((await client.listReports({ ...all, severity: "high" })).items)).toEqual(["evt_d03", "evt_d04", "evt_d05", "evt_d07", "evt_d08"]);
    expect(ids((await client.listReports({ ...all, severity: "low" })).items)).toEqual(["evt_d10"]);
    expect(ids((await client.listReports({ ...all, source: "dm_draft" })).items)).toEqual(["evt_d04"]);
    // A draft can never be reported, so it is not in the default (reported only) view.
    expect(await client.listReports({ source: "dm_draft" })).toEqual({ total: 0, items: [] });
  });

  it("combines filters with AND", async () => {
    const result = await (await signedInClient({ scenario: "demo" })).listReports({
      reportedOnly: false,
      severity: "medium",
      ruleId: "rule_01",
    });
    expect(ids(result.items)).toEqual(["evt_d01", "evt_d02", "evt_d09", "evt_d12"]);
  });

  it("filters by creation time: `from` is inclusive and `to` is exclusive", async () => {
    const client = await signedInClient({ scenario: "demo" });
    const window = { reportedOnly: false, from: "2026-12-13T00:00:00Z", to: "2026-12-15T12:00:00Z" } as const;
    // evt_d05 was created exactly at `to`, so it is out; the open-ended side stays open.
    expect(ids((await client.listReports(window)).items)).toEqual(["evt_d06", "evt_d07", "evt_d08", "evt_d09"]);
    expect(ids((await client.listReports({ reportedOnly: false, from: "2026-12-15T12:00:00Z" })).items)).toEqual([
      "evt_d01", "evt_d02", "evt_d03", "evt_d04", "evt_d05",
    ]);
  });

  it("pages after counting: total is the full count, an empty page is valid", async () => {
    const client = await signedInClient({ scenario: "demo" });
    const second = await client.listReports({ limit: 2, offset: 2 });
    expect(ids(second.items)).toEqual(["evt_d05", "evt_d08"]);
    expect(second.total).toBe(5);
    expect(await client.listReports({ limit: 2, offset: 50 })).toEqual({ total: 5, items: [] });
  });

  it.each([
    ["from not before to", { from: "2026-12-15T00:00:00Z", to: "2026-12-14T00:00:00Z" }],
    ["limit 0", { limit: "0" }],
    ["limit 101", { limit: "101" }],
    ["a negative offset", { offset: "-1" }],
    ["an unknown source", { source: "story" }],
    ["a non-boolean reportedOnly", { reportedOnly: "yes" }],
    ["an unknown filter", { colour: "red" }],
    ["a timestamp without a zone", { from: "2026-12-15" }],
  ])("rejects %s with the official 400", async (_name, query) => {
    const transport = createMockTransport({ ...fast, signedIn: true });
    const response = await transport({ method: "GET", path: "/admin/reports", query });
    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ error: { code: "INVALID_INPUT" } });
  });

  it("empty scenario: a valid empty page", async () => {
    expect(await (await signedInClient({ scenario: "empty" })).listReports()).toEqual({ total: 0, items: [] });
  });

  it("error and unauthorized scenarios answer with the official bodies", async () => {
    expect((await rejection((await signedInClient({ scenario: "error" })).listReports())).status).toBe(500);
    expect((await rejection((await signedInClient({ scenario: "unauthorized" })).listReports())).status).toBe(401);
  });

  it("rejects a response that shows text for an unreported flag (strict schema)", async () => {
    const leaky: Transport = async () => ({
      status: 200,
      body: {
        total: 1,
        items: [{ ...officialReports.items[1], excerpt: "private text" }],
      },
    });
    expect((await rejection(createApiClient(leaky).listReports({ reportedOnly: false }))).code).toBe("INVALID_RESPONSE");
  });
});

describe("getStats (GET /admin/stats)", () => {
  it("requires a session", async () => {
    expect((await rejection(createMockApiClient(fast).getStats())).status).toBe(401);
  });

  it("default scenario: exactly the official statistics mock", async () => {
    expect(await (await signedInClient()).getStats()).toEqual(officialStats);
  });

  it("demo: counts match the known dataset", async () => {
    expect(await (await signedInClient({ scenario: "demo" })).getStats()).toEqual({
      flagCount: 12,
      reportCount: 5,
      bySeverity: { low: 1, medium: 6, high: 5 },
      topRule: { ruleId: "rule_01", count: 5 },
    });
  });

  it("agrees with the reports list for the same data (one dataset behind both)", async () => {
    for (const scenario of ["default", "demo", "empty"] as const) {
      const client = await signedInClient({ scenario });
      const stats = await client.getStats();
      expect(stats.flagCount).toBe((await client.listReports({ reportedOnly: false, limit: 100 })).total);
      expect(stats.reportCount).toBe((await client.listReports({ limit: 100 })).total);
    }
  });

  it("a rule saved with PATCH does not rewrite history: flags keep their severity", async () => {
    const client = await signedInClient({ scenario: "demo" });
    await client.updateRule("rule_01", { severity: "high" });
    expect((await client.getStats()).bySeverity).toEqual({ low: 1, medium: 6, high: 5 });
  });

  it("limits the counts to a window; equal rule counts break ties by ascending ruleId", async () => {
    const stats = await (await signedInClient({ scenario: "demo" })).getStats({
      from: "2026-12-13T00:00:00Z",
      to: "2026-12-15T12:00:00Z",
    });
    expect(stats).toEqual({
      flagCount: 4,
      reportCount: 1,
      bySeverity: { low: 0, medium: 2, high: 2 },
      topRule: { ruleId: "rule_01", count: 1 },
    });
  });

  it("an empty range is all zeros with no top rule", async () => {
    const client = await signedInClient({ scenario: "demo" });
    const empty = { flagCount: 0, reportCount: 0, bySeverity: { low: 0, medium: 0, high: 0 }, topRule: null };
    expect(await client.getStats({ from: "2027-01-01T00:00:00Z" })).toEqual(empty);
    expect(await (await signedInClient({ scenario: "empty" })).getStats()).toEqual(empty);
  });

  it("serializes the window as `from` and `to` query text", async () => {
    const transport = vi.fn<Transport>().mockResolvedValue({
      status: 200,
      body: { flagCount: 0, reportCount: 0, bySeverity: { low: 0, medium: 0, high: 0 }, topRule: null },
    });
    await createApiClient(transport).getStats({ from: "2026-12-01T00:00:00Z", to: "2026-12-08T00:00:00Z" });
    expect(transport).toHaveBeenCalledWith({
      method: "GET",
      path: "/admin/stats",
      query: { from: "2026-12-01T00:00:00Z", to: "2026-12-08T00:00:00Z" },
    });
  });

  it.each([
    ["from not before to", { from: "2026-12-15T00:00:00Z", to: "2026-12-15T00:00:00Z" }],
    ["a filter statistics do not accept", { severity: "high" }],
  ])("rejects %s with the official 400", async (_name, query) => {
    const transport = createMockTransport({ ...fast, signedIn: true });
    expect((await transport({ method: "GET", path: "/admin/stats", query })).status).toBe(400);
  });

  it("error and unauthorized scenarios answer with the official bodies", async () => {
    expect((await rejection((await signedInClient({ scenario: "error" })).getStats())).status).toBe(500);
    expect((await rejection((await signedInClient({ scenario: "unauthorized" })).getStats())).status).toBe(401);
  });

  it("rejects numbers that cannot add up (severity buckets must equal flagCount)", async () => {
    const wrong: Transport = async () => ({
      status: 200,
      body: { flagCount: 3, reportCount: 1, bySeverity: { low: 0, medium: 1, high: 0 }, topRule: { ruleId: "r", count: 1 } },
    });
    expect((await rejection(createApiClient(wrong).getStats())).code).toBe("INVALID_RESPONSE");
  });
});

describe("routing", () => {
  it("unknown admin routes and methods stay 404", async () => {
    const transport = createMockTransport({ ...fast, signedIn: true });
    expect((await transport({ method: "GET", path: "/admin/rules/rule_12" })).status).toBe(404);
    expect((await transport({ method: "POST", path: "/admin/rules/rule_12" })).status).toBe(404);
    expect((await transport({ method: "PATCH", path: "/admin/rules" })).status).toBe(404);
    expect((await transport({ method: "DELETE", path: "/admin/reports" })).status).toBe(404);
  });
});
