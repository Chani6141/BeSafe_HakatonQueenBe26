import express from 'express';
import cors from 'cors';
import { config } from './config';
import { checkDatabase, prisma } from './db';
import { registerExtensionRoutes } from './extension';
import { registerReports } from './reports';
import { registerDashboard } from './dashboard';
import { createAdminApi } from './admin/routes';
import { ApiError, errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';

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
const admin = createAdminApi({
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

export const { reloadRules } = registerExtensionRoutes(app, async (sql, params) =>
    prisma.$queryRawUnsafe<unknown[]>(sql, ...params)
);

registerReports(app, work => prisma.$transaction(tx =>
    work((sql, params) => tx.$queryRawUnsafe<unknown[]>(sql, ...params))
));

admin.routes(app);

// The built dashboard under /app (only when admin-ui/dist exists). Nothing above it changes.
registerDashboard(app);

app.use((req, res, next) => {
    next(new ApiError(404));
});

app.use(errorHandler);

export default app;
