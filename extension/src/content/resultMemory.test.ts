import type { Rule } from "@besafe/shared";
import { compileRules } from "../../../packages/rule-engine/src/rule-engine";
import { createResultMemory, type ActiveRules, type TextToCheck } from "./resultMemory";

const rule = (ruleId: string, he: string, en: string): Rule => ({
  ruleId,
  category: "harassment",
  severity: "medium",
  patternsByLanguage: { he: [he], en: [en] },
  explanationsByLanguage: { he: "הסבר", en: "An explanation" },
  alternativesByLanguage: { he: [], en: [] },
});

const activeRules = (version: number, ...rules: Rule[]): ActiveRules => ({ version, compiled: compileRules(rules) });

const INSULT = rule("insult", "מטומטם", "idiot");
const THREAT = rule("threat", "תיזהר", "watch out");
const RULES = activeRules(1, INSULT, THREAT);

const comment = (text: string, key: string | null = "comment:111"): TextToCheck => ({
  element: document.createElement("span"),
  text,
  source: "comment",
  key,
});

it.each([
  ["he", "אתה מטומטם"],
  ["en", "you are an idiot"],
])("counts a match in %s, without its text", (language, text) => {
  const { result, eventId, newEvent } = createResultMemory().check(comment(text), RULES);
  expect(result.language).toBe(language);
  expect(eventId).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  expect(newEvent).toEqual({ eventId, source: "comment", language, matchedRuleIds: ["insult"] });
});

it("has nothing to count for a safe text", () => {
  const checked = createResultMemory().check(comment("what a nice photo"), RULES);
  expect(checked).toMatchObject({ result: { matched: false }, eventId: null, newEvent: null });
});

it("does not check or count again when Instagram builds the same comment again", () => {
  const memory = createResultMemory();
  const first = memory.check(comment("you idiot"), RULES);
  const again = memory.check(comment("you idiot"), RULES);
  expect(again.result).toBe(first.result);
  expect(again).toMatchObject({ eventId: first.eventId, newEvent: null });
});

it("counts the same words separately in two comments", () => {
  const memory = createResultMemory();
  const first = memory.check(comment("you idiot", "comment:1"), RULES);
  const second = memory.check(comment("you idiot", "comment:2"), RULES);
  expect(second.newEvent).not.toBeNull();
  expect(second.eventId).not.toBe(first.eventId);
});

it("finds a match in the part of a caption that was hidden", () => {
  const memory = createResultMemory();
  expect(memory.check(comment("The start"), RULES).newEvent).toBeNull();
  expect(memory.check(comment("The start, you idiot"), RULES).newEvent).not.toBeNull();
});

it("counts a post once when its short and long texts take turns", () => {
  const memory = createResultMemory();
  const long = memory.check(comment("The start, you idiot"), RULES);
  expect(memory.check(comment("The start"), RULES).eventId).toBeNull();
  expect(memory.check(comment("The start, you idiot"), RULES)).toMatchObject({ eventId: long.eventId, newEvent: null });
});

it("gives a new id when other rules match, and returns to the old one", () => {
  const memory = createResultMemory();
  const one = memory.check(comment("idiot"), RULES);
  const two = memory.check(comment("idiot, watch out"), RULES);
  expect(two.newEvent?.matchedRuleIds).toEqual(["insult", "threat"]);
  expect(two.eventId).not.toBe(one.eventId);
  expect(memory.check(comment("idiot"), RULES)).toMatchObject({ eventId: one.eventId, newEvent: null });
});

it("checks again when the rules change, and counts only what is new", () => {
  const memory = createResultMemory();
  const before = memory.check(comment("you idiot"), RULES);
  expect(memory.check(comment("you idiot"), activeRules(2, INSULT))).toMatchObject({
    eventId: before.eventId,
    newEvent: null,
  });
  expect(memory.check(comment("you idiot"), activeRules(3, THREAT)).result.matched).toBe(false);
});

it("remembers a text without a key by its element", () => {
  const memory = createResultMemory();
  const message = comment("you idiot", null);
  const first = memory.check(message, RULES);
  expect(memory.check(message, RULES)).toMatchObject({ eventId: first.eventId, newEvent: null });
  expect(memory.check(comment("you idiot", null), RULES).newEvent).not.toBeNull();
});
