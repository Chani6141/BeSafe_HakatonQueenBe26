import OpenAI from 'openai';
import type { Category } from '@besafe/shared';
import { z } from 'zod';

// Broad flags are only supporting evidence. Violence alone does not imply a
// threat, and neither illicit nor sexual content establishes scams or grooming.
const categories = {
    harassment: 'harassment',
    'harassment/threatening': 'threats',
    hate: 'hate_speech',
    'hate/threatening': 'threats',
    'self-harm': 'self_harm',
    'self-harm/intent': 'self_harm',
    'self-harm/instructions': 'self_harm',
    sexual: 'sexual_content',
    'sexual/minors': 'sexual_content'
} as const satisfies Record<string, Category>;

const responseSchema = z.object({
    results: z.tuple([z.object({
        flagged: z.boolean(),
        categories: z.record(z.boolean().nullable()),
        category_scores: z.record(z.number().min(0).max(1))
    })])
});

export type Moderator = (text: string, signal: AbortSignal) => Promise<ReadonlySet<Category>>;

export function openAIModerator(apiKey: string, transport?: typeof fetch): Moderator {
    const client = new OpenAI({
        apiKey, baseURL: 'https://api.openai.com/v1', maxRetries: 0, logLevel: 'off', fetch: transport
    });
    return async (text, signal) => {
        const response = await client.moderations.create({
            model: 'omni-moderation-latest', input: text
        }, { signal });
        const [result] = responseSchema.parse(response).results;
        if (result.flagged !== Object.values(result.categories).some(flag => flag === true)) {
            throw new Error('Inconsistent moderation flags');
        }
        const supported = new Set<Category>();
        for (const [name, category] of Object.entries(categories)) {
            const flag = result.categories[name];
            const score = result.category_scores[name];
            if (typeof flag !== 'boolean' || score === undefined) {
                throw new Error('Inconsistent moderation result');
            }
            // This cutoff is provisional. Never transfer a provider score to
            // the confidence or severe-offense fields of the public response.
            if (flag && score >= 0.75) supported.add(category);
        }
        return supported;
    };
}
