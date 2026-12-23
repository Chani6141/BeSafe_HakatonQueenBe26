/**
 * The narrow, UI-owned input of the components.
 *
 * Components never read `MatchResult` directly. They receive these view models, produced by
 * `contract/adapters.ts`. When the official contract changes (per-rule data, reporting
 * state...) only the adapters change; the components keep their props.
 */
import type { Category, Language, Severity } from "./contract/types";

export type TextDirection = "rtl" | "ltr";

/**
 * One category of the result with its severity and ALL its explanations, exactly as the matcher
 * supplied it (`displayCategories`). Same shape as the contract's `DisplayCategory`.
 */
export interface ExplanationGroup {
  category: Category;
  severity: Severity;
  explanations: string[];
}

/** Input of the severity badge and its explanation popover (incoming items). */
export interface BadgeViewModel {
  /** "support" is the purple self_harm variant (heart, "Support here", support card). */
  variant: "severity" | "support";
  /**
   * The result's own severity and category (the first matched rule's, as the contract says).
   * They are never altered: with a secondary self_harm match the support variant is shown but
   * these keep the real values.
   */
  severity: Severity;
  category: Category;
  language: Language;
  dir: TextDirection;
  /**
   * What to show, in the order the matcher supplied (self_harm first when present, then the
   * other categories). The UI never sorts or regroups them.
   */
  groups: ExplanationGroup[];
  /** The first explanation of the first group, shown in the popover. "" when there is none. */
  primaryExplanation: string;
  /** Number of explanations across ALL groups (N in "Show all (N)"). Shown only when N > 1. */
  totalExplanations: number;
  /**
   * The item was already reported before this badge was rendered (the Report button starts in
   * "You already reported this"). ASSUMPTION: the contract has no such data; who holds this
   * state is an open question with Noa. The adapter always sets false.
   */
  alreadyReported: boolean;
  /**
   * AI mode (T22). `text`: the AI's own explanation and advice, in the "Warnly AI" part of the
   * popover (design: docs/design/ai-ui). `stronglyRecommendReport`: a severe sexual offense.
   * Null (rules mode, or the browser's model decided with nothing to add): the popover is as before.
   */
  ai?: { text: string | null; stronglyRecommendReport: boolean } | null;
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
