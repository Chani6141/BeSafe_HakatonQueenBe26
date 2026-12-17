/**
 * Converts the matcher's `MatchResult` into the view models the components consume.
 *
 * This is one of the TWO files (with types.ts) that depend on the contract. It does no matching,
 * sorting or grouping: `displayCategories` and `hasSelfHarm` come ready from the matcher. Open
 * assumptions are marked ASSUMPTION.
 */
import { dirFor } from "../shadow/direction";
import type { BadgeViewModel, ComposerViewModel, ExplanationGroup } from "../viewModels";
import type { MatchResult } from "./types";

/** Product rule (EXT-7): between one and three safer alternatives. */
export const MAX_ALTERNATIVES = 3;

/**
 * The support card has priority whenever ANY matched rule is self_harm (agreed with Noa): the
 * matcher says so in `hasSelfHarm`, even when another category has the top severity. The UI does
 * not look at rules or categories itself.
 */
function isSelfHarm(result: MatchResult): boolean {
  return result.hasSelfHarm;
}

/** The groups exactly as supplied: same order, nothing sorted, merged or dropped but empty texts. */
function toGroups(result: MatchResult): ExplanationGroup[] {
  return result.displayCategories.map((group) => ({
    category: group.category,
    severity: group.severity,
    explanations: group.explanations.filter((text) => text.trim().length > 0),
  }));
}

/** View model for an incoming item (post, comment, incoming DM), or null: render nothing. */
export function toBadgeViewModel(result: MatchResult): BadgeViewModel | null {
  const { severity, category } = result;
  if (!result.matched || !severity || !category) return null;
  const groups = toGroups(result);
  return {
    variant: isSelfHarm(result) ? "support" : "severity",
    severity,
    category,
    language: result.language,
    dir: dirFor(result.language),
    groups,
    primaryExplanation: groups[0]?.explanations[0] ?? "",
    totalExplanations: groups.reduce((total, group) => total + group.explanations.length, 0),
    // ASSUMPTION (open question: "already reported" and who holds it): not part of the contract,
    // so every result starts unreported. renderBadge can override it (PROPOSAL).
    alreadyReported: false,
  };
}

/** View model for the outgoing DM draft, or null: render nothing (and remove stale UI). */
export function toComposerViewModel(result: MatchResult): ComposerViewModel | null {
  const { severity, category } = result;
  if (!result.matched || !severity || !category) return null;

  const support = isSelfHarm(result);
  const alternatives = support
    ? []
    : result.alternatives
        .map((text) => text.trim())
        .filter((text) => text.length > 0)
        .slice(0, MAX_ALTERNATIVES);

  return {
    variant: support ? "support" : "warning",
    severity,
    category,
    language: result.language,
    dir: dirFor(result.language),
    reason: support ? "" : (toGroups(result)[0]?.explanations[0] ?? ""),
    alternatives,
  };
}
