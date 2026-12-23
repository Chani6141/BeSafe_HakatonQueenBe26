import { z } from 'zod';

export const LanguageSchema = z.enum([
    'he',
    'en'
]);

/**
 * Where a detection came from. 'dm_draft' means "written by the user": text she typed and did
 * not send yet, in a DM, a comment, or the caption of her post. The name stays from when it was only DMs, so
 * the database and the API do not change. It can never be reported, so its text never reaches
 * the server. The dashboard shows it as "DM draft" and explains this next to the "Source" column.
 */
export const SourceSchema = z.enum([
    'post',
    'comment',
    'dm_incoming',
    'dm_draft'
]);

export const SeveritySchema = z.enum([
    'low',
    'medium',
    'high'
]);

export const CategorySchema = z.enum([
    'harassment',
    'hate_speech',
    'threats',
    'personal_info',
    'grooming_signals',
    'sexual_content',
    'self_harm',
    'scam'
]);

export const IdSchema = z.string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/);

/** An Instagram username: 1-30 ASCII letters, digits, periods or underscores. */
export const UsernameSchema = z.string()
    .regex(/^[a-zA-Z0-9_.]{1,30}$/);

export function nonEmptyText(maxLength: number) {
    return z.string()
        .refine(value => value.trim().length > 0, {
            message: 'Text cannot be empty.'
        })
        .refine(value => Array.from(value).length <= maxLength, {
            message: `Text cannot exceed ${maxLength} characters.`
        });
}

export const MatchedRuleIdsSchema = z.array(IdSchema)
    .min(1)
    .max(50)
    .refine(ids => new Set(ids).size === ids.length, {
        message: 'Rule IDs must be unique.'
    });

export type MatchedRuleIds =
    z.infer<typeof MatchedRuleIdsSchema>;

export type Id = z.infer<typeof IdSchema>;

export type Language = z.infer<typeof LanguageSchema>;
export type Source = z.infer<typeof SourceSchema>;
export type Severity = z.infer<typeof SeveritySchema>;
export type Category = z.infer<typeof CategorySchema>;