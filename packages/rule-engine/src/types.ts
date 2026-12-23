// These types mirror the shared API definitions in packages/shared/src
// (common.ts, rules.ts, interfaces.ts). Keep them in sync with that package.

/** 'dm_draft': text the user wrote and did not send yet, in a DM, a comment, or the caption of her post. */
export type Source = 'post' | 'comment' | 'dm_incoming' | 'dm_draft';
export type Severity = 'low' | 'medium' | 'high';
export type Language = 'he' | 'en';
export type Category =
  | 'harassment'
  | 'hate_speech'
  | 'threats'
  | 'personal_info'
  | 'grooming_signals'
  | 'sexual_content'
  | 'self_harm'
  | 'scam';

export interface Rule {
  ruleId: string;
  category: Category;
  severity: Severity;
  patternsByLanguage: Record<Language, string[]>;
  explanationsByLanguage: Record<Language, string>;
  readerExplanationsByLanguage?: Record<Language, string>;
  alternativesByLanguage: Record<Language, string[]>;
}

export interface MatchResult {
  matched: boolean;
  language: Language;
  hasSelfHarm: boolean;
  displayCategories: { category: Category; severity: Severity; explanations: string[] }[];
  severity: Severity | null;
  category: Category | null;
  matchedRuleIds: string[];
  explanations: string[];
  alternatives: string[];
}

// A rule after compileRules: the regexes are built once, so matching is fast.
export interface CompiledRule {
  ruleId: string;
  category: Category;
  severity: Severity;
  explanations: Partial<Record<Language, string>>;
  readerExplanations?: Partial<Record<Language, string>>;
  alternatives: Partial<Record<Language, string[]>>;
  order: number;
  patterns: RegExp[];
}
