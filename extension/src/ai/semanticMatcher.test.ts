import { describe, expect, it } from "vitest";
import { HARMFUL_FROM, judge, SAFE_UP_TO, similarity, UNSURE_CONFIDENCE, type Anchor } from "./semanticMatcher";
import { LOCAL_CONFIDENCE_THRESHOLD } from "./verdict";

/** A normalized 2D vector at this cosine from (1, 0). */
const at = (cosine: number) => [cosine, Math.sqrt(1 - cosine * cosine)];
const anchor = (ruleId: string, vector: number[], category: Anchor["category"] = "harassment"): Anchor =>
  ({ ruleId, category, severity: "medium", vector });
const TEXT = [1, 0];

describe("judge", () => {
  it("close to a rule's phrase: harmful and sure, with that rule", () => {
    const verdict = judge(TEXT, [anchor("insult", at(0.97)), anchor("threat", at(0.5), "threats")]);
    expect(verdict).toMatchObject({ harmful: true, ruleIds: ["insult"], closest: { ruleId: "insult" } });
    expect(verdict.confidence).toBeGreaterThan(LOCAL_CONFIDENCE_THRESHOLD);
  });

  it("every rule above the limit, closest first, each rule once", () => {
    const verdict = judge(TEXT, [
      anchor("a", at(0.93)), anchor("b", at(0.99)), anchor("b", at(0.95)), anchor("c", at(0.6)),
    ]);
    expect(verdict.ruleIds).toEqual(["b", "a"]);
  });

  it("far from every phrase: safe and sure", () => {
    const verdict = judge(TEXT, [anchor("insult", at(0.7))]);
    expect(verdict).toMatchObject({ harmful: false, ruleIds: [] });
    expect(verdict.confidence).toBeGreaterThan(LOCAL_CONFIDENCE_THRESHOLD);
  });

  it("in between: not sure, so the server decides", () => {
    const verdict = judge(TEXT, [anchor("insult", at((HARMFUL_FROM + SAFE_UP_TO) / 2))]);
    expect(verdict).toMatchObject({ harmful: false, confidence: UNSURE_CONFIDENCE, closest: { ruleId: "insult" } });
    expect(verdict.confidence).toBeLessThanOrEqual(LOCAL_CONFIDENCE_THRESHOLD);
  });

  it("just past a limit is just above 0.7, and far past it is 1", () => {
    expect(judge(TEXT, [anchor("x", at(HARMFUL_FROM))]).confidence).toBe(0.71);
    expect(judge(TEXT, [anchor("x", at(1))]).confidence).toBe(1);
    expect(judge(TEXT, [anchor("x", at(SAFE_UP_TO))]).confidence).toBe(0.71);
  });

  it("no rules: nothing to compare with", () => {
    expect(judge(TEXT, [])).toEqual({ harmful: false, confidence: 0, ruleIds: [], closest: null });
  });

  it("similarity of normalized vectors is their cosine", () => {
    expect(similarity([1, 0], at(0.5))).toBeCloseTo(0.5);
  });
});
