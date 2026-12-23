import { describe, expect, it } from "vitest";
// Runtime import by relative path, only here: the extension itself must not bundle Zod.
import { AnalyzeResponseSchema } from "../../../packages/shared/src/moderation";
import { isAnalyzeResponse } from "./validate";

const detection = { category: "harassment", severity: "medium", explanation: "This looks like bullying.", matchedRuleIds: ["rule_1"] };
const guidance = { whatToDo: "Block and tell an adult.", resourceIds: ["maor"] };
const valid = { detection, guidance, suggestedResponse: "Please stop.", severeSexualOffense: false, confidence: 0.8 };
const safe = { detection: null, guidance: null, suggestedResponse: null, severeSexualOffense: false, confidence: 0.1 };
const selfHarm = { ...valid, detection: { ...detection, category: "self_harm" }, guidance: { whatToDo: "Talk to someone.", resourceIds: ["eran"] }, suggestedResponse: null };
const withMessage = (text: string) => ({ ...valid, suggestedResponse: text });
const ids = (n: number) => Array.from({ length: n }, (_, i) => `r${i}`);
const emoji = (n: number) => "\u{1F600}".repeat(n);
const { suggestedResponse: _drop, ...noSuggested } = valid;

const table: [string, unknown][] = [
  ["valid", valid],
  ["safe", safe],
  ["self_harm eran", selfHarm],
  ["self_harm sahar", { ...selfHarm, guidance: { ...selfHarm.guidance, resourceIds: ["maor", "sahar"] } }],
  ["self_harm without helpline", { ...selfHarm, guidance: { ...selfHarm.guidance, resourceIds: ["maor", "police"] } }],
  ["self_harm with empty resources", { ...selfHarm, guidance: { ...selfHarm.guidance, resourceIds: [] } }],
  ["self_harm with suggestedResponse", { ...selfHarm, suggestedResponse: "Hang in there." }],
  ["self_harm with severeSexualOffense", { ...selfHarm, severeSexualOffense: true }],
  ["severe offense high sexual_content", { ...valid, severeSexualOffense: true, detection: { ...detection, category: "sexual_content", severity: "high" } }],
  ["severe offense high grooming", { ...valid, severeSexualOffense: true, detection: { ...detection, category: "grooming_signals", severity: "high" } }],
  ["severe offense medium", { ...valid, severeSexualOffense: true, detection: { ...detection, category: "sexual_content", severity: "medium" } }],
  ["severe offense wrong category", { ...valid, severeSexualOffense: true, detection: { ...detection, severity: "high" } }],
  ["null detection with guidance", { ...safe, guidance }],
  ["null detection with suggestedResponse", { ...safe, suggestedResponse: "Hi" }],
  ["null detection with severe flag", { ...safe, severeSexualOffense: true }],
  ["detection with null guidance", { ...valid, guidance: null }],
  ["detection with null suggestedResponse", { ...valid, suggestedResponse: null }],
  ["250 plain", withMessage("a".repeat(250))],
  ["500 plain", withMessage("a".repeat(500))],
  ["501 plain", withMessage("a".repeat(501))],
  ["250 emoji", withMessage(emoji(250))],
  ["251 emoji", withMessage(emoji(251))],
  ["500 emoji", withMessage(emoji(500))],
  ["501 emoji", withMessage(emoji(501))],
  ["explanation 500 emoji", { ...valid, detection: { ...detection, explanation: emoji(500) } }],
  ["explanation 501 emoji", { ...valid, detection: { ...detection, explanation: emoji(501) } }],
  ["whatToDo 501 emoji", { ...valid, guidance: { ...guidance, whatToDo: emoji(501) } }],
  ["blank message", withMessage("   ")],
  ["empty message", withMessage("")],
  ["digits run", withMessage("Call 050 123 4567")],
  ["two digits only", withMessage("Take 12 steps")],
  ["three digits with separators", withMessage("Ref 1-2-3")],
  ["https link", withMessage("See https://x.example")],
  ["http link upper", withMessage("See HTTP://x.example")],
  ["www link", withMessage("Visit www.example.com")],
  ["https word without colon", withMessage("The https protocol is safe")],
  ["Arabic-Indic digits", withMessage("Call ٥٠١٢")],
  ["missing confidence", { detection, guidance, suggestedResponse: "x", severeSexualOffense: false }],
  ["missing suggestedResponse", noSuggested],
  ["missing detection", { guidance: null, suggestedResponse: null, severeSexualOffense: false, confidence: 0 }],
  ["extra top key", { ...valid, extra: 1 }],
  ["extra detection key", { ...valid, detection: { ...detection, extra: 1 } }],
  ["extra guidance key", { ...valid, guidance: { ...guidance, extra: 1 } }],
  ["invalid category", { ...valid, detection: { ...detection, category: "toString" } }],
  ["invalid severity", { ...valid, detection: { ...detection, severity: "extreme" } }],
  ["invalid resource id", { ...valid, guidance: { ...guidance, resourceIds: ["fbi"] } }],
  ["confidence -0.1", { ...valid, confidence: -0.1 }],
  ["confidence 1.1", { ...valid, confidence: 1.1 }],
  ["confidence 0", { ...valid, confidence: 0 }],
  ["confidence 1", { ...valid, confidence: 1 }],
  ["confidence NaN-like string", { ...valid, confidence: "0.5" }],
  ["confidence null", { ...valid, confidence: null }],
  ["severe flag not boolean", { ...valid, severeSexualOffense: 0 }],
  ["resourceIds duplicates", { ...valid, guidance: { ...guidance, resourceIds: ["maor", "maor"] } }],
  ["resourceIds 4", { ...valid, guidance: { ...guidance, resourceIds: ["eran", "sahar", "maor", "police"] } }],
  ["resourceIds 5", { ...valid, guidance: { ...guidance, resourceIds: ["eran", "sahar", "maor", "police", "eran"] } }],
  ["matchedRuleIds empty", { ...valid, detection: { ...detection, matchedRuleIds: [] } }],
  ["matchedRuleIds 50", { ...valid, detection: { ...detection, matchedRuleIds: ids(50) } }],
  ["matchedRuleIds 51", { ...valid, detection: { ...detection, matchedRuleIds: ids(51) } }],
  ["matchedRuleIds duplicates", { ...valid, detection: { ...detection, matchedRuleIds: ["a", "a"] } }],
  ["matchedRuleIds bad characters", { ...valid, detection: { ...detection, matchedRuleIds: ["a b"] } }],
  ["matchedRuleIds 64 chars", { ...valid, detection: { ...detection, matchedRuleIds: ["a".repeat(64)] } }],
  ["matchedRuleIds 65 chars", { ...valid, detection: { ...detection, matchedRuleIds: ["a".repeat(65)] } }],
  ["matchedRuleIds not strings", { ...valid, detection: { ...detection, matchedRuleIds: [1] } }],
  ["not an object", "text"],
  ["null", null],
  ["array", []],
];

describe("isAnalyzeResponse agrees with AnalyzeResponseSchema", () => {
  it.each(table)("%s", (_name, payload) => {
    expect(isAnalyzeResponse(payload)).toBe(AnalyzeResponseSchema.safeParse(payload).success);
  });

  it("the table has both accepted and rejected payloads", () => {
    const results = table.map(([, payload]) => AnalyzeResponseSchema.safeParse(payload).success);
    expect(results).toContain(true);
    expect(results).toContain(false);
  });

  it("counts code points: 251 emoji are valid, 501 are not", () => {
    expect(isAnalyzeResponse(withMessage(emoji(251)))).toBe(true);
    expect(isAnalyzeResponse(withMessage(emoji(501)))).toBe(false);
  });
});
