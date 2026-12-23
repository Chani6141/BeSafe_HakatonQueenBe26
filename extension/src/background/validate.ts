import type { Category, ReportConfirmation, RulesResponse, Severity } from "@besafe/shared";

// Small checks of what the server sends. The shared Zod schemas are not used here on purpose:
// they would add the whole Zod library to the extension (see src/ui/contract/types.test.ts).

const SEVERITIES: Record<Severity, true> = { low: true, medium: true, high: true };
const CATEGORIES: Record<Category, true> = {
  harassment: true,
  hate_speech: true,
  threats: true,
  personal_info: true,
  grooming_signals: true,
  sexual_content: true,
  self_harm: true,
  scam: true,
};
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_RULES = 50;

export function isRulesResponse(value: unknown): value is RulesResponse {
  if (!isObject(value) || !Number.isInteger(value.rulesVersion)) return false;
  const { items } = value;
  if (!Array.isArray(items) || items.length > MAX_RULES || !items.every(isRule)) return false;
  return new Set(items.map((rule) => rule.ruleId)).size === items.length;
}

export function isReportConfirmation(value: unknown, eventId: string): value is ReportConfirmation {
  return isObject(value) && value.reported === true && value.eventId === eventId;
}

function isRule(value: unknown): boolean {
  return (
    isObject(value) &&
    typeof value.ruleId === "string" &&
    ID.test(value.ruleId) &&
    isKeyOf(CATEGORIES, value.category) &&
    isKeyOf(SEVERITIES, value.severity) &&
    inBothLanguages(value.patternsByLanguage, (patterns) => isTextList(patterns) && patterns.length > 0) &&
    inBothLanguages(value.explanationsByLanguage, isText) &&
    (value.readerExplanationsByLanguage === undefined || inBothLanguages(value.readerExplanationsByLanguage, isText)) &&
    inBothLanguages(value.alternativesByLanguage, isTextList)
  );
}

function inBothLanguages(value: unknown, check: (part: unknown) => boolean): boolean {
  return isObject(value) && check(value.he) && check(value.en);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isKeyOf(allowed: object, value: unknown): boolean {
  return typeof value === "string" && Object.hasOwn(allowed, value);
}

function isText(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function isTextList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isText);
}
