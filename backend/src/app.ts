import express from 'express';
import cors from 'cors';
import { config } from './config';
import { checkDatabase } from './db';
import { ApiError, errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';

const app = express();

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
    credentials: true
}));

app.use(express.json({ limit: '192kb' }));

app.get('/health', async (req, res) => {
    await checkDatabase();

    res.status(200).json({
        status: 'ok'
    });
});

app.use((req, res, next) => {
    next(new ApiError(404));
});

app.use(errorHandler);

export default app;
