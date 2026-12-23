import type { AdminRule, Category, Language, Severity } from "@besafe/shared";
import { buildPattern, compileRules, matchText, normalize } from "@besafe/rule-engine";
import { draftToRule, type RuleDraft } from "../editor/ruleDraft";

/** One keyword of a matched rule that is found in the sample. */
export type KeywordHit = { language: Language; keyword: string };

/** A rule that matched the sample, with the keywords that caused it. */
export type RuleHit = { ruleId: string; category: Category; severity: Severity; keywords: KeywordHit[] };

export type TestOutcome = {
  /** The rule being edited. */
  editedRuleId: string;
  /** How many rules took part: the active rules, with the edited one taken from the draft. */
  testedRuleCount: number;
  /** False when the draft is switched off, so the edited rule did not take part. */
  editedRuleTested: boolean;
  /** The result of matchText: true when at least one tested rule matched. */
  matched: boolean;
  /** The language matchText detected in the sample. */
  language: Language;
  /** Whether the rule being edited is one of the matched rules. */
  editedRuleMatched: boolean;
  /** Matched rules, in the order matchText returned them (severity first, then rule order). */
  hits: RuleHit[];
};

/**
 * The rules a test runs against: all rules in their original order, the edited one replaced by
 * its current draft, and only the active ones kept (so a rule switched off in the draft, like
 * any other inactive rule, does not take part).
 */
export function rulesForTest(rules: readonly AdminRule[], editedRuleId: string, draft: RuleDraft): AdminRule[] {
  return rules.map((rule) => (rule.ruleId === editedRuleId ? draftToRule(editedRuleId, draft) : rule)).filter((rule) => rule.active);
}

/**
 * Which keywords of a rule appear in the (already normalized) sample. This is only used to NAME
 * the keywords of rules that matchText already reported: the match itself is never decided here.
 * Both language lists are checked, because matchText tests both lists whatever the sample's language.
 * Keywords that normalize to nothing are skipped, exactly as compileRules skips them.
 */
function keywordsFound(rule: AdminRule, cleanText: string): KeywordHit[] {
  const hits: KeywordHit[] = [];
  for (const language of ["he", "en"] as const) {
    for (const keyword of rule.patternsByLanguage[language]) {
      if (typeof keyword !== "string" || normalize(keyword).trim() === "") continue;
      if (buildPattern(keyword, language).test(cleanText)) hits.push({ language, keyword });
    }
  }
  return hits;
}

/** Runs the sample through the T06 matcher exactly as the extension would, with the draft in place of the saved rule. */
export function testSample(text: string, rules: readonly AdminRule[], editedRuleId: string, draft: RuleDraft): TestOutcome {
  const tested = rulesForTest(rules, editedRuleId, draft);
  // "comment" is a neutral source: the source only changes the rewrites, never what matches.
  const result = matchText(text, compileRules(tested), "comment");
  const clean = normalize(text);
  const hits = result.matchedRuleIds.map((ruleId): RuleHit => {
    const rule = tested.find((candidate) => candidate.ruleId === ruleId)!;
    return { ruleId, category: rule.category, severity: rule.severity, keywords: keywordsFound(rule, clean) };
  });
  return {
    editedRuleId,
    testedRuleCount: tested.length,
    editedRuleTested: tested.some((rule) => rule.ruleId === editedRuleId),
    matched: result.matched,
    language: result.language,
    editedRuleMatched: result.matchedRuleIds.includes(editedRuleId),
    hits,
  };
}
