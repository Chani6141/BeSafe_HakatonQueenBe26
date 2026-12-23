import type { RequestHandler } from 'express';

const methods = new Set(['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS', 'PUT']);
const routes = new Set([
    '/health',
    '/rules',
    '/analyze',
    '/events',
    '/reports',
    '/admin/session',
    '/admin/reports',
    '/admin/rules',
    '/admin/rules/:ruleId',
    '/admin/stats'
]);

function getLogLevel(statusCode: number | null) {
    if (statusCode === null) return 'WARN';
    if (statusCode >= 500) return 'ERROR';
    if (statusCode >= 400) return 'WARN';
    return 'INFO';
}

export const requestLogger: RequestHandler = (req, res, next) => {
    const start = performance.now();
    const method = methods.has(req.method) ? req.method : 'UNKNOWN_METHOD';

    // Close covers both completed responses and early disconnects.
    res.once('close', () => {
        const statusCode = res.writableFinished ? res.statusCode : null;
        // Only log recognized Express templates, never the incoming URL.
        const template: unknown = req.route?.path;
        const route = typeof template === 'string' && routes.has(template)
            ? template
            : 'UNKNOWN_ROUTE';

        console.log(JSON.stringify({
            timestamp: new Date().toISOString(),
            level: getLogLevel(statusCode),
            method,
            route,
            aiModel: res.locals.aiModel,
            aiProviderStatus: res.locals.aiProviderStatus,
            statusCode,
            durationMs: Math.round(performance.now() - start)
        }));
    });

    next();
};
