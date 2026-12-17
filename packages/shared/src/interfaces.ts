import type {
    Source,
    Language,
    Severity,
    Category
} from './common';

// Shared matcher result

export type MatchResult = {
    matched: boolean;
    language: Language;
    hasSelfHarm: boolean;
    displayCategories: { category: Category; severity: Severity; explanations: string[] }[];
    severity: Severity | null;
    category: Category | null;
    matchedRuleIds: string[];
    explanations: string[];
    alternatives: string[];
};

// T06 - Shared matcher

export type MatchText<CompiledRule> = (
    text: string,
    compiledRules: readonly CompiledRule[],
    source: Source
) => MatchResult;

// Badge UI handlers

export type BadgeHandlers = {
    onReport: () => Promise<void>;
};

// Badge UI function

export type RenderBadge = (
    el: HTMLElement,
    result: MatchResult,
    handlers: BadgeHandlers
) => void;

// Composer warning handlers

export type ComposerWarningHandlers = {
    onCopy: (value: string) => void;
};

// Composer warning UI function

export type RenderComposerWarning = (
    anchor: HTMLElement,
    result: MatchResult,
    handlers: ComposerWarningHandlers
) => void;
