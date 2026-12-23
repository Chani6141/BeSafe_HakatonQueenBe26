import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
    DATABASE_URL: z.string().url().regex(/^postgres(ql)?:\/\//),

    PORT: z.coerce.number().int().min(1).max(65535).default(3000),

    OPENAI_API_KEY: z.string().trim().optional(),
    LOCAL_MODEL_ENABLED: z.enum(['true', 'false']).default('true').transform(value => value === 'true'),
    AI_MODEL: z.enum(['omni-moderation-latest', 'gpt-6-luna']).default('omni-moderation-latest'),
    AI_ENABLED: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
    AI_TIMEOUT_MS: z.coerce.number().int().min(100).max(30000).default(5000),
    AI_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(600).default(300),
    AI_ESCALATION_THRESHOLD: z.coerce.number().positive().max(1).default(0.75),
    AI_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().max(10000).default(60),
    AI_CALLS_PER_MINUTE: z.coerce.number().int().positive().max(10000).default(120),

    DASHBOARD_ORIGIN: z.string().url().refine(value => {
        try {
            const url = new URL(value);

            return url.origin === value &&
                (url.protocol === 'https:' ||
                    (url.protocol === 'http:' &&
                        ['localhost', '127.0.0.1'].includes(url.hostname)));
        } catch {
            return false;
        }
    }),

    EXTENSION_ID: z.string()
        .regex(/^[a-p]{32}$/)
        .or(z.literal(''))
        .optional(),

    // The one password the team shares for the dashboard. Never logged or sent anywhere.
    ADMIN_PASSWORD: z.string().refine(value => value.trim().length > 0),

    // Signs the session cookie. A long random value, different from every password.
    SESSION_SECRET: z.string().min(32),

    SESSION_TTL_HOURS: z.coerce.number().int().min(1).max(72).default(8),

    // Number of reverse proxies in front of the server (0 = none). The sign-in
    // limiter needs the real client address, so this must match the hosting setup.
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0)
}).refine(env => !env.AI_ENABLED || !!env.OPENAI_API_KEY, {
    path: ['OPENAI_API_KEY'], message: 'Required for OpenAI Moderation'
}).refine(env => !env.AI_ENABLED || env.LOCAL_MODEL_ENABLED, {
    path: ['LOCAL_MODEL_ENABLED'], message: 'Moderation requires the local classifier'
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
    const missingFields = Object.keys(
        result.error.flatten().fieldErrors
    );

    throw new Error(
        `Missing or invalid environment variables: ${missingFields.join(', ')}`
    );
}

export const config = result.data;
