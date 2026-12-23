import type { AdminRule } from "@besafe/shared";
import { describe, expect, it } from "vitest";
import { demoRules } from "./api/demoRules";
import { NO_FILTERS, applyFilters, hasFilters, matchesFilters, parseFilters, rulesListPathFromState, withFilters, withoutFilters } from "./rulesFilters";

const rule = (patch: Partial<AdminRule>): AdminRule => ({ ...demoRules[0]!, ...patch });
const rules = [
  rule({ ruleId: "rule_01", category: "harassment", severity: "medium", active: true }),
  rule({ ruleId: "Rule_12", category: "threats", severity: "high", active: true }),
  rule({ ruleId: "rule_13", category: "self_harm", severity: "high", active: false }),
  rule({ ruleId: "scam_1", category: "scam", severity: "low", active: false }),
];
const ids = (list: AdminRule[]) => list.map((item) => item.ruleId);

describe("parseFilters", () => {
  it("reads the four filters and ignores unknown values", () => {
    expect(parseFilters("?q=rule&category=threats&severity=high&status=active")).toEqual({ q: "rule", category: "threats", severity: "high", status: "active" });
    expect(parseFilters("?category=nope&severity=urgent&status=maybe&q=")).toEqual(NO_FILTERS);
    expect(parseFilters("")).toEqual(NO_FILTERS);
  });
  it("does not treat support as a severity", () => {
    expect(parseFilters("?severity=support").severity).toBe("");
  });
  it("limits the search length", () => {
    expect(parseFilters(`?q=${"a".repeat(200)}`).q).toHaveLength(64);
  });
});

describe("applyFilters", () => {
  it("returns everything with no filters and keeps the order", () => {
    expect(ids(applyFilters(rules, NO_FILTERS))).toEqual(["rule_01", "Rule_12", "rule_13", "scam_1"]);
  });
  it("searches the rule ID: partial, case-insensitive, trimmed", () => {
    expect(ids(applyFilters(rules, { ...NO_FILTERS, q: "  RULE_1 " }))).toEqual(["Rule_12", "rule_13"]);
    expect(ids(applyFilters(rules, { ...NO_FILTERS, q: "cam" }))).toEqual(["scam_1"]);
    expect(applyFilters(rules, { ...NO_FILTERS, q: "zzz" })).toEqual([]);
  });
  it("filters by category, severity and status", () => {
    expect(ids(applyFilters(rules, { ...NO_FILTERS, category: "threats" }))).toEqual(["Rule_12"]);
    expect(ids(applyFilters(rules, { ...NO_FILTERS, severity: "high" }))).toEqual(["Rule_12", "rule_13"]);
    expect(ids(applyFilters(rules, { ...NO_FILTERS, status: "active" }))).toEqual(["rule_01", "Rule_12"]);
    expect(ids(applyFilters(rules, { ...NO_FILTERS, status: "inactive" }))).toEqual(["rule_13", "scam_1"]);
  });
  it("filters self-harm by its real severity", () => {
    expect(ids(applyFilters(rules, { ...NO_FILTERS, severity: "high", category: "self_harm" }))).toEqual(["rule_13"]);
    expect(applyFilters(rules, { ...NO_FILTERS, severity: "low", category: "self_harm" })).toEqual([]);
  });
  it("combines filters with AND", () => {
    expect(ids(applyFilters(rules, { q: "rule", category: "", severity: "high", status: "inactive" }))).toEqual(["rule_13"]);
    expect(matchesFilters(rules[0]!, { ...NO_FILTERS, severity: "high" })).toBe(false);
  });
});

describe("hasFilters and the address", () => {
  it("is false for no filters and for a blank search", () => {
    expect(hasFilters(NO_FILTERS)).toBe(false);
    expect(hasFilters({ ...NO_FILTERS, q: "   " })).toBe(false);
    expect(hasFilters({ ...NO_FILTERS, status: "active" })).toBe(true);
  });
  it("withFilters keeps other parameters, drops empty values and the page", () => {
    const next = withFilters(new URLSearchParams("page=3&x=1&status=active"), { category: "threats", status: "" });
    expect(next.toString()).toBe("x=1&category=threats");
    expect(withFilters(new URLSearchParams("q=a"), { q: "   " }).has("q")).toBe(false);
  });
  it("withoutFilters clears all four and the page but keeps the rest", () => {
    expect(withoutFilters(new URLSearchParams("q=a&category=scam&severity=low&status=active&page=2&x=1")).toString()).toBe("x=1");
  });
});

describe("rulesListPathFromState", () => {
  it("returns to the list with its filters and page", () => {
    expect(rulesListPathFromState({ rulesSearch: "?q=rule&status=active&page=2" })).toBe("/rules?q=rule&status=active&page=2");
  });
  it("keeps only known, valid parameters", () => {
    expect(rulesListPathFromState({ rulesSearch: "?status=active&evil=//x.com&category=bogus&page=0" })).toBe("/rules?status=active");
  });
  it("falls back to the page number, then to the plain list", () => {
    expect(rulesListPathFromState({ rulesPage: 2 })).toBe("/rules?page=3");
    expect(rulesListPathFromState({ rulesSearch: "?bogus=1" })).toBe("/rules");
    expect(rulesListPathFromState(null)).toBe("/rules");
  });
});
