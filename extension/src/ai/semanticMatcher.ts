/**
 * The model in the browser (T22): compares the meaning of a text with the phrases of the rules.
 *
 * The model (multilingual-e5-small) turns a text into a vector. Every phrase of every rule is
 * turned into a vector once. The closest phrase gives the rule, and how close it is gives the
 * confidence. This file only does the math, so it is tested without the model.
 *
 * The limits come from scripts/calibrate-local-model.mjs on docs/qa/dataset.csv (288 rows,
 * 23 Dec 2026), limits chosen with Eden: from 0.92 up, 124 of 186 harmful rows and only 3 of 102
 * safe ones. Up to 0.85, 18 safe rows and no harmful one. Between them (143 rows) the model is not
 * sure, so the server decides.
 */
import type { Category, Severity } from "@besafe/shared";

export const HARMFUL_FROM = 0.92;
export const SAFE_UP_TO = 0.85;
/** How far past a limit the confidence reaches 1. */
const FULL_CONFIDENCE_AFTER = 0.06;
/** Not sure: always at or below LOCAL_CONFIDENCE_THRESHOLD, so the server is asked. */
export const UNSURE_CONFIDENCE = 0.5;

export interface Anchor {
  ruleId: string;
  category: Category;
  severity: Severity;
  vector: ArrayLike<number>;
}

export interface LocalVerdict {
  harmful: boolean;
  confidence: number;
  /** The closest rules, closest first. Empty when harmful is false. */
  ruleIds: string[];
  /** The closest rule, also when the text is safe or the model is not sure. */
  closest: { ruleId: string; category: Category; severity: Severity; similarity: number } | null;
}

/** Both vectors are normalized, so the dot product is the cosine similarity. */
export function similarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i]! * b[i]!;
  return sum;
}

export function judge(text: ArrayLike<number>, anchors: readonly Anchor[]): LocalVerdict {
  // The best phrase of each rule.
  const byRule = new Map<string, { anchor: Anchor; score: number }>();
  for (const anchor of anchors) {
    const score = similarity(text, anchor.vector);
    const best = byRule.get(anchor.ruleId);
    if (!best || score > best.score) byRule.set(anchor.ruleId, { anchor, score });
  }
  const ranked = [...byRule.values()].sort((a, b) => b.score - a.score);
  const top = ranked[0];
  if (!top) return { harmful: false, confidence: 0, ruleIds: [], closest: null };

  const closest = {
    ruleId: top.anchor.ruleId,
    category: top.anchor.category,
    severity: top.anchor.severity,
    similarity: top.score,
  };
  if (top.score >= HARMFUL_FROM) {
    return {
      harmful: true,
      confidence: sure(top.score - HARMFUL_FROM),
      ruleIds: ranked.filter(({ score }) => score >= HARMFUL_FROM).map(({ anchor }) => anchor.ruleId),
      closest,
    };
  }
  if (top.score <= SAFE_UP_TO) {
    return { harmful: false, confidence: sure(SAFE_UP_TO - top.score), ruleIds: [], closest };
  }
  return { harmful: false, confidence: UNSURE_CONFIDENCE, ruleIds: [], closest };
}

/** Just past a limit: 0.71, just above the threshold. FULL_CONFIDENCE_AFTER past it: 1. */
function sure(distance: number): number {
  return Math.round((0.71 + 0.29 * Math.min(1, distance / FULL_CONFIDENCE_AFTER)) * 100) / 100;
}
