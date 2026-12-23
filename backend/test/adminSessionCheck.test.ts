import { strict as assert } from 'node:assert';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { createAdminTestApp } from './helpers/adminApp';
import { testPassword } from './helpers/adminSettings';

// GET /admin/session: "is this browser still signed in?" 204 or 401, nothing else.
const started = Date.parse('2026-12-21T10:00:00Z');
let clock = started;
let t: Awaited<ReturnType<typeof createAdminTestApp>>;

before(async () => {
    t = await createAdminTestApp({ now: () => clock, trustProxy: 1 });
});
after(() => t.close());

const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } };
let nextClient = 0;

async function signIn(): Promise<string> {
    const response = await request(t.app).post('/admin/session')
        .set('X-Forwarded-For', `198.51.100.${++nextClient}`).send({ password: testPassword }).expect(204);
    return String(response.headers['set-cookie'][0]).split(';')[0];
}
const check = (cookie?: string) => {
    const req = request(t.app).get('/admin/session');
    return cookie === undefined ? req : req.set('Cookie', cookie);
};

test('A valid session answers 204 with no body, no-store, and no cookie (nothing is created or renewed)', async () => {
    clock = started;
    const cookie = await signIn();
    const response = await check(cookie).expect(204);
    assert.equal(response.text, '');
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(response.headers['set-cookie'], undefined);
});

test('Checking again later does not extend the session: it still ends when it was going to', async () => {
    clock = started;
    const cookie = await signIn();
    clock = started + 7 * 3600 * 1000;
    await check(cookie).expect(204);
    clock = started + 8 * 3600 * 1000;
    const response = await check(cookie).expect(401);
    assert.deepEqual(response.body, unauthenticated);
    assert.equal(response.headers['set-cookie'], undefined);
});

test('No cookie, a tampered cookie and an expired cookie are all the same 401 envelope', async () => {
    clock = started;
    const cookie = await signIn();
    const [name, value] = cookie.split('=');
    const tampered = `${name}=${value.slice(0, -2)}${value.endsWith('aa') ? 'bb' : 'aa'}`;
    for (const sent of [undefined, 'besafe_session=', 'besafe_session=garbage', tampered, 'other=1']) {
        const response = await check(sent).expect(401);
        assert.deepEqual(response.body, unauthenticated);
        assert.equal(response.headers['cache-control'], 'no-store');
        assert.equal(response.headers['set-cookie'], undefined);
    }
    clock = started + 9 * 3600 * 1000;
    await check(cookie).expect(401, unauthenticated);
});

test('After signing out, the cookie the browser dropped is refused, and a check never signs anyone in', async () => {
    clock = started;
    const cookie = await signIn();
    const out = await request(t.app).delete('/admin/session').set('Cookie', cookie).expect(204);
    assert.match(String(out.headers['set-cookie']), /Max-Age=0|Expires=Thu, 01 Jan 1970/);
    await check().expect(401, unauthenticated);
});

test('Checking is not a sign-in attempt: it is never counted or locked by the sign-in limiter', async () => {
    clock = started;
    const ip = '198.51.100.200';
    for (let i = 0; i < 12; i++) {
        await request(t.app).get('/admin/session').set('X-Forwarded-For', ip).expect(401);
    }
    await request(t.app).post('/admin/session').set('X-Forwarded-For', ip).send({ password: testPassword }).expect(204);
});

test('Only GET reads the session; other methods on /admin/session keep their meaning', async () => {
    clock = started;
    const cookie = await signIn();
    await request(t.app).put('/admin/session').set('Cookie', cookie).expect(404);
    await request(t.app).patch('/admin/session').set('Cookie', cookie).expect(404);
    await request(t.app).get('/admin/session/extra').set('Cookie', cookie).expect(404);
});
