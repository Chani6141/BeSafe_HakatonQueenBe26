import { strict as assert } from 'node:assert';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { createAdminTestApp } from './helpers/adminApp';
import { testPassword } from './helpers/adminSettings';

const started = Date.parse('2026-12-21T10:00:00Z');
let clock = started;
let t: Awaited<ReturnType<typeof createAdminTestApp>>;

before(async () => {
    clock = started;
    t = await createAdminTestApp({ now: () => clock, trustProxy: 1 });
});
after(() => t.close());

const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } };
const invalid = { error: { code: 'INVALID_INPUT', message: 'Invalid request.' } };
const signIn = (ip: string, password: unknown) =>
    request(t.app).post('/admin/session').set('X-Forwarded-For', ip).send({ password });
const wrong = (ip: string) => signIn(ip, 'wrong-synthetic-password');
const right = (ip: string) => signIn(ip, testPassword);
const retryAfter = (response: request.Response) => response.headers['retry-after'];

async function lock(ip: string) {
    for (let i = 0; i < 4; i++) {
        const response = await wrong(ip).expect(401);
        assert.equal(retryAfter(response), undefined);
    }
    const fifth = await wrong(ip).expect(401);
    assert.equal(retryAfter(fifth), '900');
}

test('Four wrong passwords answer a plain 401; the fifth also says how long to wait', async () => {
    clock = started;
    await lock('192.0.2.10');
});

test('A locked address is refused with the same 401 envelope plus Retry-After, never 429', async () => {
    clock = started;
    const response = await wrong('192.0.2.10').expect(401);
    assert.deepEqual(response.body, unauthenticated);
    assert.equal(retryAfter(response), '900');
    assert.equal(response.headers['set-cookie'], undefined);
    assert.equal(response.headers['cache-control'], 'no-store');
});

test('The right password does not get in while the address is locked', async () => {
    clock = started + 300_000;
    const response = await right('192.0.2.10').expect(401);
    assert.deepEqual(response.body, unauthenticated);
    assert.equal(retryAfter(response), '600');
    assert.equal(response.headers['set-cookie'], undefined);
});

test('A locked address is refused before its body is checked', async () => {
    clock = started + 300_000;
    await signIn('192.0.2.10', '').expect(401, unauthenticated);
    await request(t.app).post('/admin/session').set('X-Forwarded-For', '192.0.2.10').expect(401, unauthenticated);
});

test('Another address is not affected by the lock', async () => {
    clock = started + 300_000;
    await wrong('192.0.2.11').expect(401);
    const response = await right('192.0.2.12').expect(204);
    assert.match(String(response.headers['set-cookie']), /^besafe_session=/);
});

test('Signing out is not blocked by a sign-in lock', async () => {
    clock = started;
    const cookie = String((await right('192.0.2.13').expect(204)).headers['set-cookie'][0]).split(';')[0];
    clock = started + 300_000;
    await request(t.app).delete('/admin/session').set('X-Forwarded-For', '192.0.2.10').set('Cookie', cookie).expect(204);
});

test('After the window the address recovers, and the old failures are forgotten', async () => {
    clock = started + 900_000 - 1000;
    await right('192.0.2.10').expect(401);
    clock = started + 900_000;
    await right('192.0.2.10').expect(204);
    for (let i = 0; i < 4; i++) await wrong('192.0.2.10').expect(401);
    await right('192.0.2.10').expect(204);
});

test('A successful sign-in resets the count', async () => {
    clock = started + 2_000_000;
    for (let i = 0; i < 4; i++) await wrong('192.0.2.20').expect(401);
    await right('192.0.2.20').expect(204);
    for (let i = 0; i < 4; i++) {
        assert.equal(retryAfter(await wrong('192.0.2.20').expect(401)), undefined);
    }
    await right('192.0.2.20').expect(204);
});

test('Malformed bodies (400) are not counted as failures', async () => {
    clock = started + 3_000_000;
    for (let i = 0; i < 12; i++) await signIn('192.0.2.30', '').expect(400, invalid);
    await right('192.0.2.30').expect(204);
});

test('Nothing in the lock answers or the logs shows a password', async context => {
    const log = context.mock.method(console, 'log', () => {});
    clock = started + 4_000_000;
    await lock('192.0.2.40');
    const refused = await right('192.0.2.40').expect(401);
    const everything = JSON.stringify([log.mock.calls.map(call => call.arguments), refused.body, refused.headers]);
    assert.ok(!everything.includes(testPassword));
    assert.ok(!everything.includes('wrong-synthetic-password'));
});

test('Only 204, 400 and 401 are ever used, so the contract has no new status', async () => {
    clock = started + 5_000_000;
    const seen = new Set<number>();
    for (let i = 0; i < 8; i++) seen.add((await wrong('192.0.2.50')).status);
    seen.add((await right('192.0.2.51')).status);
    seen.add((await signIn('192.0.2.52', 1)).status);
    assert.deepEqual([...seen].sort(), [204, 400, 401]);
});

// The lock is checked in the admin gate, before the JSON body is parsed.
const rawSignIn = (ip: string, body: string) =>
    request(t.app).post('/admin/session').set('X-Forwarded-For', ip).set('Content-Type', 'application/json').send(body);
const oversized = JSON.stringify({ password: 'x'.repeat(192 * 1024) });

test('A locked address gets the lock answer for malformed and oversized JSON, not a 400', async () => {
    clock = started + 6_000_000;
    await lock('192.0.2.60');
    for (const body of ['{"password":', 'not json', oversized]) {
        const response = await rawSignIn('192.0.2.60', body).expect(401);
        assert.deepEqual(response.body, unauthenticated);
        assert.equal(retryAfter(response), '900');
        assert.equal(response.headers['set-cookie'], undefined);
    }
});

test('An address that is not locked still gets 400 for malformed and oversized JSON, and it is not counted', async () => {
    clock = started + 7_000_000;
    for (let i = 0; i < 6; i++) {
        for (const body of ['{"password":', 'not json', oversized]) {
            const response = await rawSignIn('192.0.2.61', body).expect(400);
            assert.deepEqual(response.body, invalid);
            assert.equal(retryAfter(response), undefined);
        }
    }
    for (let i = 0; i < 4; i++) assert.equal(retryAfter(await wrong('192.0.2.61').expect(401)), undefined);
    assert.equal(retryAfter(await wrong('192.0.2.61').expect(401)), '900');
});
