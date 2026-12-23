/**
 * AI mode (T22): turns the server AI's verdict (POST /analyze) into the same MatchResult the rules give, so the badge,
 * the popover, the draft warning, events and reports all work as before.
 *
 * - The AI names rules: the result is built from them (their explanations and safer texts).
 * - The server names rules this copy does not know: the result is built from its own words.
 * - Nothing harmful: an empty result, and the item gets no badge.
 */
import type { AnalyzeResponse, Category, MatchResult, Source } from "@besafe/shared";
import { compileRules, detectLanguage, normalize, resultForRuleIds } from "../../../packages/rule-engine/src/rule-engine";

export interface AiResult {
  result: MatchResult;
  /** The server's answer, for the "Warnly AI" block of the popover. */
  analysis: AnalyzeResponse;
  /** Grooming signals or unwanted sexual content: the warning strongly recommends reporting (Eden, 23 Dec 2026). */
  stronglyRecommendReport: boolean;
}

/** The AI findings that name the sender: the watchlist incident and the username in the report (Eden, 23 Dec 2026). */
export const WATCHLIST_CATEGORIES: readonly Category[] = ["grooming_signals", "sexual_content"];
/** The same bar the server uses before it saves a watchlist incident. */
export const WATCHLIST_MIN_CONFIDENCE = 0.75;

/** True when the AI found grooming signals or unwanted sexual content, sure enough, in a text someone else wrote. */
export function namesSender(verdict: AnalyzeResponse, source: Source): boolean {
  return source !== "dm_draft" && verdict.detection !== null &&
    WATCHLIST_CATEGORIES.includes(verdict.detection.category) && verdict.confidence >= WATCHLIST_MIN_CONFIDENCE;
}

export function resultOfVerdict(
  verdict: AnalyzeResponse,
  text: string,
  compiled: ReturnType<typeof compileRules>,
  source: Source,
): AiResult {
  const stronglyRecommendReport = namesSender(verdict, source);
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
  if (source === "dm_draft" && !result.hasSelfHarm) {
    // Drafts have a single reason line instead of a separate AI panel.
    const reason = [detection.explanation, verdict.guidance?.whatToDo].filter(Boolean).join(" ");
    if (reason && result.category === detection.category) {
      result = {
        ...result,
        displayCategories: result.displayCategories.map((group, index) =>
          index === 0 ? { ...group, explanations: [reason, ...group.explanations.slice(1)] } : group),
      };
    }
    if (verdict.suggestedResponse) {
      result = { ...result, alternatives: [verdict.suggestedResponse, ...result.alternatives] };
    }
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
