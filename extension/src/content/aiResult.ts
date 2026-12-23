/**
 * AI mode (T22): turns the server AI's verdict (POST /analyze) into the same MatchResult the rules give, so the badge,
 * the popover, the draft warning, events and reports all work as before.
 *
 * - The AI names rules: the result is built from them (their explanations and safer texts).
 * - The server names rules this copy does not know: the result is built from its own words.
 * - Nothing harmful: an empty result, and the item gets no badge.
 */
import type { AnalyzeResponse, MatchResult, Source } from "@besafe/shared";
import { compileRules, detectLanguage, normalize, resultForRuleIds } from "../../../packages/rule-engine/src/rule-engine";

export interface AiResult {
  result: MatchResult;
  /** The server's answer, for the "Warnly AI" block of the popover. */
  analysis: AnalyzeResponse;
  /** A severe sexual offense: the warning strongly recommends reporting (Eden, 23 Dec 2026). */
  stronglyRecommendReport: boolean;
}

export function resultOfVerdict(
  verdict: AnalyzeResponse,
  text: string,
  compiled: ReturnType<typeof compileRules>,
  source: Source,
): AiResult {
  const stronglyRecommendReport = verdict.severeSexualOffense && source !== "dm_draft";
  const answer = (result: MatchResult): AiResult => ({ result, analysis: verdict, stronglyRecommendReport });
  const language = detectLanguage(normalize(text));
  const detection = verdict.detection;
  if (!detection) return answer(emptyResult(language));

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
  return answer(result);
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
