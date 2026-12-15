import { z } from 'zod';

import {
    IdSchema,
    SourceSchema,
    LanguageSchema,
    MatchedRuleIdsSchema
} from './common';

export const EventRequestSchema = z.object({
    eventId: IdSchema,
    source: SourceSchema,
    language: LanguageSchema,
    matchedRuleIds: MatchedRuleIdsSchema
}).strict();

export type EventRequest =
    z.infer<typeof EventRequestSchema>;