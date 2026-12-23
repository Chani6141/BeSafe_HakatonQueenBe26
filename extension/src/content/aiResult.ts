/**
 * AI mode (T22): turns the AI's verdict into the same MatchResult the rules give, so the badge,
 * the popover, the draft warning, events and reports all work as before.
 *
 * - The AI names rules: the result is built from them (their explanations and safer texts).
 * - The server names rules this copy does not know: the result is built from its own words.
 * - Nothing harmful: an empty result, and the item gets no badge.
 */
import type { MatchResult, Source } from "@besafe/shared";
import { compileRules, detectLanguage, normalize, resultForRuleIds } from "../../../packages/rule-engine/src/rule-engine";
import type { AiVerdict } from "../ai/verdict";

/** What only the AI adds, for the "Warnly AI" part of the popover. */
export interface AiInsight {
  /** The server's explanation and advice. Null when the browser decided: the rule explains. */
  text: string | null;
  /** A severe sexual offense: the warning strongly recommends reporting (Eden, 23 Dec 2026). */
  stronglyRecommendReport: boolean;
}

export interface AiResult {
  result: MatchResult;
  insight: AiInsight;
}

export function resultOfVerdict(
  verdict: AiVerdict,
  text: string,
  compiled: ReturnType<typeof compileRules>,
  source: Source,
): AiResult {
  const insight: AiInsight = {
    text: [verdict.detection?.explanation, verdict.guidance?.whatToDo].filter(Boolean).join(" ") || null,
    stronglyRecommendReport: verdict.severeSexualOffense && source !== "dm_draft",
  };
  const language = detectLanguage(normalize(text));
  const detection = verdict.detection;
  if (!detection) return { result: emptyResult(language), insight };

  let result = resultForRuleIds(detection.matchedRuleIds, text, compiled, source);
  if (!result.matched) {
    const explanations = detection.explanation ? [detection.explanation] : [];
    result = {
      matched: true,
      language,
      hasSelfHarm: detection.category === "self_harm",
      displayCategories: [{ category: detection.category, severity: detection.severity, explanations }],
      severity: detection.severity,
      category: detection.category,
      // Not ours: no event and no report can name them.
      matchedRuleIds: [],
      explanations,
      alternatives: [],
    };
  }
  if (source === "dm_draft" && verdict.suggestedResponse && !result.hasSelfHarm) {
    result = { ...result, alternatives: [verdict.suggestedResponse, ...result.alternatives] };
  }
  // The explanation is already the main text of the popover: do not say it twice.
  if (insight.text && result.explanations[0] === detection.explanation) {
    insight.text = verdict.guidance?.whatToDo ?? null;
  }
  return { result, insight };
}

export function emptyResult(language: MatchResult["language"]): MatchResult {
  return {
    matched: false,
    language,
    hasSelfHarm: false,
    displayCategories: [],
    severity: null,
    category: null,
    matchedRuleIds: [],
    explanations: [],
    alternatives: [],
  };
}
