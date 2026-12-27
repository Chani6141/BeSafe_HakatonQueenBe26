import { z } from 'zod';

import {
    IdSchema,
    SourceSchema,
    MatchedRuleIdsSchema,
    nonEmptyText
} from './common';

export const ReportSourceSchema = SourceSchema.exclude([
    'dm_draft'
]);

// Unverified author of the reported content. Never substitute an @mention or reporter ID.
export const ReportUsernameSchema = z.string().min(1).max(30)
    .regex(/^[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*$/);

export const ReportRequestSchema = z.object({
    submissionId: IdSchema,
    eventId: IdSchema.optional(),
    source: ReportSourceSchema,
    username: ReportUsernameSchema.optional(),
    text: nonEmptyText(5000),
    matchedRuleIds: MatchedRuleIdsSchema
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
