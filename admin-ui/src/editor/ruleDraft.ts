import { AdminRuleSchema, type AdminRule, type AdminRuleUpdate, type Category, type Language, type Severity } from "@besafe/shared";

/** Limits of the official rule contract (packages/shared), used for counters and the add controls. */
export const LIMITS = {
  keywordsMax: 50,
  keywordLength: 100,
  reasonLength: 500,
  rewritesMax: 5,
  rewriteLength: 300,
} as const;

export const LANGUAGES: readonly Language[] = ["he", "en"];

/**
 * The editable copy of a rule. It holds everything the editor can change (the rule id never
 * changes). Arrays are copies, so editing the draft can never touch the rule that was loaded.
 */
export type RuleDraft = {
  category: Category;
  severity: Severity;
  active: boolean;
  keywords: Record<Language, string[]>;
  reasons: Record<Language, string>;
  readerReasons: Record<Language, string>;
  rewrites: Record<Language, string[]>;
};

export function draftFromRule(rule: AdminRule): RuleDraft {
  return {
    category: rule.category,
    severity: rule.severity,
    active: rule.active,
    keywords: { he: [...rule.patternsByLanguage.he], en: [...rule.patternsByLanguage.en] },
    readerReasons: { ...(rule.readerExplanationsByLanguage ?? rule.explanationsByLanguage) },
    reasons: { he: rule.explanationsByLanguage.he, en: rule.explanationsByLanguage.en },
    rewrites: { he: [...rule.alternativesByLanguage.he], en: [...rule.alternativesByLanguage.en] },
  };
}

/** The draft in the shape of the official rule, for validation (and, later, for saving). */
export function draftToRule(ruleId: string, draft: RuleDraft): AdminRule {
  return {
    ruleId,
    category: draft.category,
    severity: draft.severity,
    active: draft.active,
    patternsByLanguage: { he: [...draft.keywords.he], en: [...draft.keywords.en] },
    readerExplanationsByLanguage: { ...draft.readerReasons },
    explanationsByLanguage: { he: draft.reasons.he, en: draft.reasons.en },
    alternativesByLanguage: { he: [...draft.rewrites.he], en: [...draft.rewrites.en] },
  };
}

/**
 * The PATCH body for saving: ONLY the fields that differ from the saved rule. A map (keywords,
 * reasons, rewrites) that changed in either language is sent whole, because the API replaces a
 * map in full. An empty object means there is nothing to save.
 */
export function draftToUpdate(saved: AdminRule, draft: RuleDraft): AdminRuleUpdate {
  const next = draftToRule(saved.ruleId, draft);
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const update: AdminRuleUpdate = {};
  if (next.category !== saved.category) update.category = next.category;
  if (next.severity !== saved.severity) update.severity = next.severity;
  if (next.active !== saved.active) update.active = next.active;
  if (!same(next.patternsByLanguage, saved.patternsByLanguage)) update.patternsByLanguage = next.patternsByLanguage;
  if (!same(next.explanationsByLanguage, saved.explanationsByLanguage)) update.explanationsByLanguage = next.explanationsByLanguage;
  if (!same(next.readerExplanationsByLanguage, saved.readerExplanationsByLanguage ?? saved.explanationsByLanguage)) {
    update.readerExplanationsByLanguage = next.readerExplanationsByLanguage;
  }
  if (!same(next.alternativesByLanguage, saved.alternativesByLanguage)) update.alternativesByLanguage = next.alternativesByLanguage;
  return update;
}

export function isDirty(original: RuleDraft, draft: RuleDraft): boolean {
  return JSON.stringify(original) !== JSON.stringify(draft);
}

/** One thing that stops the rule from being valid. The UI turns it into a sentence in either language. */
export type DraftIssue =
  | { kind: "keywordsMin"; language: Language }
  | { kind: "keywordsMax"; language: Language }
  | { kind: "keywordEmpty"; language: Language; index: number }
  | { kind: "keywordTooLong"; language: Language; index: number }
  | { kind: "readerEmpty"; language: Language }
  | { kind: "readerTooLong"; language: Language }
  | { kind: "reasonEmpty"; language: Language }
  | { kind: "reasonTooLong"; language: Language }
  | { kind: "rewritesMax"; language: Language }
  | { kind: "rewriteEmpty"; language: Language; index: number }
  | { kind: "rewriteTooLong"; language: Language; index: number }
  | { kind: "selfHarmRewrites" }
  | { kind: "other" };

const textLength = (value: string) => Array.from(value).length;

/**
 * Checks the draft with the official AdminRuleSchema, so the editor can never disagree with the
 * API contract, and turns each schema problem into an issue the UI can place next to its field.
 * The self-harm rule is also checked directly: the editor keeps the user's rewrites when the
 * category changes to self_harm and reports the conflict instead of deleting them.
 */
export function validateDraft(ruleId: string, draft: RuleDraft): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const add = (issue: DraftIssue) => {
    if (!issues.some((existing) => JSON.stringify(existing) === JSON.stringify(issue))) issues.push(issue);
  };

  const parsed = AdminRuleSchema.safeParse(draftToRule(ruleId, draft));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const [section, language, index] = issue.path as [string?, Language?, number?];
      const tooBig = issue.code === "too_big";
      if (section === "patternsByLanguage" && language) {
        if (index === undefined) add({ kind: tooBig ? "keywordsMax" : "keywordsMin", language });
        else add({ kind: draft.keywords[language][index]?.trim() === "" ? "keywordEmpty" : "keywordTooLong", language, index });
      } else if (section === "readerExplanationsByLanguage" && language) {
        add({ kind: draft.readerReasons[language].trim() === "" ? "readerEmpty" : "readerTooLong", language });
      } else if (section === "explanationsByLanguage" && language) {
        add({ kind: draft.reasons[language].trim() === "" ? "reasonEmpty" : "reasonTooLong", language });
      } else if (section === "alternativesByLanguage" && language) {
        if (index === undefined) add({ kind: "rewritesMax", language });
        else add({ kind: draft.rewrites[language][index]?.trim() === "" ? "rewriteEmpty" : "rewriteTooLong", language, index });
      } else if (section === "alternativesByLanguage") {
        add({ kind: "selfHarmRewrites" });
      } else {
        add({ kind: "other" });
      }
    }
  }
  if (draft.category === "self_harm" && LANGUAGES.some((language) => draft.rewrites[language].length > 0)) {
    add({ kind: "selfHarmRewrites" });
  }
  return issues;
}

/** Outcome of the "Add" control of a keyword list. Nothing is ever added silently or cut. */
export type KeywordAdd = { ok: true; keywords: string[] } | { ok: false; reason: "empty" | "tooLong" | "duplicate" | "full" };

export function addKeyword(current: readonly string[], input: string): KeywordAdd {
  const value = input.trim();
  if (value === "") return { ok: false, reason: "empty" };
  if (textLength(value) > LIMITS.keywordLength) return { ok: false, reason: "tooLong" };
  if (current.includes(value)) return { ok: false, reason: "duplicate" };
  if (current.length >= LIMITS.keywordsMax) return { ok: false, reason: "full" };
  return { ok: true, keywords: [...current, value] };
}

export { textLength };
