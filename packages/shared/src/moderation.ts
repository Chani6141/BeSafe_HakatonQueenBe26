import { z } from 'zod';
import {
    CategorySchema, IdSchema, LanguageSchema, MatchedRuleIdsSchema,
    SeveritySchema, SourceSchema, nonEmptyText
} from './common';

export const ResourceIdSchema = z.enum(['eran', 'sahar', 'maor', 'police']);
export const AnalyzeRequestSchema = z.object({
    source: SourceSchema,
    text: nonEmptyText(5000),
    languageHint: LanguageSchema
}).strict();

// Contact details are resolved by the client from reviewed catalog entries.
const message = nonEmptyText(500).refine(
    text => !/(?:\p{Nd}[\s().+-]*){3}|https?:|www\./iu.test(text),
    'Use catalog IDs for contacts'
);

export const AnalyzeResponseSchema = z.object({
    detection: z.object({
        category: CategorySchema,
        severity: SeveritySchema,
        explanation: message,
        matchedRuleIds: MatchedRuleIdsSchema
    }).strict().nullable(),
    guidance: z.object({
        whatToDo: message,
        resourceIds: z.array(ResourceIdSchema).max(4)
            .refine(ids => new Set(ids).size === ids.length)
    }).strict().nullable(),
    suggestedResponse: message.nullable(),
    severeSexualOffense: z.boolean(),
    confidence: z.number().min(0).max(1)
}).strict().refine(result => {
    const { detection, guidance, suggestedResponse, severeSexualOffense } = result;
    if (!detection) return !guidance && !suggestedResponse && !severeSexualOffense;
    if (!guidance) return false;
    if (detection.category === 'self_harm') {
        return !suggestedResponse && !severeSexualOffense &&
            guidance.resourceIds.some(id => id === 'eran' || id === 'sahar');
    }
    return !severeSexualOffense || (detection.severity === 'high' &&
        ['sexual_content', 'grooming_signals'].includes(detection.category));
}, 'Inconsistent analysis verdict');

const username = z.string().regex(/^[a-zA-Z0-9_.]{1,30}$/);
export const WatchlistIncidentRequestSchema = AnalyzeRequestSchema.extend({
    source: SourceSchema.exclude(['dm_draft']),
    eventId: IdSchema,
    username
}).strict();

export const AdminWatchlistQuerySchema = z.object({ cursor: IdSchema.optional() }).strict();

export const WatchlistRiskLevelSchema = z.enum(['suspected', 'high_risk', 'critical']);
export type WatchlistRiskLevel = z.infer<typeof WatchlistRiskLevelSchema>;

export const AdminWatchlistResponseSchema = z.object({
    entries: z.array(z.object({
        id: IdSchema,
        username,
        classificationSource: z.literal('ai'),
        attributionStatus: z.literal('unverified'),
        riskLevel: WatchlistRiskLevelSchema,
        confidence: z.number().min(0.75).max(1),
        incidentCount: z.number().int().positive(),
        firstSeen: z.string().datetime(),
        lastSeen: z.string().datetime(),
        maskedExcerpt: nonEmptyText(500)
    }).strict().refine(({ confidence, riskLevel }) => {
        if (confidence >= 0.95) return riskLevel === 'critical';
        if (confidence >= 0.90) return riskLevel === 'high_risk';
        return riskLevel === 'suspected';
    }, { path: ['riskLevel'], message: 'Risk level must match server confidence' })).max(20),
    nextCursor: IdSchema.nullable()
}).strict();

export const AdminWatchlistPatchSchema = z.object({
    id: IdSchema,
    action: z.enum(['dismiss', 'remove'])
}).strict();

export type ResourceId = z.infer<typeof ResourceIdSchema>;
export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;
export type AnalyzeResponse = z.infer<typeof AnalyzeResponseSchema>;
export type WatchlistIncidentRequest = z.infer<typeof WatchlistIncidentRequestSchema>;
export type AdminWatchlistQuery = z.infer<typeof AdminWatchlistQuerySchema>;
export type AdminWatchlistResponse = z.infer<typeof AdminWatchlistResponseSchema>;
export type AdminWatchlistPatch = z.infer<typeof AdminWatchlistPatchSchema>;
