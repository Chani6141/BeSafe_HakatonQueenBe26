import { z } from 'zod';

import {
    IdSchema,
    LanguageSchema,
    SourceSchema,
    SeveritySchema,
    MatchedRuleIdsSchema,
    nonEmptyText
} from './common';

import { RuleFieldsSchema } from './rules';

// POST /admin/session

export const AdminLoginRequestSchema = z.object({
    password: z.string().refine(
        value => value.trim().length > 0,
        { message: 'Password cannot be empty.' }
    )
}).strict();

export type AdminLoginRequest =
    z.infer<typeof AdminLoginRequestSchema>;

// Shared query schemas

const TimestampSchema = z.string().datetime();

const DateRangeFieldsSchema = z.object({
    from: TimestampSchema.optional(),
    to: TimestampSchema.optional()
}).strict();

function isValidDateRange(value: {
    from?: string;
    to?: string;
}) {
    if (!value.from || !value.to) {
        return true;
    }

    return Date.parse(value.from) < Date.parse(value.to);
}

const IntegerQuerySchema = z.string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().safe());

// GET /admin/reports

export const AdminReportsQuerySchema =
    DateRangeFieldsSchema.extend({
        reportedOnly: z.enum(['true', 'false'])
            .default('true')
            .transform(value => value === 'true'),

        ruleId: IdSchema.optional(),

        severity: SeveritySchema.optional(),

        source: SourceSchema.optional(),

        limit: IntegerQuerySchema
            .pipe(z.number().min(1).max(100))
            .default('20'),

        offset: IntegerQuerySchema
            .pipe(z.number().min(0))
            .default('0')
    }).strict().refine(isValidDateRange, {
        message: 'From must be earlier than to.'
    });

export type AdminReportsQuery =
    z.infer<typeof AdminReportsQuerySchema>;

// GET /admin/reports response

const AdminEventFieldsSchema = z.object({
    eventId: IdSchema,
    createdAt: TimestampSchema,
    source: SourceSchema,
    language: LanguageSchema,
    severity: SeveritySchema,
    matchedRuleIds: MatchedRuleIdsSchema
}).strict();

const ReportedEventSchema =
    AdminEventFieldsSchema.extend({
        source: SourceSchema.exclude(['dm_draft']),
        reportedAt: TimestampSchema,
        excerpt: nonEmptyText(200)
    }).strict();

const UnreportedEventSchema =
    AdminEventFieldsSchema.extend({
        reportedAt: z.null()
    }).strict();

export const AdminEventSchema = z.union([
    ReportedEventSchema,
    UnreportedEventSchema
]);

export const AdminReportsResponseSchema = z.object({
    total: z.number().int().nonnegative(),
    items: z.array(AdminEventSchema).max(100)
}).strict().refine(
    response => response.items.length <= response.total,
    {
        message: 'Items cannot exceed total.'
    }
);

export type AdminEvent =
    z.infer<typeof AdminEventSchema>;

export type AdminReportsResponse =
    z.infer<typeof AdminReportsResponseSchema>;

// GET /admin/rules

export const AdminRuleSchema = RuleFieldsSchema.extend({
    active: z.boolean()
}).strict().refine(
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

export const AdminRulesResponseSchema = z.object({
    items: z.array(AdminRuleSchema)
}).strict().refine(
    response => {
        const ids = response.items.map(rule => rule.ruleId);

        return new Set(ids).size === ids.length &&
            response.items.filter(rule => rule.active).length <= 50;
    },
    {
        message: 'Invalid rule list.',
        path: ['items']
    }
);

// PATCH /admin/rules/{ruleId}

export const AdminRuleParamsSchema = z.object({
    ruleId: IdSchema
}).strict();

export const AdminRuleUpdateSchema = RuleFieldsSchema
    .omit({ ruleId: true })
    .extend({
        active: z.boolean()
    })
    .partial()
    .strict()
    .refine(
        value => Object.values(value).some(
            field => field !== undefined
        ),
        {
            message: 'At least one field must be provided.'
        }
    )
    .refine(
        value => {
            if (
                value.category !== 'self_harm' ||
                !value.alternativesByLanguage
            ) {
                return true;
            }

            return value.alternativesByLanguage.he.length === 0 &&
                value.alternativesByLanguage.en.length === 0;
        },
        {
            message: 'Self-harm rules must have empty alternatives.'
        }
    );

export type AdminRule =
    z.infer<typeof AdminRuleSchema>;

export type AdminRulesResponse =
    z.infer<typeof AdminRulesResponseSchema>;

export type AdminRuleParams =
    z.infer<typeof AdminRuleParamsSchema>;

export type AdminRuleUpdate =
    z.infer<typeof AdminRuleUpdateSchema>;

// GET /admin/stats

export const AdminStatsQuerySchema =
    DateRangeFieldsSchema.refine(isValidDateRange, {
        message: 'From must be earlier than to.'
    });

const CountSchema = z.number().int().nonnegative();

export const AdminStatsResponseSchema = z.object({
    flagCount: CountSchema,

    reportCount: CountSchema,

    bySeverity: z.object({
        low: CountSchema,
        medium: CountSchema,
        high: CountSchema
    }).strict(),

    topRule: z.object({
        ruleId: IdSchema,
        count: z.number().int().positive()
    }).strict().nullable()

}).strict().refine(
    stats => {
        const totalBySeverity =
            stats.bySeverity.low +
            stats.bySeverity.medium +
            stats.bySeverity.high;

        return totalBySeverity === stats.flagCount;
    },
    {
        message: 'Severity counts must equal flagCount.'
    }
).refine(
    stats => stats.reportCount <= stats.flagCount,
    {
        message: 'Report count cannot exceed flag count.'
    }
).refine(
    stats => {
        if (stats.flagCount === 0) {
            return stats.topRule === null;
        }

        return stats.topRule !== null &&
            stats.topRule.count <= stats.flagCount;
    },
    {
        message: 'Invalid top rule statistics.'
    }
);

export type AdminStatsQuery =
    z.infer<typeof AdminStatsQuerySchema>;

export type AdminStatsResponse =
    z.infer<typeof AdminStatsResponseSchema>;