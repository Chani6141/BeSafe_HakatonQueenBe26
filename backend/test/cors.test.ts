import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Express } from 'express';
import request from 'supertest';
import { adminSettings } from './helpers/adminSettings';

const dashboard = 'https://dashboard.example.com';
const extensionId = 'abcdefghijklmnopabcdefghijklmnop';
const extension = `chrome-extension://${extensionId}`;
const allowOrigin = 'Access-Control-Allow-Origin';
const allowCredentials = 'Access-Control-Allow-Credentials';

function loadApp(): Express {
    // Use the production CORS configuration without loading dotenv or Prisma.
    const config = require.resolve('../src/config');
    const db = require.resolve('../src/db');
    const app = require.resolve('../src/app');
    const saved = [config, db, app].map(path => [path, require.cache[path]] as const);

    try {
        require.cache[config] = {
            exports: { config: { DASHBOARD_ORIGIN: dashboard, EXTENSION_ID: extensionId, ...adminSettings } }
        } as NodeModule;
        require.cache[db] = { exports: { checkDatabase: async () => {} } } as NodeModule;
        delete require.cache[app];
        return require(app).default;
    } finally {
        for (const [path, previous] of saved) {
            if (previous) require.cache[path] = previous;
            else delete require.cache[path];
        }
    }
}

const app = loadApp();

test('The configured dashboard gets its exact origin and credentials support', async () => {
    await request(app).get('/health').set('Origin', dashboard)
        .expect(200).expect(allowOrigin, dashboard).expect(allowCredentials, 'true');
});

test('The configured Chrome extension gets its exact origin', async () => {
    await request(app).get('/health').set('Origin', extension)
        .expect(200).expect(allowOrigin, extension)
        .expect('Access-Control-Expose-Headers', 'ETag');
});

test('An unrelated website receives no CORS origin permission', async () => {
    const response = await request(app).get('/health')
        .set('Origin', 'https://unknown.example.com').expect(200);
    assert.equal(response.headers['access-control-allow-origin'], undefined);
});

test('A different Chrome extension receives no CORS origin permission', async () => {
    const response = await request(app).get('/health')
        .set('Origin', 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa').expect(200);
    assert.equal(response.headers['access-control-allow-origin'], undefined);
});

test('Dashboard preflight allows PATCH with Content-Type and credentials', async () => {
    await request(app).options('/admin/rules/rule_12')
        .set('Origin', dashboard)
        .set('Access-Control-Request-Method', 'PATCH')
        .set('Access-Control-Request-Headers', 'Content-Type')
        .expect(204)
        .expect(allowOrigin, dashboard)
        .expect(allowCredentials, 'true')
        .expect('Access-Control-Allow-Methods', /(?:^|,)\s*PATCH\s*(?:,|$)/)
        .expect('Access-Control-Allow-Headers', /(?:^|,)\s*Content-Type\s*(?:,|$)/i);
});

test('A health check without Origin succeeds without a CORS origin header', async () => {
    const response = await request(app).get('/health').expect(200, { status: 'ok' });
    assert.equal(response.headers['access-control-allow-origin'], undefined);
});
