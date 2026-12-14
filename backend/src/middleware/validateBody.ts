import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { ApiError } from './errorHandler';

export function validateBody(
    schema: ZodTypeAny
): RequestHandler {
    return (req, res, next) => {
        const result = schema.safeParse(req.body);

        if (!result.success) {
            return next(new ApiError(400));
        }

        req.body = result.data;

        next();
    };
}