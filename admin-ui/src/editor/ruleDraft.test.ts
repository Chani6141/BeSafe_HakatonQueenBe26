import { AdminRuleSchema, AdminRuleUpdateSchema, type AdminRule } from "@besafe/shared";
import { describe, expect, it } from "vitest";
import officialRules from "../../../docs/mocks/admin.rules.response.json";
import { demoRules } from "../api/demoRules";
import { LIMITS, addKeyword, draftFromRule, draftToRule, draftToUpdate, isDirty, validateDraft, type RuleDraft } from "./ruleDraft";

const official = officialRules.items[0] as AdminRule;
const base = demoRules[0]!; // rule_01, harassment, with one rewrite per language
const selfHarm = demoRules.find((rule) => rule.category === "self_harm")!;

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.freeze(value);
    for (const inner of Object.values(value)) deepFreeze(inner);
  }
  return value;
}

describe("draftFromRule / draftToRule", () => {
  it("copies the rule, so changing the draft cannot touch the loaded rule", () => {
    const rule = structuredClone(base);
    const draft = draftFromRule(rule);
    draft.keywords.he.push("חדש");
    draft.rewrites.en[0] = "changed";
    draft.reasons.he = "changed";
    expect(rule).toEqual(base);
  });

  it("does not need to modify a frozen rule", () => {
    expect(() => draftFromRule(deepFreeze(structuredClone(base)))).not.toThrow();
  });

  it("round-trips every rule unchanged", () => {
    for (const rule of [official, ...demoRules]) {
      expect(draftToRule(rule.ruleId, draftFromRule(rule))).toEqual({ ...rule, readerExplanationsByLanguage: rule.readerExplanationsByLanguage ?? rule.explanationsByLanguage });
    }
  });

  it("tells a changed draft from an untouched one", () => {
    const original = draftFromRule(base);
    expect(isDirty(original, draftFromRule(base))).toBe(false);
    expect(isDirty(original, { ...draftFromRule(base), active: false })).toBe(true);
  });
});

describe("validateDraft", () => {
  it("accepts the official rule and every demo rule as loaded", () => {
    for (const rule of [official, ...demoRules]) expect(validateDraft(rule.ruleId, draftFromRule(rule))).toEqual([]);
  });

  const mutations: Array<[string, (draft: RuleDraft) => void, string]> = [
    ["no Hebrew keyword", (d) => (d.keywords.he = []), "keywordsMin"],
    ["no English keyword", (d) => (d.keywords.en = []), "keywordsMin"],
    ["51 keywords", (d) => (d.keywords.en = Array.from({ length: 51 }, (_, n) => `w${n}`)), "keywordsMax"],
    ["blank keyword", (d) => (d.keywords.en = ["ok", "   "]), "keywordEmpty"],
    ["keyword over 100 characters", (d) => (d.keywords.en = ["x".repeat(101)]), "keywordTooLong"],
    ["blank Hebrew reason", (d) => (d.reasons.he = "  "), "reasonEmpty"],
    ["reason over 500 characters", (d) => (d.reasons.en = "x".repeat(501)), "reasonTooLong"],
    ["six rewrites", (d) => (d.rewrites.en = Array.from({ length: 6 }, (_, n) => `r${n}`)), "rewritesMax"],
    ["blank rewrite", (d) => (d.rewrites.he = [""]), "rewriteEmpty"],
    ["rewrite over 300 characters", (d) => (d.rewrites.he = ["x".repeat(301)]), "rewriteTooLong"],
    ["self-harm with rewrites", (d) => (d.category = "self_harm"), "selfHarmRewrites"],
  ];

  it.each(mutations)("reports %s", (_name, mutate, kind) => {
    const draft = draftFromRule(base);
    mutate(draft);
    expect(validateDraft(base.ruleId, draft).map((issue) => issue.kind)).toContain(kind);
  });

  it("agrees with the official schema: valid exactly when AdminRuleSchema accepts it", () => {
    const cases: Array<(draft: RuleDraft) => void> = [
      () => {},
      ...mutations.map(([, mutate]) => mutate),
      (d) => (d.rewrites = { he: [], en: [] }),
      (d) => {
        d.category = "self_harm";
        d.rewrites = { he: [], en: [] };
      },
      (d) => (d.keywords.he = Array.from({ length: 50 }, (_, n) => `w${n}`)),
      (d) => (d.rewrites.en = Array.from({ length: 5 }, (_, n) => `r${n}`)),
      (d) => (d.reasons.en = "x".repeat(500)),
    ];
    for (const mutate of cases) {
      const draft = draftFromRule(base);
      mutate(draft);
      const schemaOk = AdminRuleSchema.safeParse(draftToRule(base.ruleId, draft)).success;
      expect(validateDraft(base.ruleId, draft).length === 0).toBe(schemaOk);
    }
  });

  it("reports the self-harm conflict without deleting or changing the rewrites", () => {
    const draft = draftFromRule(base);
    draft.category = "self_harm";
    const before = structuredClone(draft);
    expect(validateDraft(base.ruleId, draft)).toContainEqual({ kind: "selfHarmRewrites" });
    expect(draft).toEqual(before);
    expect(draft.rewrites.he).toEqual(base.alternativesByLanguage.he);
  });

  it("is satisfied once the self-harm rewrites are removed by the user", () => {
    const draft = draftFromRule(base);
    draft.category = "self_harm";
    draft.rewrites = { he: [], en: [] };
    expect(validateDraft(base.ruleId, draft)).toEqual([]);
  });

  it("lets a rule that is self-harm from the start stay valid", () => {
    expect(selfHarm.alternativesByLanguage).toEqual({ he: [], en: [] });
    expect(validateDraft(selfHarm.ruleId, draftFromRule(selfHarm))).toEqual([]);
  });
});

describe("addKeyword", () => {
  it("adds a trimmed keyword at the end, leaving the list as it was", () => {
    const current = ["a"];
    expect(addKeyword(current, "  b  ")).toEqual({ ok: true, keywords: ["a", "b"] });
    expect(current).toEqual(["a"]);
  });

  it("refuses an empty, a too long, a repeated and an over-the-limit keyword", () => {
    expect(addKeyword(["a"], "   ")).toEqual({ ok: false, reason: "empty" });
    expect(addKeyword(["a"], "x".repeat(LIMITS.keywordLength + 1))).toEqual({ ok: false, reason: "tooLong" });
    expect(addKeyword(["a"], "a")).toEqual({ ok: false, reason: "duplicate" });
    expect(addKeyword(Array.from({ length: LIMITS.keywordsMax }, (_, n) => `w${n}`), "new")).toEqual({ ok: false, reason: "full" });
  });

  it("accepts a keyword of exactly 100 characters", () => {
    expect(addKeyword([], "x".repeat(100)).ok).toBe(true);
  });
});

describe("draftToUpdate (what Save sends)", () => {
  const draftOf = () => draftFromRule(base);

  it("is empty when nothing changed, and again after a change is undone", () => {
    expect(draftToUpdate(base, draftOf())).toEqual({});
    const draft = draftOf();
    draft.keywords.en.push("jerk");
    draft.keywords.en.pop();
    expect(draftToUpdate(base, draft)).toEqual({});
  });

  it("holds only the scalar fields that changed", () => {
    const draft = draftOf();
    draft.severity = "high";
    draft.active = false;
    expect(draftToUpdate(base, draft)).toEqual({ severity: "high", active: false });
  });

  it("sends a changed map whole (both languages), and leaves the other maps out", () => {
    const draft = draftOf();
    draft.keywords.en = [...draft.keywords.en, "jerk"];
    expect(draftToUpdate(base, draft)).toEqual({ patternsByLanguage: { he: base.patternsByLanguage.he, en: [...base.patternsByLanguage.en, "jerk"] } });
    const reasons = draftOf();
    reasons.reasons.he = "סיבה חדשה";
    expect(draftToUpdate(base, reasons)).toEqual({ explanationsByLanguage: { he: "סיבה חדשה", en: base.explanationsByLanguage.en } });
    const rewrites = draftOf();
    rewrites.rewrites.en = [];
    expect(draftToUpdate(base, rewrites)).toEqual({ alternativesByLanguage: { he: base.alternativesByLanguage.he, en: [] } });
  });

  it("never contains the rule id, and is accepted by the official update schema", () => {
    const draft = draftOf();
    draft.category = "scam";
    draft.severity = "low";
    draft.keywords.he = ["חדש"];
    const update = draftToUpdate(base, draft);
    expect(update).not.toHaveProperty("ruleId");
    expect(AdminRuleUpdateSchema.safeParse(update).success).toBe(true);
  });
});
