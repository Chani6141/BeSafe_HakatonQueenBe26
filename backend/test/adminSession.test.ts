import { strict as assert } from 'node:assert';
import crypto from 'node:crypto';
import { after, before, mock, test } from 'node:test';
import request from 'supertest';
import { createPasswordCheck } from '../src/admin/password';
import { createAdminTestApp } from './helpers/adminApp';
import { testPassword, testSecret } from './helpers/adminSettings';

const started = Date.parse('2026-12-21T10:00:00Z');
let clock = started;
let t: Awaited<ReturnType<typeof createAdminTestApp>>;

before(async () => {
    t = await createAdminTestApp({ now: () => clock, trustProxy: 1 });
});
after(() => t.close());

const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } };
const invalid = { error: { code: 'INVALID_INPUT', message: 'Invalid request.' } };
// Each attempt comes from a new client address, so these tests never trip the sign-in rate limit
// (that has its own tests). The test app trusts one proxy and reads the address from X-Forwarded-For.
let nextClient = 0;
const freshIp = () => `198.51.100.${++nextClient}`;
const signIn = (password: unknown = testPassword) =>
    request(t.app).post('/admin/session').set('X-Forwarded-For', freshIp()).send({ password });
const setCookie = (response: request.Response) => String(response.headers['set-cookie']?.[0] ?? '');
// "besafe_session=<value>" from a Set-Cookie header, as a browser would send it back.
const cookieOf = (response: request.Response) => setCookie(response).split(';')[0];
const signOut = (cookie?: string) => {
    const call = request(t.app).delete('/admin/session');
    return cookie === undefined ? call : call.set('Cookie', cookie);
};
const attributes = (header: string) => header.split('; ').slice(1);

async function validCookie() {
    clock = started;
    return cookieOf(await signIn().expect(204));
}

test('The right password signs in: 204, no body, and one session cookie', async () => {
    clock = started;
    const response = await signIn().expect(204);
    assert.equal(response.text, '');
    assert.equal(response.headers['set-cookie'].length, 1);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.match(cookieOf(response), /^besafe_session=v1\.\d+\.[A-Za-z0-9_-]{43}$/);
});

test('The cookie is HttpOnly, Secure, SameSite=Lax, limited to /admin and expires after 8 hours', async () => {
    clock = started;
    const header = setCookie(await signIn().expect(204));
    const expires = new Date(started + 8 * 3600 * 1000).toUTCString();
    assert.deepEqual(attributes(header), [
        'Max-Age=28800', `Expires=${expires}`, 'Path=/admin', 'HttpOnly', 'Secure', 'SameSite=Lax'
    ]);
});

test('The ticket carries only the expiry: no password, user or other data', async () => {
    clock = started;
    const [version, expires] = cookieOf(await signIn().expect(204)).split('=')[1].split('.');
    assert.equal(version, 'v1');
    assert.equal(Number(expires), started / 1000 + 8 * 3600);
});

test('A wrong password is refused with 401 and no cookie', async () => {
    const wrong = [
        'wrong', testPassword.toUpperCase(), ` ${testPassword}`, `${testPassword} `, testPassword.slice(0, -1),
        `${testPassword}x`, 'x'.repeat(100_000), '😊'
    ];
    for (const password of wrong) {
        const response = await signIn(password).expect(401);
        assert.deepEqual(response.body, unauthenticated);
        assert.equal(response.headers['set-cookie'], undefined);
    }
});

test('A missing, blank, wrongly typed or extended sign-in body is refused with 400 and no cookie', async () => {
    const bodies: unknown[] = [
        {}, { password: '' }, { password: '   ' }, { password: 123 }, { password: null }, { password: [testPassword] },
        { password: testPassword, extra: true }, [], 'text'
    ];
    for (const body of bodies) {
        const response = await request(t.app).post('/admin/session').set('X-Forwarded-For', freshIp()).send(body as object).expect(400);
        assert.deepEqual(response.body, invalid);
        assert.equal(response.headers['set-cookie'], undefined);
    }
    await request(t.app).post('/admin/session').set('X-Forwarded-For', freshIp()).expect(400, invalid);
});

test('The password is compared as two fixed-length digests with timingSafeEqual', () => {
    const compare = mock.method(crypto, 'timingSafeEqual');
    try {
        const matches = createPasswordCheck(testPassword);
        assert.equal(matches(testPassword), true);
        assert.equal(matches('x'), false);
        assert.equal(matches('x'.repeat(100_000)), false);
        assert.equal(compare.mock.callCount(), 3);
        for (const { arguments: [a, b] } of compare.mock.calls as unknown as { arguments: Buffer[] }[]) {
            assert.equal(a.length, 32);
            assert.equal(b.length, 32);
        }
    } finally {
        compare.mock.restore();
    }
});

test('Sign-out with a valid session clears the cookie with the same name and path: 204', async () => {
    const cookie = await validCookie();
    const response = await signOut(cookie).expect(204);
    assert.equal(response.text, '');
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.deepEqual(attributes(setCookie(response)), [
        'Max-Age=0', `Expires=${new Date(0).toUTCString()}`, 'Path=/admin', 'HttpOnly', 'Secure', 'SameSite=Lax'
    ]);
    assert.ok(setCookie(response).startsWith('besafe_session=;'));
});

test('Sign-out without a valid session is refused with 401 and sets no cookie', async () => {
    const response = await signOut().expect(401);
    assert.deepEqual(response.body, unauthenticated);
    assert.equal(response.headers['set-cookie'], undefined);
    assert.equal(response.headers['cache-control'], 'no-store');
});

test('A cookie that is empty, garbled, from another name or another version is refused', async () => {
    const good = (await validCookie()).split('=')[1];
    for (const cookie of [
        'besafe_session=', 'besafe_session=abc', 'besafe_session=v1.1.', 'other=' + good,
        'besafe_session=v2.' + good.slice(3), 'besafe_session=' + good + 'x', 'besafe_session=' + good.slice(0, -1),
        'besafe_session=v1.-5.' + good.split('.')[2]
    ]) {
        await signOut(cookie).expect(401, unauthenticated);
    }
});

test('A changed expiry or a changed signature is refused', async () => {
    const [version, expires, signature] = (await validCookie()).split('=')[1].split('.');
    const later = `besafe_session=${version}.${Number(expires) + 86400 * 365}.${signature}`;
    const flipped = signature.startsWith('A') ? 'B' + signature.slice(1) : 'A' + signature.slice(1);
    await signOut(later).expect(401, unauthenticated);
    await signOut(`besafe_session=${version}.${expires}.${flipped}`).expect(401, unauthenticated);
});

test('A ticket signed with another secret is refused', async () => {
    const expires = started / 1000 + 3600;
    const forge = (secret: string) => `besafe_session=v1.${expires}.${
        crypto.createHmac('sha256', secret).update(`besafe-admin-session:v1.${expires}`).digest('base64url')}`;
    clock = started;
    await signOut(forge('another-secret-that-is-long-enough!!')).expect(401, unauthenticated);
    // Sanity: the same recipe with the real secret is accepted, so the refusal above is about the secret.
    await signOut(forge(testSecret)).expect(204);
});

test('An expired session is refused, also exactly at the expiry moment', async () => {
    const cookie = await validCookie();
    clock = started + 8 * 3600 * 1000 - 1000;
    await signOut(cookie).expect(204);
    clock = started + 8 * 3600 * 1000;
    await signOut(cookie).expect(401, unauthenticated);
    clock = started + 8 * 3600 * 1000 + 60_000;
    await signOut(cookie).expect(401, unauthenticated);
    clock = started;
});

test('A ticket that lasts longer than the current setting allows is refused', async () => {
    const expires = started / 1000 + 8 * 3600 + 1;
    const ticket = `besafe_session=v1.${expires}.${
        crypto.createHmac('sha256', testSecret).update(`besafe-admin-session:v1.${expires}`).digest('base64url')}`;
    clock = started;
    await signOut(ticket).expect(401, unauthenticated);
});

test('Two session cookies at once are refused; other cookies next to one session cookie are fine', async () => {
    const cookie = await validCookie();
    await signOut(`${cookie}; ${cookie}`).expect(401, unauthenticated);
    await signOut(`theme=dark; ${cookie}; lang=he`).expect(204);
});

test('No password, secret or cookie value appears in the logs or the error answers', async context => {
    const log = context.mock.method(console, 'log', () => {});
    const cookie = await validCookie();
    const answers = [
        await signIn('wrong-synthetic-password').expect(401),
        await signIn('').expect(400),
        await signOut(cookie.replace(/.$/, c => (c === 'A' ? 'B' : 'A'))).expect(401),
        await signOut(cookie).expect(204),
        await signOut().expect(401)
    ];
    const everything = JSON.stringify([log.mock.calls.map(call => call.arguments), answers.map(a => a.body)]);
    assert.ok(log.mock.callCount() >= 5);
    for (const secretValue of [testPassword, testSecret, 'wrong-synthetic-password', cookie.split('=')[1]]) {
        assert.ok(!everything.includes(secretValue), `leaked: ${secretValue.slice(0, 8)}`);
    }
});
