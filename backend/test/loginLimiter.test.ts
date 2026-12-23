import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS, clientKey, createLoginLimiter } from '../src/admin/loginLimiter';

function setup(options: { maxTracked?: number } = {}) {
    let now = Date.parse('2026-12-21T10:00:00Z');
    const limiter = createLoginLimiter({ now: () => now, ...options });
    return { limiter, advance: (ms: number) => { now += ms; } };
}

test('The documented limits: 5 wrong passwords per 15 minutes', () => {
    assert.equal(LOGIN_MAX_FAILURES, 5);
    assert.equal(LOGIN_WINDOW_MS, 15 * 60 * 1000);
});

test('Four failures leave the address free; the fifth locks it and reports the wait', () => {
    const { limiter } = setup();
    for (let i = 0; i < 4; i++) {
        assert.equal(limiter.fail('a'), 0);
        assert.equal(limiter.check('a'), 0);
    }
    assert.equal(limiter.fail('a'), 900);
    assert.equal(limiter.check('a'), 900);
});

test('The wait shrinks as time passes and is rounded up to whole seconds', () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 5; i++) limiter.fail('a');
    advance(100_000);
    assert.equal(limiter.check('a'), 800);
    advance(799_500);
    assert.equal(limiter.check('a'), 1);
});

test('Attempts while locked do not extend the lock', () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 5; i++) limiter.fail('a');
    advance(600_000);
    for (let i = 0; i < 20; i++) limiter.check('a');
    assert.equal(limiter.check('a'), 300);
});

test('Addresses are counted independently', () => {
    const { limiter } = setup();
    for (let i = 0; i < 5; i++) limiter.fail('a');
    assert.equal(limiter.check('a'), 900);
    assert.equal(limiter.check('b'), 0);
    assert.equal(limiter.fail('b'), 0);
});

test('When the window ends the address recovers with a fresh count', () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 5; i++) limiter.fail('a');
    advance(LOGIN_WINDOW_MS - 1);
    assert.equal(limiter.check('a'), 1);
    advance(1);
    assert.equal(limiter.check('a'), 0);
    for (let i = 0; i < 4; i++) assert.equal(limiter.fail('a'), 0);
    assert.equal(limiter.fail('a'), 900);
});

test('Failures also expire when the lock was never reached', () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 4; i++) limiter.fail('a');
    advance(LOGIN_WINDOW_MS);
    for (let i = 0; i < 4; i++) assert.equal(limiter.fail('a'), 0);
});

test('A correct password clears the failures', () => {
    const { limiter } = setup();
    for (let i = 0; i < 4; i++) limiter.fail('a');
    limiter.succeed('a');
    for (let i = 0; i < 4; i++) assert.equal(limiter.fail('a'), 0);
    assert.equal(limiter.fail('a'), 900);
});

test('Expired addresses are removed, so memory does not keep growing', () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 1000; i++) limiter.fail(`ip-${i}`);
    assert.equal(limiter.tracked(), 1000);
    advance(LOGIN_WINDOW_MS);
    limiter.check('anyone');
    assert.equal(limiter.tracked(), 0);
});

test('Addresses that are still locked stay until their own window ends, in order', () => {
    const { limiter, advance } = setup();
    limiter.fail('early');
    advance(60_000);
    limiter.fail('late');
    advance(LOGIN_WINDOW_MS - 60_000);
    limiter.check('x');
    assert.equal(limiter.tracked(), 1);
    advance(60_000);
    limiter.check('x');
    assert.equal(limiter.tracked(), 0);
});

test('The number of remembered addresses never exceeds the bound; the oldest is forgotten first', () => {
    const { limiter } = setup({ maxTracked: 3 });
    for (const key of ['a', 'b', 'c', 'd', 'e']) {
        for (let i = 0; i < 5; i++) limiter.fail(key);
        assert.ok(limiter.tracked() <= 3);
    }
    assert.equal(limiter.tracked(), 3);
    assert.equal(limiter.check('e'), 900);
    assert.equal(limiter.check('c'), 900);
    assert.equal(limiter.check('a'), 0);
});

test('Client keys: IPv4 stays as is and IPv4-mapped IPv6 becomes IPv4', () => {
    assert.equal(clientKey('203.0.113.9'), '203.0.113.9');
    assert.equal(clientKey('::ffff:203.0.113.9'), '203.0.113.9');
    assert.equal(clientKey('::FFFF:127.0.0.1'), '127.0.0.1');
});

test('Client keys: an IPv6 client is counted by its /64, however it writes the address', () => {
    const same = ['2001:db8:1:2::1', '2001:db8:1:2:ffff:ffff:ffff:ffff', '2001:0DB8:0001:0002:0:0:0:5', '2001:db8:1:2::', 'fe80::1%eth0'];
    assert.equal(clientKey(same[0]), clientKey(same[1]));
    assert.equal(clientKey(same[0]), clientKey(same[2]));
    assert.equal(clientKey(same[0]), clientKey(same[3]));
    assert.equal(clientKey(same[0]), 'v6:2001:0db8:0001:0002');
    assert.notEqual(clientKey('2001:db8:1:3::1'), clientKey(same[0]));
    assert.equal(clientKey('::1'), 'v6:0000:0000:0000:0000');
    assert.equal(clientKey('fe80::1%eth0'), 'v6:fe80:0000:0000:0000');
});

test('Client keys: a missing address shares one bucket instead of bypassing the limit', () => {
    assert.equal(clientKey(undefined), 'unknown');
    assert.equal(clientKey(''), 'unknown');
});

test('The window starts at the first failure; later failures do not push it back', () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < 4; i++) limiter.fail('a');
    advance(600_000);
    assert.equal(limiter.fail('a'), 300);
    advance(300_000);
    assert.equal(limiter.check('a'), 0);
});

test('A stale entry is never counted, even if the clock moved backwards and cleanup missed it', () => {
    const { limiter, advance } = setup();
    limiter.fail('late');
    advance(-LOGIN_WINDOW_MS / 3);
    for (let i = 0; i < 4; i++) limiter.fail('stale');
    advance(17 * 60_000); // now 12 minutes after the first failure: "stale" expired, "late" has not
    // 'late' (older entry) is still valid, so cleanup stops there and 'stale' is still stored.
    assert.equal(limiter.tracked(), 2);
    assert.equal(limiter.fail('stale'), 0);
    assert.equal(limiter.check('stale'), 0);
});
