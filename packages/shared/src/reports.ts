import { z } from 'zod';

import {
    IdSchema,
    SourceSchema,
    MatchedRuleIdsSchema,
    UsernameSchema,
    nonEmptyText
} from './common';

export const ReportSourceSchema = SourceSchema.exclude([
    'dm_draft'
]);

export const ReportRequestSchema = z.object({
    submissionId: IdSchema,
    eventId: IdSchema.optional(),
    source: ReportSourceSchema,
    text: nonEmptyText(5000),
    matchedRuleIds: MatchedRuleIdsSchema,
    // T22 (Eden, 23 Dec 2026): only for an item the AI marked as a severe sexual offense.
    username: UsernameSchema.optional()
}).strict();

export const ReportConfirmationSchema = z.object({
    reported: z.literal(true),
    eventId: IdSchema
}).strict();

export type ReportSource =
    z.infer<typeof ReportSourceSchema>;

export type ReportRequest =
    z.infer<typeof ReportRequestSchema>;

export type ReportConfirmation =
    z.infer<typeof ReportConfirmationSchema>;
