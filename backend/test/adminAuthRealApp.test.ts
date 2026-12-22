import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { adminSettings, testPassword } from './helpers/adminSettings';

// The real src/app.ts with its real middleware order (including the JSON body parser), without
// environment files or a database: nothing here needs the database.
const dashboard = 'https://dashboard.example.com';

function loadApp(): Express {
    const config = require.resolve('../src/config');
    const db = require.resolve('../src/db');
    const app = require.resolve('../src/app');
    const saved = [config, db, app].map(path => [path, require.cache[path]] as const);

    try {
        require.cache[config] = {
            exports: { config: { DASHBOARD_ORIGIN: dashboard, TRUST_PROXY: 0, ...adminSettings } }
        } as NodeModule;
        require.cache[db] = { exports: { checkDatabase: async () => {}, prisma: {} } } as NodeModule;
        delete require.cache[app];
        return require(app).default;
    } finally {
        for (const [path, previous] of saved) {
            if (previous) require.cache[path] = previous;
            else delete require.cache[path];
        }
    }
}

const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } };
const invalid = { error: { code: 'INVALID_INPUT', message: 'Invalid request.' } };
const app = loadApp();

async function signIn(): Promise<string> {
    const response = await request(app).post('/admin/session').send({ password: testPassword }).expect(204);
    return String(response.headers['set-cookie'][0]).split(';')[0];
}

test('Broken or oversized JSON without a session gets 401 from the real app, never the parser\'s 400', async () => {
    for (const body of ['{broken', '{"password": ', 'x'.repeat(200 * 1024), '[1,2', '']) {
        for (const [method, path] of [['patch', '/admin/rules/rule_12'], ['post', '/admin/reports'], ['put', '/admin/nope'], ['delete', '/admin/session']] as const) {
            const response = await request(app)[method](path).set('Content-Type', 'application/json').send(body).expect(401);
            assert.deepEqual(response.body, unauthenticated);
            assert.equal(response.headers['cache-control'], 'no-store');
        }
    }
});

test('Sign-in itself still goes through the JSON parser: broken JSON is 400', async () => {
    await request(app).post('/admin/session').set('Content-Type', 'application/json').send('{broken').expect(400, invalid);
    await request(app).post('/admin/session').send({ password: '' }).expect(400, invalid);
});

test('With a valid session the parser still runs afterwards: broken JSON is 400, unknown admin paths are 404', async () => {
    const cookie = await signIn();
    await request(app).delete('/admin/session').set('Cookie', cookie)
        .set('Content-Type', 'application/json').send('{broken').expect(400, invalid);
    const missing = await request(app).get('/admin/nope').set('Cookie', cookie).expect(404);
    assert.equal(missing.headers['cache-control'], 'no-store');
    await request(app).delete('/admin/session').set('Cookie', cookie).expect(204);
});

test('Unknown admin paths and look-alike prefixes behave as designed in the real app', async () => {
    await request(app).get('/admin/nope').expect(401, unauthenticated);
    await request(app).get('/admin').expect(401, unauthenticated);
    await request(app).get('/administrator').expect(404);
});

test('CORS preflight for the dashboard needs no cookie and is answered before authentication', async () => {
    await request(app).options('/admin/rules/rule_12')
        .set('Origin', dashboard)
        .set('Access-Control-Request-Method', 'PATCH')
        .set('Access-Control-Request-Headers', 'Content-Type')
        .expect(204)
        .expect('Access-Control-Allow-Origin', dashboard)
        .expect('Access-Control-Allow-Credentials', 'true');
});

test('A refused admin request is still answered with the dashboard CORS headers so the browser can read the 401', async () => {
    const response = await request(app).get('/admin/rules').set('Origin', dashboard).expect(401);
    assert.equal(response.headers['access-control-allow-origin'], dashboard);
    assert.equal(response.headers['access-control-allow-credentials'], 'true');
});

test('The health check and the CORS rules of public routes do not need a session', async () => {
    await request(app).get('/health').expect(200, { status: 'ok' });
});

test('The real app serves the dashboard under /app only when a build exists, and nothing else changes', async () => {
    const built = existsSync(resolve(__dirname, '../../admin-ui/dist/index.html'));
    const page = await request(app).get('/app/rules');
    if (built) {
        assert.equal(page.status, 200);
        assert.match(page.headers['content-type'], /text\/html/);
    } else {
        assert.equal(page.status, 404);
    }
    // Either way /admin stays behind the gate and other methods on /app are not the page.
    assert.deepEqual((await request(app).get('/admin/rules').expect(401)).body, unauthenticated);
    assert.deepEqual((await request(app).get('/admin/app/rules').expect(401)).body, unauthenticated);
    assert.equal((await request(app).post('/app/rules').send({})).status, 404);
});
