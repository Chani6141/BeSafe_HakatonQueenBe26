import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import { seed } from '../../prisma/data';
import { createAdminApi } from '../../src/admin/routes';
import type { Query, Transaction } from '../../src/admin/types';
import { registerExtensionRoutes } from '../../src/extension';
import { registerReports } from '../../src/reports';
import { ApiError, errorHandler } from '../../src/middleware/errorHandler';
import { requestLogger } from '../../src/middleware/requestLogger';
import { adminSettings } from './adminSettings';

// A real PostgreSQL (PGlite, in memory) with the real migrations and the
// placeholder rules, behind the same routes the server registers. No network,
// no Supabase, no production data.
export async function createAdminTestApp(options: {
    now?: () => number;
    trustProxy?: number;
    // Extra routes registered right after the real admin routes (tests use them as probes).
    extraRoutes?: (app: express.Express) => void;
} = {}) {
    const db = new PGlite();
    const dir = resolve(__dirname, '../../prisma/migrations');
    for (const migration of readdirSync(dir, { withFileTypes: true }).filter(entry => entry.isDirectory())) {
        await db.exec(readFileSync(resolve(dir, migration.name, 'migration.sql'), 'utf8'));
    }
    await seed((sql, params) => db.query(sql, params), 'missing-fixture.json');

    // Every statement the app runs, in order, so tests can check what was (and was not) executed.
    const statements: string[] = [];
    const query: Query = async (sql, params) => {
        statements.push(sql);
        return (await db.query(sql, params)).rows;
    };
    const transaction: Transaction = work => db.transaction(tx => work(async (sql, params) => {
        statements.push(sql);
        return (await tx.query(sql, params)).rows;
    }));
    // Lets a test make the rules-cache reload fail, as if the database were unreachable for a moment.
    const controls = { failRulesRead: false };
    const extensionQuery: Query = async (sql, params) => {
        if (controls.failRulesRead && sql.includes('FROM rules_version')) throw new Error('simulated outage');
        return query(sql, params);
    };

    const app = express();
    if (options.trustProxy) app.set('trust proxy', options.trustProxy);
    // Same order as src/app.ts: logger, admin authentication, body parser, routes.
    app.use(requestLogger);
    const admin = createAdminApi({
        config: adminSettings, now: options.now, query, transaction, reloadRules: () => reloadRules()
    });
    admin.protect(app);
    app.use(express.json({ limit: '192kb' }));
    const { reloadRules } = registerExtensionRoutes(app, extensionQuery);
    // The real report route, so tests can create reports the way the extension does.
    registerReports(app, work => db.transaction(tx => work(async (sql, params) => (await tx.query(sql, params)).rows)));
    admin.routes(app);
    options.extraRoutes?.(app);
    app.use((req, res, next) => next(new ApiError(404)));
    app.use(errorHandler);

    return { app, db, query, transaction, reloadRules, statements, controls, close: () => db.close() };
}
