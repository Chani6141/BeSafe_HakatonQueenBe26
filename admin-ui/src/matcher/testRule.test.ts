import type { AdminRule } from "@besafe/shared";
import { compileRules, matchText } from "@besafe/rule-engine";
import { describe, expect, it } from "vitest";
import officialRules from "../../../docs/mocks/admin.rules.response.json";
import { demoRules } from "../api/demoRules";
import { draftFromRule, type RuleDraft } from "../editor/ruleDraft";
import { rulesForTest, testSample } from "./testRule";

const rule01 = demoRules[0]!; // harassment, medium: he מטומטם, דביל / en loser, idiot
const SAMPLES = [
  "you are such a loser",
  "what an IDIOT",
  "idi0t and l0ser",
  "loooser",
  "idiotic",
  "מטומטם",
  "והמטומטמת הזאת שוב כתבה עלי",
  "הדביל",
  "מְטוֹמְטָם",
  "don't tell anyone, you loser",
  "אל תספרי לאף אחד, דביל",
  "you won a prize",
  "have a nice day",
  "שלום מה שלומך",
  "",
];

/** The rules a test must use, written out independently of rulesForTest. */
function expectedRules(rules: AdminRule[], id: string, draft: RuleDraft): AdminRule[] {
  const result: AdminRule[] = [];
  for (const rule of rules) {
    const used = rule.ruleId === id ? { ...rule, active: draft.active, category: draft.category, severity: draft.severity, patternsByLanguage: draft.keywords, explanationsByLanguage: draft.reasons, alternativesByLanguage: draft.rewrites } : rule;
    if (used.active) result.push(used);
  }
  return result;
}

describe("testSample agrees with a direct matchText call", () => {
  it.each(SAMPLES)("sample %j, saved rules", (sample) => {
    const draft = draftFromRule(rule01);
    const outcome = testSample(sample, demoRules, rule01.ruleId, draft);
    const direct = matchText(sample, compileRules(expectedRules(demoRules, rule01.ruleId, draft)), "comment");
    expect(outcome.matched).toBe(direct.matched);
    expect(outcome.language).toBe(direct.language);
    expect(outcome.hits.map((hit) => hit.ruleId)).toEqual(direct.matchedRuleIds);
    expect(outcome.editedRuleMatched).toBe(direct.matchedRuleIds.includes("rule_01"));
  });

  it.each(SAMPLES)("sample %j, with an unsaved draft", (sample) => {
    const draft = draftFromRule(rule01);
    draft.keywords.en = ["jerk", "have a nice"];
    draft.keywords.he = ["שלום"];
    draft.severity = "high";
    const outcome = testSample(sample, demoRules, rule01.ruleId, draft);
    const direct = matchText(sample, compileRules(expectedRules(demoRules, rule01.ruleId, draft)), "comment");
    expect(outcome.hits.map((hit) => hit.ruleId)).toEqual(direct.matchedRuleIds);
    expect(outcome.matched).toBe(direct.matched);
  });

  it("works on the official mock rule too", () => {
    const official = officialRules.items[0] as AdminRule;
    const draft = draftFromRule(official);
    const outcome = testSample("והמטומטמת הזאת שוב כתבה עלי", [official], official.ruleId, draft);
    expect(outcome).toMatchObject({ matched: true, language: "he", editedRuleMatched: true, testedRuleCount: 1 });
  });
});

describe("which rules take part", () => {
  it("uses the draft instead of the saved edited rule, in the saved rule's position", () => {
    const draft = draftFromRule(rule01);
    draft.keywords.en = ["jerk"];
    const used = rulesForTest(demoRules, "rule_01", draft);
    expect(used.map((rule) => rule.ruleId)).toEqual(["rule_01", "rule_02", "rule_03", "rule_04", "rule_05", "rule_06", "rule_07"]);
    expect(used[0]!.patternsByLanguage.en).toEqual(["jerk"]);
  });

  it("leaves out inactive rules (rule_08 is off)", () => {
    expect(rulesForTest(demoRules, "rule_01", draftFromRule(rule01)).some((rule) => rule.ruleId === "rule_08")).toBe(false);
    expect(testSample("you won a prize", demoRules, "rule_01", draftFromRule(rule01)).matched).toBe(false);
  });

  it("leaves out the edited rule when the draft is off, and says so", () => {
    const draft = { ...draftFromRule(rule01), active: false };
    const outcome = testSample("you loser", demoRules, "rule_01", draft);
    expect(outcome).toMatchObject({ matched: false, editedRuleTested: false, editedRuleMatched: false, testedRuleCount: 6 });
  });

  it("includes the edited rule when the draft turns an inactive rule on", () => {
    const off = demoRules.find((rule) => !rule.active)!;
    const draft = { ...draftFromRule(off), active: true };
    const outcome = testSample("you won a prize", demoRules, off.ruleId, draft);
    expect(outcome).toMatchObject({ matched: true, editedRuleTested: true, editedRuleMatched: true });
  });

  it("keeps the rule order for ties: the edited rule stays where it was", () => {
    // rule_02 and rule_03 are both high; a sample for both is ranked by rule order.
    const draft = draftFromRule(demoRules[2]!);
    draft.keywords.en = ["both words"];
    const rules = demoRules.map((rule) => (rule.ruleId === "rule_02" ? { ...rule, patternsByLanguage: { ...rule.patternsByLanguage, en: ["both words"] } } : rule));
    const outcome = testSample("both words", rules, "rule_03", draft);
    expect(outcome.hits.map((hit) => hit.ruleId)).toEqual(["rule_02", "rule_03"]);
  });
});

describe("matched keywords", () => {
  it("names the keywords found, in both languages' lists", () => {
    const draft = draftFromRule(rule01);
    expect(testSample("you loser", demoRules, "rule_01", draft).hits[0]!.keywords).toEqual([{ language: "en", keyword: "loser" }]);
    // Hebrew sample with a prefix and an ending: the Hebrew keyword is named.
    expect(testSample("והדבילים", demoRules, "rule_01", draft).hits[0]!.keywords).toEqual([{ language: "he", keyword: "דביל" }]);
    // An English keyword in a mostly Hebrew sentence is still named.
    expect(testSample("הוא כזה loser ודביל", demoRules, "rule_01", draft).hits[0]!.keywords.map((hit) => hit.keyword).sort()).toEqual(["loser", "דביל"].sort());
  });

  it("sees through normalization (0/1/@, repeated letters, niqqud, final letters, case)", () => {
    const draft = draftFromRule(rule01);
    for (const [sample, keyword] of [
      ["IDI0T", "idiot"],
      ["what a loooooser", "loser"],
      ["מְטוֹמְטָם", "מטומטם"],
      ["מטומטמת", "מטומטם"],
    ] as const) {
      const hit = testSample(sample, demoRules, "rule_01", draft).hits[0];
      expect(hit?.keywords.map((k) => k.keyword), sample).toContain(keyword);
    }
  });

  it("does not match a word that only contains a keyword", () => {
    expect(testSample("idiotic", demoRules, "rule_01", draftFromRule(rule01)).matched).toBe(false);
  });

  it("finds at least one keyword for every matched rule, and none for rules that did not match", () => {
    const draft = draftFromRule(rule01);
    for (const sample of SAMPLES) {
      const outcome = testSample(sample, demoRules, "rule_01", draft);
      for (const hit of outcome.hits) expect(hit.keywords.length, `${sample} / ${hit.ruleId}`).toBeGreaterThan(0);
    }
  });

  it("skips keywords that normalize to nothing, like the matcher does", () => {
    const draft = draftFromRule(rule01);
    draft.keywords.en = ["   ", "loser"];
    const outcome = testSample("you loser", demoRules, "rule_01", draft);
    expect(outcome.hits[0]!.keywords).toEqual([{ language: "en", keyword: "loser" }]);
  });
});

describe("testing changes nothing", () => {
  it("does not modify the rules or the draft", () => {
    const rules = structuredClone(demoRules);
    const draft = draftFromRule(rule01);
    const frozenRules = rules.map((rule) => Object.freeze(rule));
    Object.freeze(draft);
    expect(() => testSample("you loser", Object.freeze(frozenRules) as AdminRule[], "rule_01", draft)).not.toThrow();
    expect(rules).toEqual(demoRules);
  });
});
