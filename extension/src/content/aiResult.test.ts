import { describe, expect, it } from "vitest";
import { compileRules } from "../../../packages/rule-engine/src/rule-engine";
import type { AnalyzeResponse as AiVerdict, Rule } from "@besafe/shared";
import { resultOfVerdict } from "./aiResult";

const INSULT: Rule = {
  ruleId: "insult",
  category: "harassment",
  severity: "medium",
  patternsByLanguage: { he: ["מטומטם"], en: ["idiot"] },
  explanationsByLanguage: { he: "עלבון", en: "An insult" },
  alternativesByLanguage: { he: [], en: ["I disagree."] },
};
const compiled = compileRules([INSULT]);
const verdict = (change: Partial<AiVerdict> = {}): AiVerdict => ({
  confidence: 0.9,
  detection: { category: "harassment", severity: "medium", matchedRuleIds: ["insult"], explanation: "It isolates someone." },
  guidance: { whatToDo: "Tell an adult you trust.", resourceIds: ["eran"] },
  suggestedResponse: null,
  severeSexualOffense: false,
  ...change,
});

describe("resultOfVerdict", () => {
  it("rules the AI named: their result, and the server's answer for the AI block", () => {
    // The text does not contain the rule's word: the AI saw what the rules missed.
    const answer = verdict();
    const ai = resultOfVerdict(answer, "nobody wants you here", compiled, "comment");
    expect(ai.result).toMatchObject({ matched: true, category: "harassment", matchedRuleIds: ["insult"], explanations: ["An insult"] });
    expect(ai.analysis).toBe(answer);
    expect(ai.stronglyRecommendReport).toBe(false);
  });

  it("nothing harmful: no match", () => {
    const { result } = resultOfVerdict(verdict({ detection: null, guidance: null }), "hello", compiled, "comment");
    expect(result.matched).toBe(false);
  });

  it("rules this copy does not know: the server's own words, and nothing to report with", () => {
    const { result } = resultOfVerdict(
      verdict({ detection: { category: "threats", severity: "high", matchedRuleIds: ["new_rule"], explanation: "A threat." } }),
      "text",
      compiled,
      "comment",
    );
    expect(result).toMatchObject({ matched: true, category: "threats", severity: "high", explanations: ["A threat."], matchedRuleIds: [] });
  });

  it("a draft: the AI's safer reply comes first", () => {
    const { result } = resultOfVerdict(verdict({ suggestedResponse: "Let's talk." }), "idiot", compiled, "dm_draft");
    expect(result.alternatives).toEqual(["Let's talk.", "I disagree."]);
  });

  it("a severe sexual offense recommends reporting, but never for a draft", () => {
    const severe = verdict({ severeSexualOffense: true });
    expect(resultOfVerdict(severe, "x", compiled, "dm_incoming").stronglyRecommendReport).toBe(true);
    expect(resultOfVerdict(severe, "x", compiled, "dm_draft").stronglyRecommendReport).toBe(false);
  });
});
