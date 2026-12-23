import { readFileSync } from "node:fs";
import type { Rule } from "@besafe/shared";
import { compileRules, matchText } from "../../../packages/rule-engine/src/rule-engine";
import { forReader } from "./readerExplanations";

const rules: Rule[] = JSON.parse(readFileSync("../docs/rules/seed-rules.json", "utf8"));

it("prefers dashboard edits over the fallback for older servers", () => {
  const insult = rules.find(rule => rule.ruleId === "harassment_insults")!;
  const edited = { ...insult, readerExplanationsByLanguage: { he: "חדש", en: "Updated" } };
  const compiled = compileRules([forReader(edited)]);
  expect(matchText("idiot", compiled, "comment").explanations).toEqual(["Updated"]);
  expect(matchText("idiot", compiled, "dm_draft").explanations).toEqual([insult.explanationsByLanguage.en]);
  const legacy = { ...insult, readerExplanationsByLanguage: undefined };
  expect(forReader(legacy).readerExplanationsByLanguage).toEqual(insult.readerExplanationsByLanguage);
});

it.each([
  ["את מטומטמת", "יש כאן ביטוי שעלול להעליב", "לנסח את זה אחרת"],
  ["you are an idiot", "This wording can hurt", "try saying it differently"],
])("keeps writer advice in the draft only for %s", (text, reader, writer) => {
  const published = compileRules(rules.map(forReader));
  const draft = matchText(text, compileRules(rules), "dm_draft");
  expect(draft.explanations[0]).toContain(writer);
  for (const source of ["comment", "dm_incoming", "post"] as const) {
    const result = matchText(text, published, source);
    expect(result.matchedRuleIds).toEqual(draft.matchedRuleIds);
    expect(result.displayCategories[0].explanations[0]).toContain(reader);
  }
});
