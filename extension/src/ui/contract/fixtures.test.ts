import { describe, expect, it } from "vitest";
import { FIXTURE_IDS, fixtureFor } from "../../../playground/fixtures";
import { toBadgeViewModel, toComposerViewModel } from "./adapters";
import type { Language } from "./types";

const LANGUAGES: Language[] = ["he", "en"];
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/; // contract section 2
const hebrewLetters = /[֐-׿]/;

describe("Playground fixtures follow the contract draft", () => {
  for (const id of FIXTURE_IDS) {
    for (const language of LANGUAGES) {
      it(`${id} / ${language} is a valid MatchResult`, () => {
        const r = fixtureFor(id, language);
        expect(r.language).toBe(language);

        if (!r.matched) {
          // Contract: no match = false, null severity and category, three empty arrays.
          expect(r.severity).toBeNull();
          expect(r.category).toBeNull();
          expect([r.matchedRuleIds, r.explanations, r.alternatives]).toEqual([[], [], []]);
          expect(r.hasSelfHarm).toBe(false);
          expect(r.displayCategories).toEqual([]);
          return;
        }

        expect(r.severity).not.toBeNull();
        expect(r.category).not.toBeNull();
        expect(r.matchedRuleIds.length).toBeGreaterThanOrEqual(1);
        expect(r.explanations).toHaveLength(r.matchedRuleIds.length); // one per rule, same order
        expect(new Set(r.matchedRuleIds).size).toBe(r.matchedRuleIds.length); // distinct
        for (const ruleId of r.matchedRuleIds) expect(ruleId).toMatch(ID_PATTERN);
        for (const text of [...r.explanations, ...r.alternatives]) {
          expect(text.trim()).not.toBe("");
          expect(hebrewLetters.test(text)).toBe(language === "he");
        }

        // The agreed fields (contract section 6): the category list holds exactly the explanations.
        const grouped = r.displayCategories.flatMap((group) => group.explanations);
        expect([...grouped].sort()).toEqual([...r.explanations].sort());
        expect(new Set(r.displayCategories.map((group) => group.category)).size).toBe(r.displayCategories.length);
        expect(r.hasSelfHarm).toBe(r.displayCategories.some((group) => group.category === "self_harm"));
        if (r.hasSelfHarm) {
          expect(r.displayCategories[0].category).toBe("self_harm"); // first, whatever its severity
          expect(r.alternatives).toEqual([]); // the matcher keeps them empty
        }
      });
    }
  }

  it("every matched fixture is accepted by both adapters", () => {
    for (const id of FIXTURE_IDS.filter((x) => x !== "noMatch")) {
      for (const language of LANGUAGES) {
        expect(toBadgeViewModel(fixtureFor(id, language)), `${id}/${language}`).not.toBeNull();
        expect(toComposerViewModel(fixtureFor(id, language)), `${id}/${language}`).not.toBeNull();
      }
    }
  });

  it("covers the self_harm cases: alone, and mixed with a higher-severity category that wins", () => {
    const alone = fixtureFor("selfHarm", "en");
    expect(alone.displayCategories).toHaveLength(1);
    const mixed = fixtureFor("mixedSelfHarm", "en");
    expect(mixed.hasSelfHarm).toBe(true);
    expect(mixed.category).not.toBe("self_harm"); // another category wins the ranking
    expect(mixed.displayCategories[0].severity).toBe("low"); // self_harm is first despite low severity
    expect(mixed.displayCategories.some((group) => group.severity === "high")).toBe(true);
    // The display order is not the reporting order.
    expect(mixed.displayCategories.flatMap((group) => group.explanations)).not.toEqual(mixed.explanations);
  });

  it("covers several explanations inside one category", () => {
    const same = fixtureFor("sameCategory", "en");
    expect(same.displayCategories).toHaveLength(1);
    expect(same.displayCategories[0].explanations).toHaveLength(3);
  });

  it("covers every severity, the multi-rule case and self_harm", () => {
    const matched = FIXTURE_IDS.filter((x) => x !== "noMatch").map((id) => fixtureFor(id, "en"));
    expect(new Set(matched.map((r) => r.severity))).toEqual(new Set(["low", "medium", "high"]));
    expect(matched.some((r) => r.matchedRuleIds.length > 1)).toBe(true);
    expect(matched.some((r) => r.category === "self_harm")).toBe(true);
  });

  it("returns a fresh object every call (tests can mutate safely)", () => {
    const a = fixtureFor("multi", "en");
    a.explanations.push("x");
    expect(fixtureFor("multi", "en").explanations).toHaveLength(3);
  });
});
