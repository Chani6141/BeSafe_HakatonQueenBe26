import { strict as assert } from 'node:assert';
import { mock, test } from 'node:test';
import type { Express } from 'express';
import request from 'supertest';
import { InternalErrorSchema } from '@besafe/shared';
import { adminSettings } from './helpers/adminSettings';

function loadApp(checkDatabase: () => Promise<void>): Express {
    // Load the real route without loading environment files or starting Prisma.
    const config = require.resolve('../src/config');
    const db = require.resolve('../src/db');
    const app = require.resolve('../src/app');
    const saved = [config, db, app].map(path => [path, require.cache[path]] as const);

    try {
        require.cache[config] = { exports: { config: { DASHBOARD_ORIGIN: 'https://example.test', ...adminSettings } } } as NodeModule;
        require.cache[db] = { exports: { checkDatabase } } as NodeModule;
        delete require.cache[app];
        return require(app).default;
    } finally {
        for (const [path, previous] of saved) {
            if (previous) require.cache[path] = previous;
            else delete require.cache[path];
        }
    }
}

test('GET /health returns 200 when the database check succeeds', async () => {
    const checkDatabase = mock.fn(async () => {});
    await request(loadApp(checkDatabase))
        .get('/health')
        .expect(200, { status: 'ok' });

    assert.equal(checkDatabase.mock.callCount(), 1);
});

test('GET /health returns 500 without exposing database failure details', async () => {
    const checkDatabase = mock.fn(async () => {
        throw new Error('Simulated database connection failure');
    });
    const response = await request(loadApp(checkDatabase))
        .get('/health')
        .expect(500);

    assert.equal(checkDatabase.mock.callCount(), 1);
    InternalErrorSchema.parse(response.body);
});
