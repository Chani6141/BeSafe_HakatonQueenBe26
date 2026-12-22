import type { RequestHandler } from 'express';

// Admin answers hold rules, reports and session state. Never let a browser or
// proxy keep them, including error answers (the header is set before any route).
export const noStore: RequestHandler = (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
};
