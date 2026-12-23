/**
 * A stand-in for the model in the browser, for the e2e tests and `npm run build:ext:mock`
 * (VITE_LOCAL_MODEL=fake): the real one downloads about 120 MB the first time.
 *
 * It uses the rules: a match is harmful and sure, no match is safe and sure. A text with
 * "maybe" or "אולי" is "not sure", so the tests can follow the way to the server.
 */
import type { Rule } from "@besafe/shared";
import { compileRules, matchText } from "../../../packages/rule-engine/src/rule-engine";
import type { LocalModel } from "./localModel";
import { UNSURE_CONFIDENCE } from "./semanticMatcher";

const UNSURE = /\bmaybe\b|אולי/iu;

export function createFakeModel(): LocalModel {
  let compiled: { version: number; rules: ReturnType<typeof compileRules> } | null = null;
  return {
    async judge(text: string, rules: readonly Rule[], rulesVersion: number) {
      if (compiled?.version !== rulesVersion) compiled = { version: rulesVersion, rules: compileRules(rules) };
      const result = matchText(text, compiled.rules, "comment");
      const top = compiled.rules.find((rule) => rule.ruleId === result.matchedRuleIds[0]);
      const closest = top
        ? { ruleId: top.ruleId, category: top.category, severity: top.severity, similarity: 1 }
        : null;
      if (UNSURE.test(text)) return { harmful: false, confidence: UNSURE_CONFIDENCE, ruleIds: [], closest };
      return { harmful: result.matched, confidence: 0.95, ruleIds: result.matchedRuleIds, closest };
    },
  };
}
