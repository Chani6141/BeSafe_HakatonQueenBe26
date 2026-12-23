/**
 * AI mode (T22): who decides about one text.
 *
 *   mask personal details -> the model in the browser
 *     sure (confidence above 0.7)           -> its verdict
 *     not sure, failed, or maybe a severe sexual offense -> POST /analyze, a stronger model
 *       the server did not answer           -> null: the page uses the rules (regex)
 *
 * Only the server may say "severe sexual offense", so a text that looks like a high sexual
 * rule always goes to it, even when the browser is sure. Drafts never get that mark.
 * The text is not kept anywhere: not in storage, not in a log.
 */
import type { AnalyzeRequest, AnalyzeResponse, Rule } from "@besafe/shared";
import { MASK, redactPersonalInfo } from "../../../packages/shared/src/redaction";
import type { LocalModel } from "../ai/localModel";
import type { LocalVerdict } from "../ai/semanticMatcher";
import { LOCAL_CONFIDENCE_THRESHOLD, type AiVerdict } from "../ai/verdict";

const SEXUAL = new Set(["sexual_content", "grooming_signals"]);

/**
 * The first text waits for the model to download (about a minute, once). Meanwhile the server
 * decides, and the model keeps loading for the next texts. After that it answers in ~30 ms.
 */
export const LOCAL_TIMEOUT_MS = 10_000;

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The model is still loading")), ms);
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

export interface AnalysisDeps {
  model: LocalModel;
  /** The server's model. Throws when there is no answer. */
  server: (request: AnalyzeRequest) => Promise<AnalyzeResponse>;
}

export interface Rules {
  version: number;
  items: readonly Rule[];
}

export async function analyzeText(
  request: AnalyzeRequest,
  rules: Rules,
  { model, server }: AnalysisDeps,
): Promise<AiVerdict | null> {
  const text = redactPersonalInfo(request.text).trim();
  // Nothing is left after masking (only an email, for example): there is nothing to judge.
  if (!text.split(MASK).join("").trim()) return null;

  const local = await withTimeout(model.judge(text, rules.items, rules.version), LOCAL_TIMEOUT_MS).catch(() => null);
  if (local && local.confidence > LOCAL_CONFIDENCE_THRESHOLD && !mayBeSevereSexual(local, request)) {
    return fromBrowser(local, rules.items);
  }
  try {
    return fromServer(await server({ ...request, text }));
  } catch {
    return null;
  }
}

function mayBeSevereSexual(local: LocalVerdict, { source }: AnalyzeRequest): boolean {
  const closest = local.closest;
  return source !== "dm_draft" && local.harmful && !!closest &&
    closest.severity === "high" && SEXUAL.has(closest.category);
}

function fromBrowser(local: LocalVerdict, rules: readonly Rule[]): AiVerdict {
  const top = rules.find((rule) => rule.ruleId === local.ruleIds[0]);
  return {
    origin: "browser",
    confidence: local.confidence,
    detection: local.harmful && top
      ? { category: top.category, severity: top.severity, matchedRuleIds: local.ruleIds, explanation: null }
      : null,
    guidance: null,
    suggestedResponse: null,
    severeSexualOffense: false,
  };
}

function fromServer(answer: AnalyzeResponse): AiVerdict {
  return {
    origin: "server",
    confidence: answer.confidence,
    detection: answer.detection && {
      category: answer.detection.category,
      severity: answer.detection.severity,
      matchedRuleIds: [...answer.detection.matchedRuleIds],
      explanation: answer.detection.explanation,
    },
    guidance: answer.guidance && { whatToDo: answer.guidance.whatToDo, resourceIds: [...answer.guidance.resourceIds] },
    suggestedResponse: answer.suggestedResponse,
    severeSexualOffense: answer.severeSexualOffense,
  };
}
