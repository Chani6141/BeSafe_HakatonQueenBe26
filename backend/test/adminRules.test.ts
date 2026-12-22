import { strict as assert } from 'node:assert';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { AdminRuleSchema, AdminRulesResponseSchema } from '@besafe/shared';
import { isCheckViolation } from '../src/admin/rules';
import { createAdminTestApp } from './helpers/adminApp';
import { testPassword } from './helpers/adminSettings';

const started = Date.parse('2026-12-21T10:00:00Z');
let t: Awaited<ReturnType<typeof createAdminTestApp>>;
let cookie = '';

const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } };
const invalid = { error: { code: 'INVALID_INPUT', message: 'Invalid request.' } };
const notFound = { error: { code: 'NOT_FOUND', message: 'Rule not found.' } };

before(async () => {
    t = await createAdminTestApp({ now: () => started, trustProxy: 1 });
    const response = await request(t.app).post('/admin/session').set('X-Forwarded-For', '198.51.100.7')
        .send({ password: testPassword }).expect(204);
    cookie = String(response.headers['set-cookie'][0]).split(';')[0];
    // Extra rules: one switched off, and two that share a sortOrder to show the tie-break.
    for (const [ruleId, active, sortOrder] of [['off_rule', false, 10], ['a_rule', true, 20], ['Z_rule', true, 20]] as const) {
        await t.query(`INSERT INTO rules ("ruleId", category, severity, active, "patternsByLanguage",
            "explanationsByLanguage", "alternativesByLanguage", "sortOrder")
            VALUES ($1, 'harassment', 'low', $2, $3::jsonb, $4::jsonb, $5::jsonb, $6)`,
            [ruleId, active, JSON.stringify({ he: ['מילה'], en: ['word'] }),
                JSON.stringify({ he: 'הסבר', en: 'Explanation' }),
                JSON.stringify({ he: ['חלופה'], en: ['Alternative'] }), sortOrder]);
    }
});
after(() => t.close());

const get = () => request(t.app).get('/admin/rules').set('Cookie', cookie);
const patch = (ruleId: string, body: unknown) =>
    request(t.app).patch(`/admin/rules/${ruleId}`).set('Cookie', cookie).send(body as object);
const version = async () => ((await t.query('SELECT "rulesVersion" FROM rules_version', []))[0] as { rulesVersion: number }).rulesVersion;
const stored = async (ruleId: string) =>
    (await t.query('SELECT *, "updatedAt"::text AS stamp FROM rules WHERE "ruleId" = $1', [ruleId]))[0] as Record<string, unknown>;
const writes = () => t.statements.filter(sql => /^\s*UPDATE rules SET/.test(sql)).length;
const locks = () => t.statements.filter(sql => /FOR UPDATE/.test(sql)).length;

/** Runs `action`, then proves the rule and the version are exactly as before. */
async function expectUntouched(ruleId: string, action: () => Promise<unknown>) {
    const [before, versionBefore] = [await stored(ruleId), await version()];
    await action();
    assert.deepEqual(await stored(ruleId), before);
    assert.equal(await version(), versionBefore);
}

const original = {
    ruleId: 'demo_z', category: 'harassment', severity: 'medium', active: true,
    patternsByLanguage: { he: ['טיפש'], en: ['dumb'] },
    explanationsByLanguage: { he: 'עלבון אישי', en: 'Personal insult' },
    readerExplanationsByLanguage: { he: 'עלבון אישי', en: 'Personal insult' },
    alternativesByLanguage: { he: [], en: [] }
};

test('Without a session both routes answer 401, whatever the request', async () => {
    await request(t.app).get('/admin/rules').expect(401, unauthenticated);
    await request(t.app).patch('/admin/rules/demo_z').send({ active: false }).expect(401, unauthenticated);
    await request(t.app).patch('/admin/rules/demo_z').send({ bad: true }).expect(401, unauthenticated);
    await request(t.app).patch('/admin/rules/missing_rule').send({ active: false }).expect(401, unauthenticated);
    assert.equal(writes(), 0);
});

test('GET lists every rule, active and inactive, in sortOrder then ASCII ruleId order', async () => {
    const response = await get().expect(200);
    assert.equal(response.headers['cache-control'], 'no-store');
    const parsed = AdminRulesResponseSchema.parse(response.body);
    assert.deepEqual(parsed.items.map(rule => rule.ruleId), ['demo_z', 'demo_a', 'demo_support', 'off_rule', 'Z_rule', 'a_rule']);
    assert.deepEqual(parsed.items.map(rule => rule.active), [true, true, true, false, true, true]);
    assert.deepEqual(response.body.items[0], original);
    assert.deepEqual(await get().then(r => r.body), response.body);
});

test('GET exposes only the contract fields (no sortOrder, updatedAt or version)', async () => {
    const [first] = (await get().expect(200)).body.items;
    assert.deepEqual(Object.keys(first).sort(), [
        'active', 'alternativesByLanguage', 'category', 'explanationsByLanguage', 'patternsByLanguage', 'readerExplanationsByLanguage', 'ruleId', 'severity'
    ]);
});

test('PATCH validates the id, the body and every field with the shared rules', async () => {
    const tooLong = 'x'.repeat(101);
    const cases: [string, unknown][] = [
        ['demo_z', {}], ['demo_z', []], ['demo_z', 'text'], ['demo_z', null],
        ['demo_z', { ruleId: 'other' }], ['demo_z', { sortOrder: 3 }], ['demo_z', { updatedAt: 'now' }], ['demo_z', { extra: 1 }],
        ['demo_z', { active: 'no' }], ['demo_z', { active: null }], ['demo_z', { category: 'spam' }], ['demo_z', { severity: 'critical' }],
        ['demo_z', { patternsByLanguage: { he: [], en: ['a'] } }],
        ['demo_z', { patternsByLanguage: { he: ['a'] } }],
        ['demo_z', { patternsByLanguage: { he: ['a'], en: ['b'], fr: ['c'] } }],
        ['demo_z', { patternsByLanguage: { he: ['a'], en: [tooLong] } }],
        ['demo_z', { patternsByLanguage: { he: ['a'], en: ['  '] } }],
        ['demo_z', { patternsByLanguage: { he: Array(51).fill('a').map((x, i) => x + i), en: ['b'] } }],
        ['demo_z', { patternsByLanguage: ['a'] }],
        ['demo_z', { explanationsByLanguage: { he: '', en: 'x' } }],
        ['demo_z', { explanationsByLanguage: { he: 'x', en: 'y'.repeat(501) } }],
        ['demo_z', { explanationsByLanguage: { he: 'x' } }],
        ['demo_z', { alternativesByLanguage: { he: Array(6).fill('a'), en: [] } }],
        ['demo_z', { alternativesByLanguage: { he: ['a'.repeat(301)], en: [] } }],
        ['demo_z', { alternativesByLanguage: { he: [' '], en: [] } }],
        ['bad%20id', { active: false }], ['x'.repeat(65), { active: false }], ['%2e%2e', { active: false }]
    ];
    await expectUntouched('demo_z', async () => {
        for (const [id, body] of cases) {
            const response = await patch(id, body);
            assert.equal(response.status, 400, JSON.stringify([id, body]).slice(0, 80));
            assert.deepEqual(response.body, invalid);
        }
    });
    assert.equal(writes(), 0);
});

test('PATCH of a rule that does not exist is 404 and changes nothing', async () => {
    const versionBefore = await version();
    const response = await patch('no_such_rule', { active: false }).expect(404);
    assert.deepEqual(response.body, notFound);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(await version(), versionBefore);
    assert.equal(writes(), 0);
});

test('Switching a rule off returns the complete rule, writes once and raises the version by exactly 1', async () => {
    const [versionBefore, writesBefore] = [await version(), writes()];
    const stamp = (await stored('demo_a')).stamp;
    const response = await patch('demo_a', { active: false }).expect(200);
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(AdminRuleSchema.parse(response.body).active, false);
    assert.equal(response.body.ruleId, 'demo_a');
    assert.equal(await version(), versionBefore + 1);
    assert.equal(writes(), writesBefore + 1);
    assert.notEqual((await stored('demo_a')).stamp, stamp);
    assert.deepEqual((await get()).body.items.find((r: { ruleId: string }) => r.ruleId === 'demo_a'), response.body);
    await patch('demo_a', { active: true }).expect(200);
});

test('Reader-only edits reach the extension without changing draft advice', async () => {
    const reader = { he: 'לקוראים', en: 'For readers' };
    await patch('demo_z', { readerExplanationsByLanguage: { en: 'Missing Hebrew' } }).expect(400);
    const before = await version();
    const response = await patch('demo_z', { readerExplanationsByLanguage: reader }).expect(200);
    assert.deepEqual(response.body, { ...original, readerExplanationsByLanguage: reader });
    assert.equal(await version(), before + 1);
    const rules = await request(t.app).get('/rules').expect(200);
    assert.deepEqual(rules.body.items[0].readerExplanationsByLanguage, reader);
    await patch('demo_z', { readerExplanationsByLanguage: original.readerExplanationsByLanguage }).expect(200);
});

test('A partial update changes only the supplied fields and leaves the rest and other rules alone', async () => {
    const otherBefore = await stored('demo_support');
    const response = await patch('demo_z', { severity: 'high' }).expect(200);
    assert.deepEqual(response.body, { ...original, severity: 'high' });
    assert.deepEqual(await stored('demo_support'), otherBefore);
    await patch('demo_z', { severity: 'medium' }).expect(200);
});

test('Every editable field can be changed, and a supplied map replaces the stored one in full', async () => {
    const versionBefore = await version();
    const response = await patch('demo_z', {
        category: 'threats', severity: 'low', active: false,
        patternsByLanguage: { he: ['אחת', 'שתיים'], en: ['one'] },
        explanationsByLanguage: { he: 'חדש', en: 'New' },
        alternativesByLanguage: { he: ['א', 'ב'], en: ['a'] }
    }).expect(200);
    assert.deepEqual(response.body, {
        ruleId: 'demo_z', category: 'threats', severity: 'low', active: false,
        readerExplanationsByLanguage: original.readerExplanationsByLanguage,
        patternsByLanguage: { he: ['אחת', 'שתיים'], en: ['one'] },
        explanationsByLanguage: { he: 'חדש', en: 'New' },
        alternativesByLanguage: { he: ['א', 'ב'], en: ['a'] }
    });
    // The old patterns and alternatives are gone, not merged.
    const row = await stored('demo_z');
    assert.deepEqual(row.patternsByLanguage, { he: ['אחת', 'שתיים'], en: ['one'] });
    assert.equal(await version(), versionBefore + 1, 'one statement, so one increment');
    await patch('demo_z', {
        category: 'harassment', severity: 'medium', active: true, patternsByLanguage: original.patternsByLanguage,
        explanationsByLanguage: original.explanationsByLanguage, alternativesByLanguage: original.alternativesByLanguage
    }).expect(200);
});

test('A change that touches every field is still a single database write', async () => {
    const writesBefore = writes();
    await patch('demo_z', { severity: 'low', active: false, explanationsByLanguage: { he: 'ב', en: 'B' } }).expect(200);
    assert.equal(writes(), writesBefore + 1);
    await patch('demo_z', { severity: 'medium', active: true, explanationsByLanguage: original.explanationsByLanguage }).expect(200);
});

test('Repeating an update, or sending the stored values, writes nothing and keeps the version and updatedAt', async () => {
    const [versionBefore, before] = [await version(), await stored('demo_z')];
    await request(t.app).get('/rules').expect(200);
    t.statements.length = 0;
    for (const body of [
        { active: true }, { severity: 'medium' }, { category: 'harassment', active: true },
        { patternsByLanguage: { en: ['dumb'], he: ['טיפש'] } },
        { explanationsByLanguage: original.explanationsByLanguage, alternativesByLanguage: { en: [], he: [] } }
    ]) {
        const response = await patch('demo_z', body).expect(200);
        assert.deepEqual(response.body, original);
    }
    assert.equal(await version(), versionBefore);
    assert.equal(writes(), 0);
    assert.deepEqual(await stored('demo_z'), before);
    assert.equal(t.statements.filter(sql => /FROM rules_version WHERE id = 1/.test(sql)).length, 0, 'no cache reload');
});

test('The order of a list is part of the rule: reordering patterns is a real change', async () => {
    await patch('demo_z', { patternsByLanguage: { he: ['א', 'ב'], en: ['dumb'] } }).expect(200);
    const [versionBefore, writesBefore] = [await version(), writes()];
    await patch('demo_z', { patternsByLanguage: { he: ['ב', 'א'], en: ['dumb'] } }).expect(200);
    assert.equal(await version(), versionBefore + 1);
    assert.equal(writes(), writesBefore + 1);
    await patch('demo_z', { patternsByLanguage: original.patternsByLanguage }).expect(200);
});

test('The merged rule is validated: self-harm rules cannot get alternatives', async () => {
    await expectUntouched('demo_support', async () => {
        await patch('demo_support', { alternativesByLanguage: { he: ['x'], en: [] } }).expect(400, invalid);
        await patch('demo_support', { category: 'self_harm', alternativesByLanguage: { he: [], en: ['x'] } }).expect(400, invalid);
    });
    // Turning a rule that has alternatives into self-harm needs them emptied in the same request.
    await t.query(`UPDATE rules SET "alternativesByLanguage" = $2::jsonb WHERE "ruleId" = $1`,
        ['off_rule', JSON.stringify({ he: ['חלופה'], en: ['Alternative'] })]);
    const versionBefore = await version();
    await patch('off_rule', { category: 'self_harm' }).expect(400, invalid);
    assert.equal(await version(), versionBefore);
    const ok = await patch('off_rule', { category: 'self_harm', alternativesByLanguage: { he: [], en: [] } }).expect(200);
    assert.equal(ok.body.category, 'self_harm');
    assert.equal(await version(), versionBefore + 1);
    // Allowed on a self-harm rule: everything except alternatives.
    await patch('off_rule', { severity: 'high' }).expect(200);
});

test('The rule id cannot be changed, and an edit stays inside the rule named in the URL', async () => {
    const [a, z] = [await stored('a_rule'), await stored('Z_rule')];
    await patch('a_rule', { ruleId: 'Z_rule' }).expect(400, invalid);
    await patch('a_rule', { severity: 'high' }).expect(200);
    assert.deepEqual(await stored('Z_rule'), z);
    assert.notDeepEqual(await stored('a_rule'), a);
    await patch('a_rule', { severity: 'low' }).expect(200);
});

test('An edit runs in a transaction that first locks the row, then writes once', async () => {
    t.statements.length = 0;
    await patch('Z_rule', { severity: 'high' }).expect(200);
    const rulesStatements = t.statements.filter(sql => /\brules\b/.test(sql) && !/rules_version/.test(sql));
    assert.equal(rulesStatements.length, 2);
    assert.match(rulesStatements[0], /^\s*SELECT [\s\S]*WHERE "ruleId" = \$1 FOR UPDATE\s*$/);
    assert.match(rulesStatements[1], /^\s*UPDATE rules SET[\s\S]*WHERE "ruleId" = \$1 RETURNING/);
    assert.doesNotMatch(rulesStatements[1], /rules_version|rulesVersion/);
    // A no-op reads under the lock but never writes.
    t.statements.length = 0;
    await patch('Z_rule', { severity: 'high' }).expect(200);
    assert.equal(locks(), 1);
    assert.equal(writes(), 0);
    await patch('Z_rule', { severity: 'low' }).expect(200);
});

test('Two edits at the same time to one rule are both kept, one after the other', async () => {
    const versionBefore = await version();
    const [first, second] = await Promise.all([
        patch('a_rule', { severity: 'high' }),
        patch('a_rule', { explanationsByLanguage: { he: 'מקביל', en: 'Parallel' } })
    ]);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    const row = await stored('a_rule');
    assert.equal(row.severity, 'high');
    assert.deepEqual(row.explanationsByLanguage, { he: 'מקביל', en: 'Parallel' });
    assert.equal(await version(), versionBefore + 2);
    await patch('a_rule', { severity: 'low', explanationsByLanguage: { he: 'הסבר', en: 'Explanation' } }).expect(200);
});

test('Two identical edits at the same time give one write and one increment', async () => {
    const [versionBefore, writesBefore] = [await version(), writes()];
    const answers = await Promise.all([1, 2, 3].map(() => patch('Z_rule', { severity: 'medium' })));
    assert.deepEqual(answers.map(a => a.status), [200, 200, 200]);
    assert.equal(await version(), versionBefore + 1);
    assert.equal(writes(), writesBefore + 1);
    await patch('Z_rule', { severity: 'low' }).expect(200);
});

test('A saved change reaches GET /rules: the old ETag now gets 200 with the new rules and a new ETag', async () => {
    await patch('demo_a', { active: true }).expect(200);
    const before = await request(t.app).get('/rules').expect(200);
    await request(t.app).get('/rules').set('If-None-Match', before.headers.etag).expect(304);

    await patch('demo_a', { patternsByLanguage: { he: ['חדש'], en: ['fresh'] } }).expect(200);

    const after = await request(t.app).get('/rules').set('If-None-Match', before.headers.etag).expect(200);
    assert.notEqual(after.headers.etag, before.headers.etag);
    assert.equal(after.body.rulesVersion, before.body.rulesVersion + 1);
    assert.equal(after.headers.etag, `"${after.body.rulesVersion}"`);
    assert.deepEqual(after.body.items.find((r: { ruleId: string }) => r.ruleId === 'demo_a').patternsByLanguage, { he: ['חדש'], en: ['fresh'] });
    await request(t.app).get('/rules').set('If-None-Match', after.headers.etag).expect(304);

    // Switching a rule off removes it from the extension's set.
    await patch('demo_a', { active: false }).expect(200);
    const off = await request(t.app).get('/rules').set('If-None-Match', after.headers.etag).expect(200);
    assert.ok(!off.body.items.some((r: { ruleId: string }) => r.ruleId === 'demo_a'));
    await patch('demo_a', { active: true }).expect(200);
});

test('An unchanged edit leaves the ETag alone, so the extension keeps its cache', async () => {
    const before = await request(t.app).get('/rules').expect(200);
    await patch('demo_a', { active: true }).expect(200);
    await request(t.app).get('/rules').set('If-None-Match', before.headers.etag).expect(304);
});

test('If the cache reload fails after the commit, the edit still answers 200 and the cache recovers by itself', async () => {
    const warm = await request(t.app).get('/rules').expect(200);
    const versionBefore = await version();
    t.controls.failRulesRead = true;
    try {
        const response = await patch('demo_a', { severity: 'high' }).expect(200);
        assert.equal(response.body.severity, 'high');
        assert.equal(await version(), versionBefore + 1, 'the edit is committed');

        // The failed reload dropped the old cache: while the database cannot be read, GET /rules fails
        // (the extension keeps its own last valid copy) instead of serving the old, stale rules.
        await request(t.app).get('/rules').expect(500);
        await request(t.app).get('/rules').set('If-None-Match', warm.headers.etag).expect(500);
    } finally {
        t.controls.failRulesRead = false;
    }
    // No new edit and no restart: the next request reads the database again.
    const recovered = await request(t.app).get('/rules').set('If-None-Match', warm.headers.etag).expect(200);
    assert.equal(recovered.body.rulesVersion, warm.body.rulesVersion + 1);
    assert.equal(recovered.body.items.find((r: { ruleId: string }) => r.ruleId === 'demo_a').severity, 'high');
    await request(t.app).get('/rules').set('If-None-Match', recovered.headers.etag).expect(304);
    await patch('demo_a', { severity: 'medium' }).expect(200);
});

test('A reload that keeps failing never leaves a stale cache: every later request tries the database again', async () => {
    await request(t.app).get('/rules').expect(200);
    t.controls.failRulesRead = true;
    try {
        await patch('demo_a', { severity: 'low' }).expect(200);
        for (let i = 0; i < 3; i++) await request(t.app).get('/rules').expect(500);
    } finally {
        t.controls.failRulesRead = false;
    }
    const fresh = await request(t.app).get('/rules').expect(200);
    assert.equal(fresh.body.items.find((r: { ruleId: string }) => r.ruleId === 'demo_a').severity, 'low');
    await patch('demo_a', { severity: 'medium' }).expect(200);
});

test('A failed edit never reloads the cache', async () => {
    await request(t.app).get('/rules').expect(200);
    t.statements.length = 0;
    await patch('demo_a', { severity: 'nope' }).expect(400);
    await patch('no_such_rule', { active: false }).expect(404);
    await patch('demo_a', { severity: 'medium' }).expect(200);
    assert.equal(t.statements.filter(sql => /FROM rules_version WHERE id = 1/.test(sql)).length, 0);
});

test('The 50-active-rules limit is enforced by the database: 400, full rollback, version unchanged', async () => {
    const own = await createAdminTestApp({ now: () => started, trustProxy: 1 });
    try {
        const login = await request(own.app).post('/admin/session').set('X-Forwarded-For', '198.51.100.8')
            .send({ password: testPassword }).expect(204);
        const mine = String(login.headers['set-cookie'][0]).split(';')[0];
        // 3 seeded + 47 = 50 active, plus one inactive rule waiting.
        for (let i = 0; i < 48; i++) {
            await own.query(`INSERT INTO rules ("ruleId", category, severity, active, "patternsByLanguage",
                "explanationsByLanguage", "alternativesByLanguage", "sortOrder")
                VALUES ($1, 'scam', 'low', $2, $3::jsonb, $4::jsonb, $5::jsonb, $6)`,
                [`bulk_${i}`, i < 47, JSON.stringify({ he: ['א'], en: ['a'] }), JSON.stringify({ he: 'ה', en: 'E' }),
                    JSON.stringify({ he: [], en: [] }), 100 + i]);
        }
        const state = async () => ({
            rules: await own.query('SELECT * FROM rules ORDER BY "ruleId"', []),
            version: await own.query('SELECT "rulesVersion" FROM rules_version', [])
        });
        const before = await state();
        const versionBefore = (before.version[0] as { rulesVersion: number }).rulesVersion;
        const cached = await request(own.app).get('/rules').expect(200);

        const response = await request(own.app).patch('/admin/rules/bulk_47').set('Cookie', mine).send({ active: true });
        assert.equal(response.status, 400);
        assert.deepEqual(response.body, invalid);
        assert.deepEqual(await state(), before, 'nothing changed, including the version');
        await request(own.app).get('/rules').set('If-None-Match', cached.headers.etag).expect(304);

        // Other edits still work at the limit, and switching one off makes room.
        await request(own.app).patch('/admin/rules/bulk_0').set('Cookie', mine).send({ severity: 'high' }).expect(200);
        await request(own.app).patch('/admin/rules/bulk_1').set('Cookie', mine).send({ active: false }).expect(200);
        await request(own.app).patch('/admin/rules/bulk_47').set('Cookie', mine).send({ active: true }).expect(200);
        assert.equal(((await own.query('SELECT "rulesVersion" FROM rules_version', []))[0] as { rulesVersion: number }).rulesVersion, versionBefore + 3);
    } finally {
        await own.close();
    }
});

test('The 23514 check violation is recognised in the pg and Prisma error shapes, and nothing else is', () => {
    assert.equal(isCheckViolation({ code: '23514' }), true);
    assert.equal(isCheckViolation({ code: 'P2010', meta: { code: '23514', message: 'More than 50 active rules' } }), true);
    assert.equal(isCheckViolation({ code: '23505' }), false);
    assert.equal(isCheckViolation({ code: 'P2010', meta: { code: '40001' } }), false);
    assert.equal(isCheckViolation(new Error('23514')), false);
    assert.equal(isCheckViolation(undefined), false);
    assert.equal(isCheckViolation(null), false);
});

test('Logs and errors never contain rule text or a cookie', async context => {
    const log = context.mock.method(console, 'log', () => {});
    await patch('demo_a', { explanationsByLanguage: { he: 'סודי-סינתטי', en: 'synthetic-private-text' } }).expect(200);
    await patch('demo_a', { explanationsByLanguage: { he: '', en: 'x' } }).expect(400);
    await get().expect(200);
    const everything = JSON.stringify(log.mock.calls.map(call => call.arguments));
    assert.ok(log.mock.callCount() >= 3);
    assert.ok(!everything.includes('synthetic-private-text'));
    assert.ok(!everything.includes(cookie.split('=')[1]));
    await patch('demo_a', { explanationsByLanguage: original.explanationsByLanguage }).expect(200);
});
