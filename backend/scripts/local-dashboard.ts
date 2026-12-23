// Run from backend with tsx scripts/local-dashboard.ts <snapshot.json>.
// Both the dashboard and extension use the same local database. No Prisma or .env.
import { PGlite } from '@electric-sql/pglite';
import { RulesResponseSchema } from '@besafe/shared';
import express from 'express';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { seed } from '../prisma/data';
import { createAdminApi } from '../src/admin/routes';
import { registerDashboard } from '../src/dashboard';
import { registerExtensionRoutes } from '../src/extension';
import { registerReports } from '../src/reports';
import type { Query, Transaction } from '../src/admin/types';
import { errorHandler } from '../src/middleware/errorHandler';

const app = express();
const origin = 'http://127.0.0.1:5188';
let ready = false;
app.use((req, res, next) => {
    const source = req.headers.origin;
    const extension = /^chrome-extension:\/\/[a-p]{32}$/.test(source ?? '') &&
        ['/rules', '/events', '/reports'].includes(req.path);
    if (req.headers.host !== '127.0.0.1:5188' || (source && source !== origin && !extension)) {
        res.sendStatus(403);
    } else if (!ready) res.sendStatus(503);
    else next();
});

async function start() {
    const file = resolve(process.argv[2]);
    const dir = dirname(file);
    const db = new PGlite(resolve(dir, 'database'));
    await db.transaction(async tx => {
        const existing = await tx.query("SELECT to_regclass('public.rules') AS name");
        if ((existing.rows[0] as { name: string | null }).name) return;

        const migrations = resolve(__dirname, '../prisma/migrations');
        for (const entry of readdirSync(migrations, { withFileTypes: true })
            .filter(item => item.isDirectory()).map(item => item.name).sort()) {
            const sql = readFileSync(resolve(migrations, entry, 'migration.sql'), 'utf8');
            await tx.exec(sql.replace(/^BEGIN;\s*/i, '').replace(/COMMIT;\s*$/i, ''));
        }
        const snapshot = RulesResponseSchema.parse(JSON.parse(readFileSync(file, 'utf8')));
        const defaults = JSON.parse(readFileSync(resolve(__dirname, '../../docs/rules/seed-rules.json'), 'utf8'));
        const readers = new Map<string, unknown>(defaults.map((rule: typeof snapshot.items[number]) =>
            [rule.ruleId, rule.readerExplanationsByLanguage]));
        await seed((sql, params) => tx.query(sql, params), file);
        for (const rule of snapshot.items) {
            const reader = readers.get(rule.ruleId);
            if (!rule.readerExplanationsByLanguage && reader) {
                await tx.query('UPDATE rules SET "readerExplanationsByLanguage" = $1::jsonb WHERE "ruleId" = $2',
                    [JSON.stringify(reader), rule.ruleId]);
            }
        }
    });

    const query: Query = async (sql, params) => (await db.query(sql, params)).rows;
    const transaction: Transaction = work =>
        db.transaction(tx => work(async (sql, params) => (await tx.query(sql, params)).rows));
    const admin = createAdminApi({
        config: { ADMIN_PASSWORD: 'warnly-demo', SESSION_SECRET: randomBytes(32).toString('hex'), SESSION_TTL_HOURS: 8 },
        query, transaction, reloadRules: () => reloadRules()
    });
    admin.protect(app);
    app.use(express.json({ limit: '192kb' }));
    const { reloadRules } = registerExtensionRoutes(app, query);
    registerReports(app, transaction);
    admin.routes(app);
    app.get('/', (_req, res) => res.redirect('/app/rules'));
    if (!registerDashboard(app)) throw new Error('Build admin-ui first');
    app.use(errorHandler);
    ready = true;
    console.log(origin + '/app/rules');
}

// Reserve the loopback port before opening the single-process database.
app.listen(5188, '127.0.0.1', () => start().catch(error => {
    console.error(error);
    process.exit(1);
}));
