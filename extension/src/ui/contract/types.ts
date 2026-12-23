/**
 * The contract types the UI kit works with.
 *
 * Source, Severity, Category and Language come straight from the official package
 * (`packages/shared`, T01) through TYPE-ONLY imports, so there is no duplicate definition and
 * nothing from the package (or Zod) is bundled. `MatchResult` is the official type itself.
 *
 * Prerequisite: TypeScript reads the shared sources, which import Zod, so `npm ci` must have
 * been run in `packages/shared` before `npm run typecheck` / `npm run build` here
 * (see extension/README.md). The alias lives in tsconfig.json ("paths").
 *
 * Status of the integration: the official contract is still being finalised. These points are
 * NOT decided here (see adapters.ts for how each one is isolated):
 *   1. Reporting states, including "already reported", and who holds that state.
 *   2. update / removal interfaces of renderBadge and renderComposerWarning, and `onDismiss`.
 * `language`, `hasSelfHarm` and `displayCategories` are part of the official MatchResult.
 */
import type {
  Category,
  Language,
  MatchResult,
  Severity,
  Source,
} from "@besafe/shared";

export type { Category, Language, MatchResult, Severity, Source };

/**
 * One category of a result, as the matcher hands it to the UI: the official shape of
 * `MatchResult["displayCategories"]`. The UI renders these in the order supplied and never sorts,
 * groups or filters them. `severity` is the highest among the category's matched rules, and
 * `explanations` holds every localized explanation of the category.
 *
 * `hasSelfHarm` is true when ANY matched rule is self_harm, even if another category wins: the UI
 * then shows the support card, never alternatives. The top-level `severity`, `category`,
 * `matchedRuleIds` and `explanations` keep their contract meaning (the first rule decides them)
 * and are never changed by the UI.
 */
export type DisplayCategory = MatchResult["displayCategories"][number];
