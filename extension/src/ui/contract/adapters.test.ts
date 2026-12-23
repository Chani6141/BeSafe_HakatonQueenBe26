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

  it("returns null for an inconsistent result (matched but no severity or category)", () => {
    expect(toBadgeViewModel(result({ severity: null }))).toBeNull();
    expect(toBadgeViewModel(result({ category: null }))).toBeNull();
  });

  it("starts every item as not reported (ASSUMPTION: the contract has no such data)", () => {
    expect(toBadgeViewModel(fixtureFor("medium", "en"))!.alreadyReported).toBe(false);
  });

  it("maps a single category: severity variant, one group, total 1", () => {
    const vm = toBadgeViewModel(fixtureFor("medium", "en"))!;
    expect(vm.variant).toBe("severity");
    expect(vm.severity).toBe("medium");
    expect(vm.category).toBe("harassment");
    expect(vm.totalExplanations).toBe(1);
    expect(vm.groups).toHaveLength(1);
    expect(vm.primaryExplanation).toBe(vm.groups[0].explanations[0]);
  });

  it("keeps the groups exactly as supplied: same order, nothing sorted or merged", () => {
    const input = fixtureFor("multi", "en");
    const vm = toBadgeViewModel(input)!;
    expect(vm.groups).toEqual(input.displayCategories);
    // A deliberately odd order stays odd: the UI never sorts.
    const odd = result({ displayCategories: [...input.displayCategories].reverse() });
    expect(toBadgeViewModel(odd)!.groups.map((g) => g.category)).toEqual(["personal_info", "harassment", "threats"]);
  });

  it("N counts explanations, not categories or rules", () => {
    expect(toBadgeViewModel(fixtureFor("multi", "en"))!.totalExplanations).toBe(3); // 3 categories, 1 each
    const same = toBadgeViewModel(fixtureFor("sameCategory", "en"))!;
    expect(same.groups).toHaveLength(1); // one category...
    expect(same.totalExplanations).toBe(3); // ...three explanations
    const mixed = toBadgeViewModel(fixtureFor("mixedSelfHarm", "en"))!;
    expect(mixed.groups).toHaveLength(3);
    expect(mixed.totalExplanations).toBe(4);
  });

  it("drops blank explanations so the count matches what can be shown", () => {
    const vm = toBadgeViewModel(
      result({ displayCategories: [{ category: "harassment", severity: "medium", explanations: ["one", "  ", ""] }] }),
    )!;
    expect(vm.groups[0].explanations).toEqual(["one"]);
    expect(vm.totalExplanations).toBe(1);
  });

  it("uses the support variant for self_harm alone, still high severity", () => {
    const vm = toBadgeViewModel(fixtureFor("selfHarm", "en"))!;
    expect(vm.variant).toBe("support");
    expect(vm.severity).toBe("high");
  });

  it("uses the support variant whenever hasSelfHarm is true, even if another category wins", () => {
    const input = fixtureFor("mixedSelfHarm", "en");
    expect(input.category).toBe("threats"); // the winner is NOT self_harm
    const vm = toBadgeViewModel(input)!;
    expect(vm.variant).toBe("support");
    // The real severity and category are not rewritten to look like self-harm.
    expect(vm.severity).toBe("high");
    expect(vm.category).toBe("threats");
    // self_harm is first (supplied by the matcher) even though its own severity is low.
    expect(vm.groups[0]).toMatchObject({ category: "self_harm", severity: "low" });
    expect(vm.groups.map((g) => g.category)).toEqual(["self_harm", "threats", "harassment"]);
  });

  it("does not use the support variant when hasSelfHarm is false, whatever the category list says", () => {
    const vm = toBadgeViewModel(result({ hasSelfHarm: false }))!;
    expect(vm.variant).toBe("severity");
  });

  it("takes language from the result and derives dir from it", () => {
    expect(toBadgeViewModel(fixtureFor("high", "he"))).toMatchObject({ language: "he", dir: "rtl" });
    expect(toBadgeViewModel(fixtureFor("high", "en"))).toMatchObject({ language: "en", dir: "ltr" });
  });

  it("tolerates a result without any category list (no explanation, nothing to expand)", () => {
    const vm = toBadgeViewModel(result({ displayCategories: [] }))!;
    expect(vm.groups).toEqual([]);
    expect(vm.primaryExplanation).toBe("");
    expect(vm.totalExplanations).toBe(0);
  });

  it("does not mutate its input", () => {
    const input = fixtureFor("mixedSelfHarm", "he");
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
    expect(vm.reason).toBe(input.displayCategories[0].explanations[0]);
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

  it("self_harm alone: the support card, no warning text, no alternatives", () => {
    const vm = toComposerViewModel(fixtureFor("selfHarm", "he"))!;
    expect(vm.variant).toBe("support");
    expect(vm.alternatives).toEqual([]);
    expect(vm.reason).toBe("");
  });

  it("hasSelfHarm wins even with another top category, and ignores alternatives it was given", () => {
    const input = result({ ...fixtureFor("mixedSelfHarm", "en"), alternatives: ["Maybe say it another way."] });
    expect(input.category).toBe("threats");
    const vm = toComposerViewModel(input)!;
    expect(vm.variant).toBe("support");
    expect(vm.alternatives).toEqual([]);
    expect(vm.reason).toBe("");
    // The real severity and category are carried unchanged.
    expect(vm).toMatchObject({ severity: "high", category: "threats" });
  });

  it("no self-harm: still the regular warning", () => {
    expect(toComposerViewModel(fixtureFor("multi", "en"))!.variant).toBe("warning");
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
