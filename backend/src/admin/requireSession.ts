import type { RequestHandler } from 'express';
import { ApiError } from '../middleware/errorHandler';
import type { Sessions } from './session';

// 401 UNAUTHENTICATED when the session cookie is missing, altered or expired.
export function requireSession(sessions: Sessions): RequestHandler {
    return (req, res, next) => {
        if (!sessions.isValid(req.headers.cookie)) {
            return next(new ApiError(401));
        }

        next();
    };
}
