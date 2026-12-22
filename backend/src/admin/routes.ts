import type { Express, RequestHandler, Response } from 'express';
import { AdminLoginRequestSchema } from '@besafe/shared';
import { validateBody } from '../middleware/validateBody';
import { ApiError } from '../middleware/errorHandler';
import { clientKey, createLoginLimiter } from './loginLimiter';
import { noStore } from './noStore';
import { createPasswordCheck } from './password';
import { registerAdminRules } from './rules';
import { registerAdminReports } from './reportList';
import { requireSession } from './requireSession';
import { createSessions } from './session';
import { registerAdminStats } from './stats';
import type { AdminDeps } from './types';

// The admin API (/admin/*), in two steps because order matters:
//   1. protect(app) goes BEFORE the JSON body parser. From then on nothing under /admin
//      is read, validated or answered (not even a 404) without a valid session, except sign-in.
//   2. routes(app) goes after it and holds the routes themselves.
export function createAdminApi(deps: AdminDeps) {
    const { config } = deps;
    const passwordMatches = createPasswordCheck(config.ADMIN_PASSWORD);
    const sessions = createSessions({
        secret: config.SESSION_SECRET,
        ttlSeconds: config.SESSION_TTL_HOURS * 3600,
        now: deps.now ?? Date.now
    });

    const limiter = createLoginLimiter({ now: deps.now ?? Date.now });
    // req.ip is the socket address unless TRUST_PROXY says how many proxies to believe, so
    // a forged X-Forwarded-For (or similar) header cannot pick which address gets counted.
    const keyOf = (req: { ip?: string }) => clientKey(req.ip);
    // Same 401 as a wrong password (the contract has no 429), plus how long to wait.
    const refuse = (res: Response, seconds: number) => {
        res.set('Retry-After', String(seconds));
        return new ApiError(401);
    };

    // Runs in the gate, before the body is read or parsed: a refused address learns nothing about
    // the password, and malformed or oversized JSON cannot get a 400 instead of the refusal.
    const loginGuard: RequestHandler = (req, res, next) => {
        const wait = limiter.check(keyOf(req));
        next(wait ? refuse(res, wait) : undefined);
    };

    // Every /admin and /admin/* request needs a valid session, except POST /admin/session,
    // which only has to pass the sign-in lock. This is the default for anything registered under /admin later: a new route is
    // protected without having to remember to add the check.
    const needSession = requireSession(sessions);
    const gate: RequestHandler = (req, res, next) =>
        req.method === 'POST' && req.path === '/session' ? loginGuard(req, res, next) : needSession(req, res, next);

    function protect(app: Express) {
        // Mounted like the routes (same path matching), so no /admin route can be reached around it.
        app.use('/admin', noStore, gate);
    }

    // Sign in. Wrong or missing password: 401 or 400, never a hint about which part was wrong.
    // Only wrong passwords count as failures; malformed bodies (400) do not.
    function routes(app: Express) {
        app.post('/admin/session', validateBody(AdminLoginRequestSchema), (req, res) => {
            const key = keyOf(req);

            if (!passwordMatches(req.body.password)) {
                const wait = limiter.fail(key);
                throw wait ? refuse(res, wait) : new ApiError(401);
            }

            limiter.succeed(key);
            res.set('Set-Cookie', sessions.issue()).status(204).end();
        });

        // Is the browser still signed in? The gate has already checked the cookie, so reaching this
        // point means yes. It reads nothing and sets nothing: the session is neither created nor renewed.
        app.get('/admin/session', (_req, res) => {
            res.status(204).end();
        });

        // Sign out. The gate has already checked the session; the browser is told to drop the cookie.
        app.delete('/admin/session', (req, res) => {
            res.set('Set-Cookie', sessions.clear()).status(204).end();
        });

        registerAdminRules(app, deps);
        registerAdminReports(app, deps);
        registerAdminStats(app, deps);
    }

    return { protect, routes };
}
