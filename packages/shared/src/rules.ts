import { z } from 'zod';

import {
    IdSchema,
    CategorySchema,
    SeveritySchema,
    nonEmptyText
} from './common';

export const PatternsByLanguageSchema = z.object({
    he: z.array(nonEmptyText(100)).min(1).max(50),
    en: z.array(nonEmptyText(100)).min(1).max(50)
}).strict();

export const ExplanationsByLanguageSchema = z.object({
    he: nonEmptyText(500),
    en: nonEmptyText(500)
}).strict();

export const AlternativesByLanguageSchema = z.object({
    he: z.array(nonEmptyText(300)).max(5),
    en: z.array(nonEmptyText(300)).max(5)
}).strict();

export const RuleFieldsSchema = z.object({
    ruleId: IdSchema,
    category: CategorySchema,
    severity: SeveritySchema,
    patternsByLanguage: PatternsByLanguageSchema,
    explanationsByLanguage: ExplanationsByLanguageSchema,
    readerExplanationsByLanguage: ExplanationsByLanguageSchema.optional(),
    alternativesByLanguage: AlternativesByLanguageSchema
}).strict();

export const RuleSchema = RuleFieldsSchema.refine(
    rule => {
        if (rule.category !== 'self_harm') {
            return true;
        }

        return rule.alternativesByLanguage.he.length === 0 &&
            rule.alternativesByLanguage.en.length === 0;
    },
    {
        message: 'Self-harm rules must have empty alternatives.',
        path: ['alternativesByLanguage']
    }
);

export const RulesResponseSchema = z.object({
    rulesVersion: z.number().int(),
    items: z.array(RuleSchema).max(50)
}).strict().refine(
    response => {
        const ids = response.items.map(rule => rule.ruleId);

        return new Set(ids).size === ids.length;
    },
    {
        message: 'Rule IDs must be unique.',
        path: ['items']
    }
);

export type PatternsByLanguage =
    z.infer<typeof PatternsByLanguageSchema>;

export type ExplanationsByLanguage =
    z.infer<typeof ExplanationsByLanguageSchema>;

export type AlternativesByLanguage =
    z.infer<typeof AlternativesByLanguageSchema>;

export type Rule = z.infer<typeof RuleSchema>;

export type RulesResponse = z.infer<typeof RulesResponseSchema>;