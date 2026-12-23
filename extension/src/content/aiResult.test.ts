import { describe, expect, it } from "vitest";
import type { Rule } from "@besafe/shared";
import { compileRules } from "../../../packages/rule-engine/src/rule-engine";
import type { AiVerdict } from "../ai/verdict";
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
  origin: "server",
  confidence: 0.9,
  detection: { category: "harassment", severity: "medium", matchedRuleIds: ["insult"], explanation: "It isolates someone." },
  guidance: { whatToDo: "Tell an adult you trust.", resourceIds: ["eran"] },
  suggestedResponse: null,
  severeSexualOffense: false,
  ...change,
});

describe("resultOfVerdict", () => {
  it("rules the AI named: their result, with the AI's words in the insight", () => {
    // The text does not contain the rule's word: the AI saw what the rules missed.
    const { result, insight } = resultOfVerdict(verdict(), "nobody wants you here", compiled, "comment");
    expect(result).toMatchObject({ matched: true, category: "harassment", matchedRuleIds: ["insult"], explanations: ["An insult"] });
    expect(insight).toEqual({ text: "It isolates someone. Tell an adult you trust.", stronglyRecommendReport: false });
  });

  it("nothing harmful: no match", () => {
    const { result } = resultOfVerdict(verdict({ detection: null, guidance: null }), "hello", compiled, "comment");
    expect(result.matched).toBe(false);
  });

  it("rules this copy does not know: the server's own words, and nothing to report with", () => {
    const { result, insight } = resultOfVerdict(
      verdict({ detection: { category: "threats", severity: "high", matchedRuleIds: ["new_rule"], explanation: "A threat." } }),
      "text",
      compiled,
      "comment",
    );
    expect(result).toMatchObject({ matched: true, category: "threats", severity: "high", explanations: ["A threat."], matchedRuleIds: [] });
    // The explanation is the popover's main text already.
    expect(insight.text).toBe("Tell an adult you trust.");
  });

  it("the browser decided: the rule explains, and there is no AI text", () => {
    const { insight } = resultOfVerdict(
      verdict({ origin: "browser", detection: { category: "harassment", severity: "medium", matchedRuleIds: ["insult"], explanation: null }, guidance: null }),
      "idiot",
      compiled,
      "comment",
    );
    expect(insight.text).toBeNull();
  });

  it("a draft: the AI's safer reply comes first", () => {
    const { result } = resultOfVerdict(verdict({ suggestedResponse: "Let's talk." }), "idiot", compiled, "dm_draft");
    expect(result.alternatives).toEqual(["Let's talk.", "I disagree."]);
  });

  it("a severe sexual offense recommends reporting, but never for a draft", () => {
    const severe = verdict({ severeSexualOffense: true });
    expect(resultOfVerdict(severe, "x", compiled, "dm_incoming").insight.stronglyRecommendReport).toBe(true);
    expect(resultOfVerdict(severe, "x", compiled, "dm_draft").insight.stronglyRecommendReport).toBe(false);
  });
});
