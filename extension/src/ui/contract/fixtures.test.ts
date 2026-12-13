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
