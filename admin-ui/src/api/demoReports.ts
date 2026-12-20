import type { AdminEvent } from "@besafe/shared";

type Source = AdminEvent["source"];
type Language = AdminEvent["language"];
type Severity = AdminEvent["severity"];

/**
 * LOCAL DEMO DATA, not an official mock. Twelve flag events that go with the eight demo rules
 * (rule_01..rule_08 in demoRules.ts), so the demo scenario's reports and statistics agree with its
 * rules list. The default scenario uses the two official events from docs/mocks instead.
 * Nothing here is ever written to docs/mocks. All text is synthetic.
 *
 * An event keeps the severity it had when it was created (the highest of its rules), even if the
 * rule is edited later; its matched rule ids are listed highest severity first. A report adds the
 * masked excerpt; an unreported flag has no text at all.
 */
function flag(
  eventId: string,
  createdAt: string,
  source: Source,
  language: Language,
  severity: Severity,
  matchedRuleIds: string[],
): AdminEvent {
  return { eventId, createdAt, source, language, severity, matchedRuleIds, reportedAt: null };
}

function report(
  eventId: string,
  createdAt: string,
  reportedAt: string,
  source: Exclude<Source, "dm_draft">,
  language: Language,
  severity: Severity,
  matchedRuleIds: string[],
  excerpt: string,
): AdminEvent {
  return { eventId, createdAt, source, language, severity, matchedRuleIds, reportedAt, excerpt };
}

export const demoEvents: AdminEvent[] = [
  report("evt_d01", "2026-12-16T09:00:00Z", "2026-12-16T09:01:00Z", "comment", "he", "medium", ["rule_01"], "את מטומטמת [REDACTED]"),
  flag("evt_d02", "2026-12-16T08:30:00Z", "post", "en", "medium", ["rule_01"]),
  report("evt_d03", "2026-12-15T20:10:00Z", "2026-12-15T20:12:00Z", "dm_incoming", "he", "high", ["rule_05", "rule_01"], "אל תספרי לאף אחד, זה הסוד שלנו"),
  flag("evt_d04", "2026-12-15T18:00:00Z", "dm_draft", "he", "high", ["rule_05"]),
  report("evt_d05", "2026-12-15T12:00:00Z", "2026-12-15T12:05:00Z", "comment", "en", "high", ["rule_03"], "example threat [REDACTED]"),
  flag("evt_d06", "2026-12-14T10:00:00Z", "comment", "he", "medium", ["rule_04"]),
  flag("evt_d07", "2026-12-14T09:00:00Z", "post", "en", "high", ["rule_02"]),
  report("evt_d08", "2026-12-13T15:00:00Z", "2026-12-13T15:03:00Z", "dm_incoming", "en", "high", ["rule_07"], "example self-harm phrase"),
  flag("evt_d09", "2026-12-13T11:00:00Z", "comment", "he", "medium", ["rule_01"]),
  // Created while rule_04 was rated low; the rule was edited later, the event keeps its severity.
  flag("evt_d10", "2026-12-12T09:00:00Z", "comment", "en", "low", ["rule_04"]),
  // rule_08 is switched off now, but the flag it caused is still counted.
  flag("evt_d11", "2026-12-11T09:00:00Z", "post", "he", "medium", ["rule_08"]),
  report("evt_d12", "2026-12-10T22:00:00Z", "2026-12-10T22:10:00Z", "comment", "en", "medium", ["rule_01", "rule_04"], "what is your address, you loser [REDACTED]"),
];
