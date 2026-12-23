import type { AnalyzeResponse, Category, ReportConfirmation, ResourceId, RulesResponse, Severity } from "@besafe/shared";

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
const RESOURCES: Record<ResourceId, true> = { eran: true, sahar: true, maor: true, police: true };
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_RULES = 50;
const MAX_MESSAGE = 500;
/** Contacts come only from our catalog: an answer with a phone number or a link is refused (T20). */
const CONTACT_DETAILS = /(?:\p{Nd}[\s().+-]*){3}|https?:|www\./iu;

export function isRulesResponse(value: unknown): value is RulesResponse {
  if (!isObject(value) || !Number.isInteger(value.rulesVersion)) return false;
  const { items } = value;
  if (!Array.isArray(items) || items.length > MAX_RULES || !items.every(isRule)) return false;
  return new Set(items.map((rule) => rule.ruleId)).size === items.length;
}

export function isReportConfirmation(value: unknown, eventId: string): value is ReportConfirmation {
  return isObject(value) && value.reported === true && value.eventId === eventId;
}

/**
 * The answer of POST /analyze (T20, AnalyzeResponseSchema in packages/shared/src/moderation.ts),
 * with the same rules: no unknown fields, and a verdict that agrees with itself.
 */
export function isAnalyzeResponse(value: unknown): value is AnalyzeResponse {
  if (!hasOnly(value, ["detection", "guidance", "suggestedResponse", "severeSexualOffense", "confidence"])) return false;
  const { detection, guidance, suggestedResponse, severeSexualOffense, confidence } = value;
  if (typeof severeSexualOffense !== "boolean") return false;
  if (typeof confidence !== "number" || !(confidence >= 0 && confidence <= 1)) return false;
  if (suggestedResponse !== null && !isMessage(suggestedResponse)) return false;
  if (detection !== null && !isDetection(detection)) return false;
  if (guidance !== null && !isGuidance(guidance)) return false;

  // A clean text has nothing else. A finding always says what to do.
  if (detection === null) return guidance === null && suggestedResponse === null && !severeSexualOffense;
  if (guidance === null) return false;
  const { category, severity } = detection as NonNullable<AnalyzeResponse["detection"]>;
  if (category === "self_harm") {
    const { resourceIds } = guidance as { resourceIds: ResourceId[] };
    return suggestedResponse === null && !severeSexualOffense && resourceIds.some((id) => id === "eran" || id === "sahar");
  }
  return !severeSexualOffense || (severity === "high" && (category === "sexual_content" || category === "grooming_signals"));
}

function isDetection(value: unknown): boolean {
  if (!hasOnly(value, ["category", "severity", "explanation", "matchedRuleIds"])) return false;
  const { matchedRuleIds } = value;
  return (
    isKeyOf(CATEGORIES, value.category) &&
    isKeyOf(SEVERITIES, value.severity) &&
    isMessage(value.explanation) &&
    Array.isArray(matchedRuleIds) &&
    matchedRuleIds.length >= 1 &&
    matchedRuleIds.length <= MAX_RULES &&
    matchedRuleIds.every((id) => typeof id === "string" && ID.test(id)) &&
    new Set(matchedRuleIds).size === matchedRuleIds.length
  );
}

function isGuidance(value: unknown): boolean {
  if (!hasOnly(value, ["whatToDo", "resourceIds"])) return false;
  const { resourceIds } = value;
  return (
    isMessage(value.whatToDo) &&
    Array.isArray(resourceIds) &&
    resourceIds.length <= 4 &&
    resourceIds.every((id) => isKeyOf(RESOURCES, id)) &&
    new Set(resourceIds).size === resourceIds.length
  );
}

/** Text from the model that we may show: not empty, at most 500 characters, no contact details. */
function isMessage(value: unknown): value is string {
  return isText(value) && Array.from(value).length <= MAX_MESSAGE && !CONTACT_DETAILS.test(value);
}

/** An object with exactly these fields, all present. */
function hasOnly(value: unknown, keys: string[]): value is Record<string, unknown> {
  if (!isObject(value) || Array.isArray(value)) return false;
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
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
