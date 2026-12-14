/**
 * The contract types the UI kit works with.
 *
 * Source, Severity, Category and Language come straight from the official package
 * (`packages/shared`, T01) through TYPE-ONLY imports, so there is no duplicate definition and
 * nothing from the package (or Zod) is bundled. `MatchResult` is the official type PLUS one
 * local field, `language` (below).
 *
 * Prerequisite: TypeScript reads the shared sources, which import Zod, so `npm ci` must have
 * been run in `packages/shared` before `npm run typecheck` / `npm run build` here
 * (see extension/README.md). The alias lives in tsconfig.json ("paths").
 *
 * Status of the integration: the official contract is still being finalised. These points are
 * NOT decided here (see adapters.ts for how each one is isolated):
 *   1. Category / severity per matched rule (the official MatchResult only carries the winning
 *      rule's category and severity, plus one explanation string per rule). Noa agreed in
 *      principle to provide both per rule; the structure is pending.
 *   2. Reporting states, including "already reported", and who holds that state.
 *   3. update / removal interfaces of renderBadge and renderComposerWarning, and `onDismiss`.
 *   4. Secondary self_harm detection and priority.
 *   5. Whether `language` belongs inside MatchResult (see below).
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
 * LOCAL EXTENSION, NOT THE FINAL OFFICIAL CONTRACT. The official `MatchResult` (packages/shared)
 * has no `language` field, while the Product Spec says the UI shows the language of the
 * highest-ranked match. Until the team confirms where that value travels (inside the result, or
 * as a separate argument of the render functions), the UI keeps it explicitly in the result
 * object. It is never inferred from the explanation text.
 *
 * When the team decides, this one line is what changes: remove the intersection if `language`
 * becomes official, or drop it and pass the language separately. For a result with
 * `matched: false` the value carries no meaning and the UI renders nothing.
 *
 * Invariants from the contract: when `matched` is true, `severity` and `category` are the
 * winning rule's, `matchedRuleIds` is ordered highest severity first, and `explanations`
 * holds one string per rule in the same order. `alternatives` come from the winning rule.
 */
export type MatchResult = OfficialMatchResult & { language: Language };
