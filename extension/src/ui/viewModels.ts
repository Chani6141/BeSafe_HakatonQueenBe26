/**
 * The narrow, UI-owned input of the components.
 *
 * Components never read `MatchResult` directly. They receive these view models, produced by
 * `contract/adapters.ts`. When the official contract changes (per-rule data, reporting
 * state...) only the adapters change; the components keep their props.
 */
import type { Category, Language, Severity } from "./contract/types";

export type TextDirection = "rtl" | "ltr";

/** One matched rule as the popover shows it. */
export interface PopoverRule {
  ruleId: string;
  explanation: string;
  /**
   * Category and severity of THIS rule. The contract draft only provides them for the winning
   * rule, so for the other rules they are `undefined` until the open question with Noa is
   * answered. Components must render rules without them.
   */
  category?: Category;
  severity?: Severity;
}

/** Input of the severity badge and its explanation popover (incoming items). */
export interface BadgeViewModel {
  /** "support" is the purple self_harm variant (heart, "Support here", support card). */
  variant: "severity" | "support";
  /** Winning rule's severity. The support variant is always high severity. */
  severity: Severity;
  category: Category;
  language: Language;
  dir: TextDirection;
  /** The winning rule: its explanation is shown first. Always equal to `rules[0]`. */
  primary: PopoverRule;
  /** All matched rules, highest severity first (the contract's order). */
  rules: PopoverRule[];
  /** Total number of matched rules (N in "Show all (N)"). Shown only when N > 1. */
  totalRules: number;
  /**
   * The item was already reported before this badge was rendered (the Report button starts in
   * "You already reported this"). ASSUMPTION: the contract has no such data; who holds this
   * state is an open question with Noa. The adapter always sets false.
   */
  alreadyReported: boolean;
}

/** Input of the DM composer warning (outgoing drafts). */
export interface ComposerViewModel {
  /** "support" replaces the warning when the draft is about self-harm: no alternatives. */
  variant: "warning" | "support";
  severity: Severity;
  category: Category;
  language: Language;
  dir: TextDirection;
  /** Explanation of the winning rule ("" for the support variant, which has its own text). */
  reason: string;
  /** 0 to 3 safer alternatives. Always empty for the support variant. */
  alternatives: string[];
}
