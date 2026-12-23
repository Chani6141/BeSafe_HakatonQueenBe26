/**
 * The official mock files (docs/mocks) as the Playground uses them. PLAYGROUND ONLY: the
 * production UI code in src/ never imports these JSON files.
 *
 * The files are validated against the Zod schemas by packages/shared's own tests, so here they
 * are only cast to the official TYPES (type-only import, no Zod at runtime).
 *
 * IMPORTANT: there is NO official MatchResult mock yet (every file in docs/mocks is an HTTP
 * request or response). The "official" fixture is a MatchResult DERIVED from the official rule
 * (rules.response.json) with the documented matchText semantics (single matching rule: its
 * category and severity, its explanation and its alternatives in the chosen language). When the
 * team publishes real MatchResult mocks, they replace that derivation.
 */
import type { ErrorResponse, ReportConfirmation, ReportRequest, Rule, RulesResponse } from "@besafe/shared";
import reportConfirmationJson from "../../docs/mocks/report.confirmation.json";
import reportRequestJson from "../../docs/mocks/report.request.json";
import reportWithoutEventJson from "../../docs/mocks/report.without-event.request.json";
import rulesResponseJson from "../../docs/mocks/rules.response.json";
import error500Json from "../../docs/mocks/error-500.json";

export const rulesResponse = rulesResponseJson as RulesResponse;
export const reportConfirmation = reportConfirmationJson as ReportConfirmation;
export const internalError = error500Json as ErrorResponse;

/** The one rule of the official rules response (rule_12, harassment, medium). */
export const OFFICIAL_RULE: Rule = rulesResponse.items[0];

/**
 * Sample draft texts straight from the official report requests. Both contain a word from
 * rule_12's own patterns (Hebrew and English), so they are texts that rule really matches.
 */
export const OFFICIAL_SAMPLE_TEXT = {
  he: (reportRequestJson as ReportRequest).text,
  en: (reportWithoutEventJson as ReportRequest).text,
} as const;

/** How the Playground uses each official mock, or why it leaves it out. */
export type MockUse =
  | "ui-input"
  | "ui-sample-text"
  | "simulated-response"
  | "same-ui-as-another"
  | "extension-to-backend"
  | "analysis-contract"
  | "admin-only";

export const OFFICIAL_MOCK_COVERAGE: Record<string, { use: MockUse; note: string }> = {
  "rules.response.json": {
    use: "ui-input",
    note: "Rule data (category, severity, explanation and alternatives per language) becomes the 'official' MatchResult fixture: gallery badge, DM composer frame and the inspector.",
  },
  "report.request.json": {
    use: "ui-sample-text",
    note: "Its Hebrew `text` is the draft text of the 'official' composer frame. The request itself is built by T11, not by the UI.",
  },
  "report.without-event.request.json": {
    use: "ui-sample-text",
    note: "Its English `text` is the draft text of the 'official' composer frame.",
  },
  "report.with-username.request.json": {
    use: "extension-to-backend",
    note: "T22: a report of grooming signals or unwanted sexual content in AI mode. Only this kind of report carries the sender's username.",
  },
  "report.confirmation.json": {
    use: "simulated-response",
    note: "The simulated backend answers a successful report with this body (shown next to the report counter).",
  },
  "error-500.json": {
    use: "simulated-response",
    note: "The simulated backend rejects a failed report with this body. The UI only needs 'failed', not the code.",
  },
  "error-400.json": {
    use: "same-ui-as-another",
    note: "INVALID_INPUT would also make onReport reject: the same failed state and Try again as error-500.",
  },
  "event.request.json": {
    use: "extension-to-backend",
    note: "Sent by T11 for analytics. Not a UI state. Its `language` field is relevant to the open question about where `language` lives.",
  },
  "analyze.request.json": {
    use: "analysis-contract",
    note: "T20 sample input for the planned AI analysis flow. The Playground uses local rule fixtures.",
  },
  "analyze.response.json": {
    use: "analysis-contract",
    note: "AI detection, guidance and suggested reply await the analysis UI adapter in T22.",
  },
  "analyze.safe.response.json": {
    use: "analysis-contract",
    note: "The clean AI verdict has no detection to render in the warning gallery.",
  },
  "analyze.support.response.json": {
    use: "analysis-contract",
    note: "AI support guidance uses resource IDs. The Playground currently exercises support via MatchResult.",
  },
  "watchlist.incident.request.json": {
    use: "extension-to-backend",
    note: "The proposed incident submission returns no body and exposes no watchlist state to the extension.",
  },
  "error-401.json": { use: "admin-only", note: "Admin authentication error. Not part of the extension." },
  "error-404.json": { use: "admin-only", note: "'Rule not found' on the admin rule endpoint. Not part of the extension." },
  "admin.login.request.json": { use: "admin-only", note: "Admin dashboard login. Not part of the extension." },
  "admin.reports.query.json": { use: "admin-only", note: "Admin dashboard report filters. Not part of the extension." },
  "admin.reports.response.json": { use: "admin-only", note: "Admin dashboard report list. Not part of the extension." },
  "admin.rule.response.json": { use: "admin-only", note: "Same rule as rules.response.json plus `active`, for the admin editor." },
  "admin.rule.update.json": { use: "admin-only", note: "Admin rule update body. Not part of the extension." },
  "admin.rules.response.json": { use: "admin-only", note: "Same rule as rules.response.json plus `active`, for the admin list." },
  "admin.stats.response.json": { use: "admin-only", note: "Admin dashboard statistics. Not part of the extension." },
  "admin.watchlist.query.json": { use: "admin-only", note: "Pagination for the restricted dashboard list." },
  "admin.watchlist.response.json": { use: "admin-only", note: "Account flags and masked evidence are visible only in the dashboard." },
  "admin.watchlist.patch.json": { use: "admin-only", note: "Dashboard action to dismiss or remove an AI flag." },
};
