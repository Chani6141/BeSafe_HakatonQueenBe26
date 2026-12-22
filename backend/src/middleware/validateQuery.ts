import type { RequestHandler } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { ApiError } from './errorHandler';

// Express 5 makes req.query read-only, so the parsed (and defaulted) query is
// stored in res.locals.query instead. Read it with parsedQuery().
export function validateQuery(schema: ZodTypeAny): RequestHandler {
    return (req, res, next) => {
        const result = schema.safeParse(req.query);

        if (!result.success) {
            return next(new ApiError(400));
        }

        res.locals.query = result.data;

        next();
    };
}

export function parsedQuery<S extends ZodTypeAny>(
    res: { locals: Record<string, unknown> },
    schema: S
): z.output<S> {
    return res.locals.query as z.output<S>;
}
