import type { AnalyzeResponse, Category, ReportConfirmation, RulesResponse, Severity } from "@besafe/shared";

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
const RESOURCES = ["eran", "sahar", "maor", "police"];
const HELPLINES = ["eran", "sahar"];
// Same limits as the server: no phone numbers or links in what the model writes.
const CONTACT = /(?:\p{Nd}[\s().+-]*){3}|https?:|www\./iu;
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

export function isAnalyzeResponse(value: unknown): value is AnalyzeResponse {
  if (!isObject(value) || !hasOnly(value, ["detection", "guidance", "suggestedResponse", "severeSexualOffense", "confidence"])) return false;
  const { detection, guidance, suggestedResponse, severeSexualOffense, confidence } = value;
  if (typeof severeSexualOffense !== "boolean" || typeof confidence !== "number" || !(confidence >= 0 && confidence <= 1)) return false;
  if (suggestedResponse !== null && !isMessage(suggestedResponse)) return false;
  if (detection !== null && !isDetection(detection)) return false;
  if (guidance !== null && !isGuidance(guidance)) return false;
  // The parts must agree with each other.
  if (detection === null) return guidance === null && suggestedResponse === null && !severeSexualOffense;
  if (guidance === null) return false;
  if (detection.category === "self_harm") {
    return suggestedResponse === null && !severeSexualOffense && guidance.resourceIds.some((id) => HELPLINES.includes(id));
  }
  return !severeSexualOffense || (detection.severity === "high" && ["sexual_content", "grooming_signals"].includes(detection.category));
}

type Detection = { category: Category; severity: Severity; explanation: string; matchedRuleIds: string[] };
type Guidance = { whatToDo: string; resourceIds: string[] };

function isDetection(value: unknown): value is Detection {
  return (
    isObject(value) &&
    hasOnly(value, ["category", "severity", "explanation", "matchedRuleIds"]) &&
    isKeyOf(CATEGORIES, value.category) &&
    isKeyOf(SEVERITIES, value.severity) &&
    isMessage(value.explanation) &&
    Array.isArray(value.matchedRuleIds) &&
    value.matchedRuleIds.length >= 1 &&
    value.matchedRuleIds.length <= MAX_RULES &&
    value.matchedRuleIds.every((id) => typeof id === "string" && ID.test(id)) &&
    new Set(value.matchedRuleIds).size === value.matchedRuleIds.length
  );
}

function isGuidance(value: unknown): value is Guidance {
  return (
    isObject(value) &&
    hasOnly(value, ["whatToDo", "resourceIds"]) &&
    isMessage(value.whatToDo) &&
    Array.isArray(value.resourceIds) &&
    value.resourceIds.length <= 4 &&
    value.resourceIds.every((id) => typeof id === "string" && RESOURCES.includes(id)) &&
    new Set(value.resourceIds).size === value.resourceIds.length
  );
}

function isMessage(value: unknown): value is string {
  return isText(value) && Array.from(value).length <= 500 && !CONTACT.test(value);
}

function hasOnly(value: object, keys: string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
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
