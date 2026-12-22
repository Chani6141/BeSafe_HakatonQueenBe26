import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express, { type Express, type RequestHandler } from 'express';

// Serves the built admin dashboard (admin-ui/dist) under /app, from the same origin as the API.
// The API paths (/admin, /rules, /events, /reports, /health) are not touched: the dashboard lives
// only under /app, so its page paths (/app/rules, /app/reports) cannot collide with them.
export const DASHBOARD_PREFIX = '/app';

const DEFAULT_DIST = resolve(__dirname, '../../admin-ui/dist');

const pageHeaders: RequestHandler = (req, res, next) => {
    res.set({
        'X-Content-Type-Options': 'nosniff',
        // The dashboard is never meant to be shown inside another site's frame.
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'same-origin'
    });
    next();
};

// Returns false (and registers nothing) when there is no build: tests, local development and a
// server started before the dashboard was built keep working, and /app simply answers 404.
export function registerDashboard(app: Express, distDir = DEFAULT_DIST): boolean {
    const indexFile = resolve(distDir, 'index.html');
    if (!existsSync(indexFile)) return false;

    const router = express.Router();
    router.use(pageHeaders);

    // "/app" and "/app/" both reach "/" here; only the first one is redirected.
    router.get('/', (req, res, next) => {
        const [pathname, query] = req.originalUrl.split('?');
        if (pathname !== DASHBOARD_PREFIX) return next();
        res.redirect(302, `${DASHBOARD_PREFIX}/${query === undefined ? '' : `?${query}`}`);
    });

    router.use(express.static(distDir, {
        // A bad request (malformed %-escape, dot-file, outside the folder) falls through to the 404.
        fallthrough: true,
        dotfiles: 'ignore',
        setHeaders(res, file) {
            if (file === indexFile) {
                // The page names the current hashed files, so it must always be re-checked.
                res.set('Cache-Control', 'no-cache');
            } else if (/[\\/]assets[\\/]/.test(file)) {
                // Vite puts a content hash in these file names: they never change.
                res.set('Cache-Control', 'public, max-age=31536000, immutable');
            }
        }
    }));

    // Browser routes (/app/rules, /app/rules/rule_12, /app/reports) are not files: answer with the
    // page and let the router in the browser take over. A path that looks like a file (it has an
    // extension) or sits under /assets is a real miss, and must not be answered with HTML.
    router.get(/.*/, (req, res, next) => {
        if (req.path.startsWith('/assets/') || /\.[^/]*$/.test(req.path)) return next();
        res.set('Cache-Control', 'no-cache');
        res.sendFile(indexFile, error => {
            if (error) next();
        });
    });

    app.use(DASHBOARD_PREFIX, router);
    return true;
}
