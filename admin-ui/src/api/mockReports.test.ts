import { AdminReportsResponseSchema, AdminStatsResponseSchema, type AdminEvent } from "@besafe/shared";
import { describe, expect, it } from "vitest";
import officialReports from "../../../docs/mocks/admin.reports.response.json";
import officialRules from "../../../docs/mocks/admin.rules.response.json";
import officialStats from "../../../docs/mocks/admin.stats.response.json";
import { demoEvents } from "./demoReports";
import { demoRules } from "./demoRules";
import { computeStats, queryReports } from "./mockReports";

const defaults = { reportedOnly: false, limit: 20, offset: 0 } as const;

function flag(eventId: string, createdAt: string, matchedRuleIds: string[], severity: AdminEvent["severity"] = "medium"): AdminEvent {
  return { eventId, createdAt, source: "comment", language: "en", severity, matchedRuleIds, reportedAt: null };
}

describe("the mock datasets are consistent", () => {
  it("the demo events are valid contract data", () => {
    expect(AdminReportsResponseSchema.safeParse({ total: demoEvents.length, items: demoEvents }).success).toBe(true);
    expect(new Set(demoEvents.map((event) => event.eventId)).size).toBe(demoEvents.length);
  });

  it("every demo event points at a demo rule, and every official event at the official rule", () => {
    const demoIds = new Set(demoRules.map((rule) => rule.ruleId));
    for (const event of demoEvents) for (const id of event.matchedRuleIds) expect(demoIds.has(id)).toBe(true);
    const officialIds = new Set(officialRules.items.map((rule) => rule.ruleId));
    for (const event of officialReports.items) for (const id of event.matchedRuleIds) expect(officialIds.has(id)).toBe(true);
  });

  it("only reported events carry text, and drafts are never reported", () => {
    for (const event of [...demoEvents, ...(officialReports.items as AdminEvent[])]) {
      if (event.reportedAt === null) expect("excerpt" in event).toBe(false);
      else expect(event.source).not.toBe("dm_draft");
    }
  });

  it("the official statistics mock is what the official events produce", () => {
    expect(computeStats(officialReports.items as AdminEvent[], {})).toEqual(officialStats);
  });
});

describe("queryReports", () => {
  it("sorts newest first and breaks equal times by ascending eventId", () => {
    const events = [
      flag("evt_b", "2026-12-10T10:00:00Z", ["r"]),
      flag("evt_old", "2026-12-09T10:00:00Z", ["r"]),
      flag("evt_a", "2026-12-10T10:00:00Z", ["r"]),
      flag("evt_new", "2026-12-11T10:00:00Z", ["r"]),
    ];
    expect(queryReports(events, defaults).items.map((event) => event.eventId)).toEqual(["evt_new", "evt_a", "evt_b", "evt_old"]);
  });

  it("does not change the list it is given", () => {
    const events = [flag("evt_2", "2026-12-10T10:00:00Z", ["r"]), flag("evt_1", "2026-12-11T10:00:00Z", ["r"])];
    queryReports(events, defaults);
    expect(events.map((event) => event.eventId)).toEqual(["evt_2", "evt_1"]);
  });
});

describe("computeStats", () => {
  it("breaks equal rule counts by ascending ruleId", () => {
    const events = [flag("e1", "2026-12-10T10:00:00Z", ["rule_b"]), flag("e2", "2026-12-10T11:00:00Z", ["rule_a"])];
    expect(computeStats(events, {}).topRule).toEqual({ ruleId: "rule_a", count: 1 });
  });

  it("counts one flag per event but one hit per linked rule", () => {
    const stats = computeStats([flag("e1", "2026-12-10T10:00:00Z", ["rule_a", "rule_b"], "high")], {});
    expect(stats).toEqual({ flagCount: 1, reportCount: 0, bySeverity: { low: 0, medium: 0, high: 1 }, topRule: { ruleId: "rule_a", count: 1 } });
  });

  it("always produces data the shared schema accepts, including for no events", () => {
    for (const events of [[], demoEvents]) {
      expect(AdminStatsResponseSchema.safeParse(computeStats(events, {})).success).toBe(true);
    }
  });
});
