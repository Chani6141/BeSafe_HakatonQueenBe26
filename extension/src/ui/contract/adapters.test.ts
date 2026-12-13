import { describe, expect, it } from "vitest";
import { fixtureFor } from "../../../playground/fixtures";
import { MAX_ALTERNATIVES, toBadgeViewModel, toComposerViewModel } from "./adapters";
import type { MatchResult } from "./types";

function result(overrides: Partial<MatchResult> = {}): MatchResult {
  return { ...fixtureFor("medium", "en"), ...overrides };
}

describe("toBadgeViewModel", () => {
  it("returns null when nothing matched, so nothing is rendered", () => {
    expect(toBadgeViewModel(fixtureFor("noMatch", "en"))).toBeNull();
  });

  it("returns null for an inconsistent result (matched but no severity/category/rules)", () => {
    expect(toBadgeViewModel(result({ severity: null }))).toBeNull();
    expect(toBadgeViewModel(result({ category: null }))).toBeNull();
    expect(toBadgeViewModel(result({ matchedRuleIds: [] }))).toBeNull();
  });

  it("starts every item as not reported (ASSUMPTION: the contract has no such data)", () => {
    expect(toBadgeViewModel(fixtureFor("medium", "en"))!.alreadyReported).toBe(false);
  });

  it("maps a single rule: severity variant, one rule, total 1", () => {
    const vm = toBadgeViewModel(fixtureFor("medium", "en"))!;
    expect(vm.variant).toBe("severity");
    expect(vm.severity).toBe("medium");
    expect(vm.category).toBe("harassment");
    expect(vm.totalRules).toBe(1);
    expect(vm.rules).toHaveLength(1);
    expect(vm.primary).toBe(vm.rules[0]);
  });

  it("N is the total number of matched rules and the contract order is kept", () => {
    const input = fixtureFor("multi", "en");
    const vm = toBadgeViewModel(input)!;
    expect(vm.totalRules).toBe(3);
    expect(vm.rules.map((rule) => rule.ruleId)).toEqual(input.matchedRuleIds);
    expect(vm.rules.map((rule) => rule.explanation)).toEqual(input.explanations);
  });

  it("only the winning rule carries severity and category (per-rule data is an open question)", () => {
    const vm = toBadgeViewModel(fixtureFor("multi", "en"))!;
    expect(vm.rules[0]).toMatchObject({ severity: "high", category: "threats" });
    expect(vm.rules[1].severity).toBeUndefined();
    expect(vm.rules[1].category).toBeUndefined();
  });

  it("uses the support variant for self_harm, still high severity", () => {
    const vm = toBadgeViewModel(fixtureFor("selfHarm", "en"))!;
    expect(vm.variant).toBe("support");
    expect(vm.severity).toBe("high");
  });

  it("takes language from the result and derives dir from it", () => {
    expect(toBadgeViewModel(fixtureFor("high", "he"))).toMatchObject({ language: "he", dir: "rtl" });
    expect(toBadgeViewModel(fixtureFor("high", "en"))).toMatchObject({ language: "en", dir: "ltr" });
  });

  it("tolerates fewer explanations than rule ids (keeps every rule, empty explanation)", () => {
    const vm = toBadgeViewModel(result({ matchedRuleIds: ["a", "b"], explanations: ["only one"] }))!;
    expect(vm.totalRules).toBe(2);
    expect(vm.rules.map((rule) => rule.explanation)).toEqual(["only one", ""]);
  });

  it("does not mutate its input", () => {
    const input = fixtureFor("multi", "he");
    const snapshot = JSON.parse(JSON.stringify(input));
    toBadgeViewModel(input);
    expect(input).toEqual(snapshot);
  });
});

describe("toComposerViewModel", () => {
  it("returns null when nothing matched, so stale UI can be removed", () => {
    expect(toComposerViewModel(fixtureFor("noMatch", "he"))).toBeNull();
  });

  it("maps the winning rule's reason and alternatives", () => {
    const input = fixtureFor("medium", "en");
    const vm = toComposerViewModel(input)!;
    expect(vm.variant).toBe("warning");
    expect(vm.severity).toBe("medium");
    expect(vm.reason).toBe(input.explanations[0]);
    expect(vm.alternatives).toEqual(input.alternatives);
  });

  it(`never returns more than ${MAX_ALTERNATIVES} alternatives`, () => {
    const vm = toComposerViewModel(
      result({ alternatives: ["a", "b", "c", "d", "e"] }),
    )!;
    expect(vm.alternatives).toEqual(["a", "b", "c"]);
  });

  it("drops blank alternatives and trims the rest", () => {
    const vm = toComposerViewModel(result({ alternatives: ["  hello  ", "", "   ", "bye"] }))!;
    expect(vm.alternatives).toEqual(["hello", "bye"]);
  });

  it("suppresses alternatives and the warning text for self_harm (support card instead)", () => {
    const input = fixtureFor("selfHarm", "he");
    expect(input.alternatives.length).toBeGreaterThan(0); // the matcher may return some
    const vm = toComposerViewModel(input)!;
    expect(vm.variant).toBe("support");
    expect(vm.alternatives).toEqual([]);
    expect(vm.reason).toBe("");
  });

  it("derives dir from language", () => {
    expect(toComposerViewModel(fixtureFor("medium", "he"))?.dir).toBe("rtl");
    expect(toComposerViewModel(fixtureFor("medium", "en"))?.dir).toBe("ltr");
  });

  it("does not mutate its input", () => {
    const input = fixtureFor("medium", "en");
    const snapshot = JSON.parse(JSON.stringify(input));
    toComposerViewModel(input);
    expect(input).toEqual(snapshot);
  });
});
