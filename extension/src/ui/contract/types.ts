/**
 * TEMPORARY LOCAL COPY of the browser contract (docs/api-contract.md, section 6).
 *
 * TODO(T01/T06): replace this whole file with `import type { ... } from "packages/shared"`
 * once the official package exists. Until then this is the ONLY place where the UI kit
 * knows the shape of the matcher output (together with adapters.ts).
 *
 * Status of the source: the contract is a "Review draft". Open points that are still being
 * discussed with Noa and are therefore NOT decided here (see adapters.ts for how each one
 * is isolated):
 *   1. Category / severity / explanation per matched rule (MatchResult only carries the
 *      winning rule's category and severity, plus one explanation string per rule).
 *   2. Reporting states, including "already reported", and who holds that state.
 *   3. update / removal interfaces of renderBadge and renderComposerWarning.
 *   4. Whether `packages/shared` and `docs/mocks` will exist, and their exact names.
 */
import type { UiLanguage } from "../shadow/direction";

export type Source = "post" | "comment" | "dm_incoming" | "dm_draft";
export type Severity = "low" | "medium" | "high";
export type Category =
  | "harassment"
  | "hate_speech"
  | "threats"
  | "personal_info"
  | "grooming_signals"
  | "sexual_content"
  | "self_harm"
  | "scam";

/** "he" | "en". Same type the Shadow DOM mount uses for lang/dir. */
export type Language = UiLanguage;

/**
 * Output of matchText (contract section 6) with `language` added.
 *
 * DECISION (agreed with the team): `language` lives INSIDE MatchResult, not as a separate
 * argument of the render functions. It is the language of the highest-ranked match
 * (contract section 2). For a result with `matched: false` the value carries no meaning
 * and the UI renders nothing.
 *
 * Invariants from the contract: when `matched` is true, `severity` and `category` are the
 * winning rule's, `matchedRuleIds` is ordered highest severity first, and `explanations`
 * holds one string per rule in the same order. `alternatives` come from the winning rule.
 */
export interface MatchResult {
  matched: boolean;
  severity: Severity | null;
  category: Category | null;
  language: Language;
  matchedRuleIds: string[];
  explanations: string[];
  alternatives: string[];
}
