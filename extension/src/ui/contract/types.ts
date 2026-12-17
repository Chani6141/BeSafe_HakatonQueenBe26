/**
 * The contract types the UI kit works with.
 *
 * Source, Severity, Category and Language come straight from the official package
 * (`packages/shared`, T01) through TYPE-ONLY imports, so there is no duplicate definition and
 * nothing from the package (or Zod) is bundled. `MatchResult` is the official type PLUS the three
 * agreed fields that are not in the official contract yet (below).
 *
 * Prerequisite: TypeScript reads the shared sources, which import Zod, so `npm ci` must have
 * been run in `packages/shared` before `npm run typecheck` / `npm run build` here
 * (see extension/README.md). The alias lives in tsconfig.json ("paths").
 *
 * Status of the integration: the official contract is still being finalised. These points are
 * NOT decided here (see adapters.ts for how each one is isolated):
 *   1. Reporting states, including "already reported", and who holds that state.
 *   2. update / removal interfaces of renderBadge and renderComposerWarning, and `onDismiss`.
 * Decided with Noa (still waiting for the official package to contain them): `language`,
 * `hasSelfHarm` and `displayCategories` inside MatchResult.
 */
import type {
  Category,
  Language,
  MatchResult as OfficialMatchResult,
  Severity,
  Source,
} from "@besafe/shared";

export type { Category, Language, Severity, Source };

/**
 * One category of a result, as the matcher hands it to the UI (agreed with Noa, T06).
 * The UI renders these in the order supplied and never sorts, groups or filters them.
 */
export interface DisplayCategory {
  category: Category;
  /** The highest severity among this category's matched rules. */
  severity: Severity;
  /** Every localized explanation of this category (one or more). */
  explanations: string[];
}

/**
 * The three fields agreed with Noa on top of the official `MatchResult` (additive: no existing
 * field is replaced). They exist ONLY on her branch (dev/T05/backend-db-schema); the official
 * contract on `development` (packages/shared) does not have them yet.
 *
 *   - `language`: the detected language of the text, always present.
 *   - `hasSelfHarm`: true when ANY matched rule is self_harm, even if another category wins.
 *     The UI then shows the support card, never alternatives.
 *   - `displayCategories`: what to show, already in display order (self_harm first whatever
 *     its severity, then the other categories), each with its severity and ALL its explanations.
 */
export interface AgreedMatchFields {
  language: Language;
  hasSelfHarm: boolean;
  displayCategories: DisplayCategory[];
}

/**
 * TEMPORARY COMPATIBILITY, NOT THE FINAL OFFICIAL CONTRACT: the official `MatchResult` plus the
 * three agreed fields above. When the official `packages/shared` contains them (after Noa's
 * branch is merged into `development`), delete `AgreedMatchFields` and make this line
 * `export type MatchResult = OfficialMatchResult;`, then restore the full two-way compatibility
 * check in types.test.ts (it is described there).
 *
 * The top-level `severity`, `category`, `matchedRuleIds` and `explanations` keep their contract
 * meaning (the first rule decides them; the order is the reporting order) and are never
 * changed by the UI: showing the support card because of a secondary self_harm match does not
 * alter the result's real severity.
 */
export type MatchResult = OfficialMatchResult & AgreedMatchFields;
