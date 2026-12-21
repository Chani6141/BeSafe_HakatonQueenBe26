import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import type { Express } from 'express';
import request from 'supertest';
import { adminSettings, testPassword } from './helpers/adminSettings';

// The real app, wired exactly as in production (including TRUST_PROXY), without
// environment files or a database. Sign-in never touches the database.
function loadApp(trustProxy: number): Express {
    const config = require.resolve('../src/config');
    const db = require.resolve('../src/db');
    const app = require.resolve('../src/app');
    const saved = [config, db, app].map(path => [path, require.cache[path]] as const);

    try {
        require.cache[config] = {
            exports: { config: { DASHBOARD_ORIGIN: 'https://dashboard.example.com', TRUST_PROXY: trustProxy, ...adminSettings } }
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

const wrong = (app: Express, headers: Record<string, string> = {}) =>
    request(app).post('/admin/session').set(headers).send({ password: 'wrong-synthetic-password' });

async function failFiveTimes(app: Express, headerFor: (i: number) => Record<string, string>) {
    for (let i = 0; i < 5; i++) await wrong(app, headerFor(i)).expect(401);
}

test('Without a trusted proxy, forged forwarding headers cannot pick a fresh address', async () => {
    const app = loadApp(0);
    await failFiveTimes(app, i => ({
        'X-Forwarded-For': `203.0.113.${i + 1}`, 'X-Real-IP': `203.0.113.${i + 50}`, Forwarded: `for=203.0.113.${i + 100}`
    }));
    const refused = await wrong(app, { 'X-Forwarded-For': '198.51.100.99', 'X-Real-IP': '198.51.100.98' }).expect(401);
    assert.ok(refused.headers['retry-after']);
    const right = await request(app).post('/admin/session')
        .set('X-Forwarded-For', '198.51.100.77').send({ password: testPassword }).expect(401);
    assert.ok(right.headers['retry-after']);
});

test('With one trusted proxy, only the address the proxy added counts; forged earlier entries do not', async () => {
    const app = loadApp(1);
    // The proxy always appends the real client last. The client forges whatever it likes before it.
    await failFiveTimes(app, i => ({ 'X-Forwarded-For': `10.0.0.${i + 1}, 8.8.${i}.${i}, 203.0.113.9` }));
    const sameClient = await wrong(app, { 'X-Forwarded-For': '1.2.3.4, 203.0.113.9' }).expect(401);
    assert.ok(sameClient.headers['retry-after']);
    // Another real client behind the same proxy is independent.
    const other = await request(app).post('/admin/session')
        .set('X-Forwarded-For', '1.2.3.4, 203.0.113.10').send({ password: testPassword }).expect(204);
    assert.match(String(other.headers['set-cookie']), /^besafe_session=/);
});

test('With one trusted proxy and no forwarding header, the connection itself is counted', async () => {
    const app = loadApp(1);
    await failFiveTimes(app, () => ({}));
    const refused = await wrong(app).expect(401);
    assert.ok(refused.headers['retry-after']);
});

test('An IPv6 client cannot rotate addresses inside its /64 to dodge the limit', async () => {
    const app = loadApp(1);
    await failFiveTimes(app, i => ({ 'X-Forwarded-For': `2001:db8:abcd:12::${i + 1}` }));
    const refused = await wrong(app, { 'X-Forwarded-For': '2001:db8:abcd:12:ffff::7' }).expect(401);
    assert.ok(refused.headers['retry-after']);
    await wrong(app, { 'X-Forwarded-For': '2001:db8:abcd:13::1' }).expect(401).then(r =>
        assert.equal(r.headers['retry-after'], undefined));
});
