import express from 'express';
import cors from 'cors';
import { config } from './config';
import { checkDatabase, prisma } from './db';
import { registerExtensionRoutes } from './extension';
import { lunaModerator } from './ai/luna';
import { openAIModerator } from './ai/openai';
import { localClassifier } from './ai/localClassifier';
import { registerAnalysis } from './ai/routes';
import { registerReports } from './reports';
import { registerDashboard } from './dashboard';
import { createAdminApi } from './admin/routes';
import { ApiError, errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';

import { registerWatchlist } from './watchlist';

const app = express();

// Behind a hosting proxy the client address is only correct if we say how many proxies to trust.
if (config.TRUST_PROXY) {
    app.set('trust proxy', config.TRUST_PROXY);
}

const allowedOrigins = [
    config.DASHBOARD_ORIGIN
];

if (config.EXTENSION_ID) {
    allowedOrigins.push(
        `chrome-extension://${config.EXTENSION_ID}`
    );
}

app.use(requestLogger);

app.use(cors({
    origin: allowedOrigins,
    exposedHeaders: ['ETag'],
    credentials: true
}));

// Admin authentication runs here, BEFORE the body parser: a request without a valid session is
// answered 401 before its body is read, so malformed or oversized JSON cannot get a 400 first.
const enabled = process.env.WATCHLIST_ENABLED === 'true';
const demoReview = enabled && process.env.WATCHLIST_AUTO_GRANT_REVIEW === 'true';
const admin = createAdminApi({
    demoReview,
    config,
    query: (sql, params) => prisma.$queryRawUnsafe<unknown[]>(sql, ...params),
    transaction: work => prisma.$transaction(tx =>
        work((sql, params) => tx.$queryRawUnsafe<unknown[]>(sql, ...params))
    ),
    reloadRules: () => reloadRules()
});
admin.protect(app);

app.use(express.json({ limit: '192kb' }));

app.get('/health', async (req, res) => {
    await checkDatabase();

    res.status(200).json({
        status: 'ok'
    });
});

const { reloadRules, getRules } = registerExtensionRoutes(app, async (sql, params) =>
    prisma.$queryRawUnsafe<unknown[]>(sql, ...params)
);
export { reloadRules };

const analyze = registerAnalysis(app, {
    getRules,
    model: config.AI_MODEL,
    classify: config.LOCAL_MODEL_ENABLED ? localClassifier : undefined,
    moderate: config.AI_ENABLED && config.OPENAI_API_KEY ?
        (config.AI_MODEL === 'gpt-6-luna' ? lunaModerator : openAIModerator)(config.OPENAI_API_KEY) : undefined,
    timeoutMs: config.AI_TIMEOUT_MS,
    cacheTtlMs: config.AI_CACHE_TTL_SECONDS * 1000,
    escalationThreshold: config.AI_ESCALATION_THRESHOLD,
    requestsPerMinute: config.AI_REQUESTS_PER_MINUTE,
    callsPerMinute: config.AI_CALLS_PER_MINUTE
});

registerReports(app, work => prisma.$transaction(tx =>
    work((sql, params) => tx.$queryRawUnsafe<unknown[]>(sql, ...params))
));

admin.routes(app);


registerWatchlist(app, {
    enabled, demoReview,
    secret: config.SESSION_SECRET,
    query: (sql, params) => prisma.$queryRawUnsafe<unknown[]>(sql, ...params),
    transaction: work => prisma.$transaction(tx =>
        work((sql, params) => tx.$queryRawUnsafe<unknown[]>(sql, ...params))
    ),
    async analyze(input) {
        const rules = await getRules();
        const verdict = await analyze(input, rules, true);
        return (await getRules()).rulesVersion === rules.rulesVersion
            ? verdict : { detection: null, confidence: 0 };
    }
});

// The built dashboard under /app (only when admin-ui/dist exists). Nothing above it changes.
registerDashboard(app);

app.use((req, res, next) => {
    next(new ApiError(404));
});

app.use(errorHandler);

export default app;
