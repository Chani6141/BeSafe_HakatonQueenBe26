import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
    DATABASE_URL: z.string().url().regex(/^postgres(ql)?:\/\//),

    PORT: z.coerce.number().int().min(1).max(65535).default(3000),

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
        .optional()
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