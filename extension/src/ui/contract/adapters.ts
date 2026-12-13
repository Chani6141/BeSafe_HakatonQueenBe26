/**
 * Converts the matcher's `MatchResult` into the view models the components consume.
 *
 * This is one of the TWO files (with types.ts) that depend on the unresolved contract
 * questions. Each assumption is marked ASSUMPTION so it can be found and replaced when
 * Noa's answers arrive.
 */
import { dirFor } from "../shadow/direction";
import type { BadgeViewModel, ComposerViewModel, PopoverRule } from "../viewModels";
import type { MatchResult } from "./types";

/** Product rule (EXT-7): between one and three safer alternatives. */
export const MAX_ALTERNATIVES = 3;

/**
 * ASSUMPTION (open question: per-rule category): only the winning rule's category is known,
 * so a draft counts as self_harm when the winner is self_harm. The contract says "if ANY
 * self_harm rule matches, suppress alternatives". Because self_harm is high severity it can
 * match without winning (e.g. a threats rule with a smaller ruleId wins the tie), and this
 * check would miss it. Needs per-rule categories (or a flag) from the matcher.
 */
function isSelfHarm(result: MatchResult): boolean {
  return result.category === "self_harm";
}

/**
 * ASSUMPTION (open question: per-rule data): `matchedRuleIds` and `explanations` are parallel
 * arrays in severity order (contract section 2 and 6), so no re-sorting is done here: without
 * per-rule severity we could not sort anyway. If the lengths differ we keep every rule id and
 * use an empty explanation for the missing ones. N is the number of matched rules.
 */
function toRules(result: MatchResult): PopoverRule[] {
  return result.matchedRuleIds.map((ruleId, index) => ({
    ruleId,
    explanation: result.explanations[index] ?? "",
    // The first rule decides severity and category (contract section 6).
    ...(index === 0 && result.severity && result.category
      ? { severity: result.severity, category: result.category }
      : {}),
  }));
}

/** View model for an incoming item (post, comment, incoming DM), or null: render nothing. */
export function toBadgeViewModel(result: MatchResult): BadgeViewModel | null {
  const { severity, category } = result;
  if (!result.matched || !severity || !category || result.matchedRuleIds.length === 0) {
    return null;
  }
  const rules = toRules(result);
  return {
    variant: isSelfHarm(result) ? "support" : "severity",
    severity,
    category,
    language: result.language,
    dir: dirFor(result.language),
    primary: rules[0],
    rules,
    totalRules: rules.length,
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
    reason: support ? "" : (result.explanations[0] ?? ""),
    alternatives,
  };
}
