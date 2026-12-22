import { strict as assert } from 'node:assert';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { createAdminTestApp } from './helpers/adminApp';

let t: Awaited<ReturnType<typeof createAdminTestApp>>;

before(async () => {
    t = await createAdminTestApp();
});
after(() => t.close());

test('The test database has the real schema and the placeholder rules', async () => {
    const rows = await t.query('SELECT "ruleId" FROM rules ORDER BY "sortOrder"', []);
    assert.deepEqual(rows, [{ ruleId: 'demo_z' }, { ruleId: 'demo_a' }, { ruleId: 'demo_support' }]);
});

test('Every /admin answer, even an error, is marked no-store', async () => {
    const response = await request(t.app).get('/admin/rules').expect(401);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.deepEqual(response.body, { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });
});

test('The extension routes are not affected by the admin no-store rule', async () => {
    const response = await request(t.app).get('/rules').expect(200);
    assert.notEqual(response.headers['cache-control'], 'no-store');
    assert.ok(response.headers.etag);
    await request(t.app).get('/rules').set('If-None-Match', response.headers.etag).expect(304);
});

test('A transaction commits when the work finishes and rolls back when it throws', async () => {
    const version = async () => (await t.query('SELECT "rulesVersion" FROM rules_version', []))[0];
    const before = await version();

    await assert.rejects(t.transaction(async query => {
        await query('UPDATE rules SET active = false WHERE "ruleId" = $1', ['demo_z']);
        throw new Error('stop');
    }), { message: 'stop' });
    assert.deepEqual(await version(), before);
    assert.deepEqual(await t.query('SELECT active FROM rules WHERE "ruleId" = $1', ['demo_z']), [{ active: true }]);

    const result = await t.transaction(async query => {
        await query('UPDATE rules SET active = false WHERE "ruleId" = $1', ['demo_z']);
        return 'done';
    });
    assert.equal(result, 'done');
    assert.deepEqual(await t.query('SELECT active FROM rules WHERE "ruleId" = $1', ['demo_z']), [{ active: false }]);
    assert.equal((await version() as { rulesVersion: number }).rulesVersion, (before as { rulesVersion: number }).rulesVersion + 1);
    await t.query('UPDATE rules SET active = true WHERE "ruleId" = $1', ['demo_z']);
});

test('reloadRules refreshes the cache that GET /rules serves', async () => {
    const first = await request(t.app).get('/rules').expect(200);
    await t.query('UPDATE rules SET active = false WHERE "ruleId" = $1', ['demo_a']);
    // The cache is per process: until it is reloaded, the old answer is served.
    const stale = await request(t.app).get('/rules').expect(200);
    assert.equal(stale.headers.etag, first.headers.etag);
    await t.reloadRules();
    const fresh = await request(t.app).get('/rules').expect(200);
    assert.notEqual(fresh.headers.etag, first.headers.etag);
    assert.ok(!fresh.body.items.some((rule: { ruleId: string }) => rule.ruleId === 'demo_a'));
    await request(t.app).get('/rules').set('If-None-Match', first.headers.etag).expect(200);
});
