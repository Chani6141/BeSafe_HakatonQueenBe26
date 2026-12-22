import { strict as assert } from 'node:assert';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';
import type { Express } from 'express';
import request from 'supertest';
import { AdminRuleUpdateSchema } from '@besafe/shared';
import { z } from 'zod';
import { validateBody } from '../src/middleware/validateBody';
import { parsedQuery, validateQuery } from '../src/middleware/validateQuery';
import { createAdminTestApp } from './helpers/adminApp';
import { testPassword, testSecret } from './helpers/adminSettings';

// The admin routes of later phases do not exist yet. These probes stand in for them: routes registered
// under /admin right after the real ones, with body and query validation like the real ones will have.
const querySchema = z.object({ limit: z.string().regex(/^\d+$/) }).strict();
function probes(app: Express) {
    app.get('/admin/probe', (req, res) => res.json({ ok: true }));
    app.post('/admin/probe', (req, res) => res.status(201).json({ ok: true }));
    app.patch('/admin/probe/:id', validateBody(AdminRuleUpdateSchema), (req, res) => res.json({ ok: true }));
    app.get('/admin/probe-query', validateQuery(querySchema), (req, res) => res.json(parsedQuery(res, querySchema)));
    app.delete('/admin/probe', (req, res) => res.status(204).end());
}

const started = Date.parse('2026-12-21T10:00:00Z');
let clock = started;
let t: Awaited<ReturnType<typeof createAdminTestApp>>;

before(async () => {
    t = await createAdminTestApp({ now: () => clock, trustProxy: 1, extraRoutes: probes });
});
after(() => t.close());

const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } };
const notFound = { error: { code: 'NOT_FOUND', message: 'Rule not found.' } };
const methods = ['get', 'post', 'put', 'patch', 'delete'] as const;
let nextClient = 0;
const freshIp = () => `203.0.113.${++nextClient}`;

async function session(): Promise<string> {
    clock = started;
    const response = await request(t.app).post('/admin/session')
        .set('X-Forwarded-For', freshIp()).send({ password: testPassword }).expect(204);
    return String(response.headers['set-cookie'][0]).split(';')[0];
}
const call = (method: (typeof methods)[number] | 'head', path: string, cookie?: string) => {
    const req = request(t.app)[method](path);
    return cookie === undefined ? req : req.set('Cookie', cookie);
};
function assertRefused(response: request.Response) {
    assert.equal(response.status, 401);
    if (response.body && Object.keys(response.body).length) assert.deepEqual(response.body, unauthenticated);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(response.headers['set-cookie'], undefined);
}

const adminPaths = [
    '/admin', '/admin/', '/admin/probe', '/admin/probe/x', '/admin/probe-query', '/admin/rules', '/admin/rules/rule_12',
    '/admin/reports', '/admin/stats', '/admin/nope', '/admin/nope/deeper/still', '/admin/session/', '/admin/session/extra',
    '/admin/sessions', '/ADMIN/rules', '/Admin/Session', '/admin/%2e%2e/rules'
];

test('Without a session every method on every /admin path is refused with 401, even paths that do not exist', async () => {
    for (const path of adminPaths) {
        for (const method of methods) assertRefused(await call(method, path));
        assert.equal((await call('head', path)).status, 401);
    }
});

test('Sign-in is the only exception, and only as POST exactly /admin/session', async () => {
    // Wrong methods on the session path
    for (const method of ['get', 'put', 'patch'] as const) assertRefused(await call(method, '/admin/session'));
    // Look-alike paths for POST
    for (const path of ['/admin/session/', '/admin/session/extra', '/admin/sessions', '/Admin/Session', '/admin//session']) {
        assertRefused(await request(t.app).post(path).set('X-Forwarded-For', freshIp()).send({ password: testPassword }));
    }
    // The real sign-in still works, with a query string too.
    const ip = freshIp();
    await request(t.app).post('/admin/session?x=1').set('X-Forwarded-For', ip).send({ password: testPassword }).expect(204);
    await request(t.app).post('/admin/session').set('X-Forwarded-For', ip).send({ password: 'wrong' }).expect(401, unauthenticated);
    await request(t.app).post('/admin/session').set('X-Forwarded-For', ip).send({}).expect(400);
});

test('A valid session opens the routes; unknown admin paths then answer 404 (the route-level 404)', async () => {
    const cookie = await session();
    await call('get', '/admin/probe', cookie).expect(200, { ok: true });
    await call('post', '/admin/probe', cookie).expect(201);
    await call('delete', '/admin/probe', cookie).expect(204);
    for (const path of ['/admin/nope', '/admin/nope/deeper', '/admin/session/extra']) {
        const response = await call('get', path, cookie).expect(404);
        assert.deepEqual(response.body, notFound);
        assert.equal(response.headers['cache-control'], 'no-store');
    }
});

test('Authentication runs before validation: invalid requests without a session get 401, not 400', async () => {
    const badBodies: [string, string][] = [
        ['application/json', '{"active": "yes"}'], ['application/json', '{}'], ['application/json', '{broken'],
        ['application/json', '[]'], ['application/json', 'x'.repeat(200 * 1024)], ['text/plain', 'hello']
    ];
    for (const [type, body] of badBodies) {
        assertRefused(await request(t.app).patch('/admin/probe/rule_12').set('Content-Type', type).send(body));
    }
    for (const query of ['limit=abc', 'other=1', 'limit=1&limit=2', '']) {
        assertRefused(await request(t.app).get(`/admin/probe-query?${query}`));
    }
});

test('With a valid session the same invalid requests do reach validation and answer 400', async () => {
    const cookie = await session();
    const bad = (type: string, body: string) =>
        request(t.app).patch('/admin/probe/rule_12').set('Cookie', cookie).set('Content-Type', type).send(body);
    await bad('application/json', '{"active": "yes"}').expect(400);
    await bad('application/json', '{broken').expect(400);
    await bad('application/json', 'x'.repeat(200 * 1024)).expect(400);
    await bad('application/json', '{"active": false}').expect(200);
    await call('get', '/admin/probe-query?limit=abc', cookie).expect(400);
    await call('get', '/admin/probe-query?limit=7', cookie).expect(200, { limit: '7' });
});

test('Missing, empty, garbled, tampered, foreign and expired sessions all give 401 UNAUTHENTICATED', async () => {
    const good = (await session()).split('=')[1];
    const [version, expires, signature] = good.split('.');
    const forge = (secret: string, seconds = started / 1000 + 3600) =>
        `besafe_session=v1.${seconds}.${crypto.createHmac('sha256', secret)
            .update(`besafe-admin-session:v1.${seconds}`).digest('base64url')}`;
    clock = started;
    const refused = [
        undefined, '', 'besafe_session=', 'besafe_session=abc', `other=${good}`, `besafe_session=${good}x`,
        `besafe_session=${version}.${Number(expires) + 99999}.${signature}`,
        `besafe_session=${version}.${expires}.${signature.replace(/.$/, c => (c === 'A' ? 'B' : 'A'))}`,
        forge('another-secret-that-is-long-enough!!'), `besafe_session=${good}; besafe_session=${good}`
    ];
    for (const cookie of refused) assertRefused(await call('get', '/admin/probe', cookie));
    await call('get', '/admin/probe', forge(testSecret)).expect(200);
});

test('An expired session is refused on every route, and the last valid second still works', async () => {
    const cookie = await session();
    clock = started + 8 * 3600 * 1000 - 1000;
    await call('get', '/admin/probe', cookie).expect(200);
    clock = started + 8 * 3600 * 1000;
    for (const path of ['/admin/probe', '/admin/nope', '/admin/probe-query?limit=abc']) {
        assertRefused(await call('get', path, cookie));
    }
    assertRefused(await call('delete', '/admin/session', cookie));
    clock = started;
});

test('Sign-out still works with a session, and refuses a missing one', async () => {
    const cookie = await session();
    const response = await call('delete', '/admin/session', cookie).expect(204);
    assert.match(String(response.headers['set-cookie']), /^besafe_session=; Max-Age=0;/);
    assert.equal(response.headers['cache-control'], 'no-store');
    assertRefused(await call('delete', '/admin/session'));
});

test('Refused requests do not count against the sign-in limit', async () => {
    const ip = freshIp();
    for (let i = 0; i < 20; i++) await request(t.app).get('/admin/probe').set('X-Forwarded-For', ip).expect(401);
    await request(t.app).post('/admin/session').set('X-Forwarded-For', ip).send({ password: testPassword }).expect(204);
});

test('Paths that only start like /admin are not part of the admin area', async () => {
    for (const path of ['/administrator', '/admin-x', '/adminx', '/admin.json', '//admin/probe', '/%61dmin/probe']) {
        const response = await call('get', path).expect(404);
        assert.deepEqual(response.body, notFound);
        assert.notEqual(response.headers['cache-control'], 'no-store');
    }
});

test('The public extension endpoints work without any cookie and keep their own rules', async () => {
    const rules = await request(t.app).get('/rules').expect(200);
    assert.ok(rules.headers.etag);
    assert.notEqual(rules.headers['cache-control'], 'no-store');
    await request(t.app).get('/rules').set('If-None-Match', rules.headers.etag).expect(304);
    const event = { eventId: 'evt_boundary', source: 'comment', language: 'en', matchedRuleIds: ['demo_z'] };
    await request(t.app).post('/events').send(event).expect(204);
    // The JSON parser and validation still apply to them.
    await request(t.app).post('/events').send({ ...event, extra: 1 }).expect(400);
    await request(t.app).post('/events').set('Content-Type', 'application/json').send('{broken').expect(400);
    // A stray session cookie changes nothing for them.
    await request(t.app).get('/rules').set('Cookie', 'besafe_session=garbage').expect(200);
});
