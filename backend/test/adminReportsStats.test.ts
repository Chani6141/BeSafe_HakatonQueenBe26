import { strict as assert } from 'node:assert';
import { after, before, test } from 'node:test';
import request from 'supertest';
import { AdminReportsResponseSchema, AdminStatsResponseSchema } from '@besafe/shared';
import { createAdminTestApp } from './helpers/adminApp';
import { testPassword } from './helpers/adminSettings';

// A small history, built with the real POST /events and POST /reports and then given fixed times.
// Rules: demo_z (medium), demo_a (medium), demo_support (high, self_harm), Low_one (low).
// matchedRuleIds are listed in the order the extension sent them. "R" = reported by a user.
//
//  id        createdAt (UTC)           source        matchedRuleIds           severity
//  evt_01    2026-12-01T08:00:00.000Z  comment       demo_z                   medium
//  evt_02 R  2026-12-01T09:00:00.000Z  post          demo_a, demo_z           medium   (report first)
//  evt_03 R  2026-12-02T00:00:00.000Z  dm_incoming   Low_one                  low
//  evt_04    2026-12-02T00:00:00.000Z  comment       demo_support, demo_z     high     (same time as evt_03)
//  evt_05    2026-12-03T10:00:00.000Z  dm_draft      demo_z                   medium   (drafts cannot be reported)
//  evt_06 R  2026-12-03T23:59:59.999Z  comment       demo_a                   medium
//  evt_07    2026-12-04T00:00:00.000Z  comment       demo_a                   medium
//  evt_08    2026-12-05T12:00:00.000Z  post          Low_one, demo_a          medium
//  evt_09 R  2026-12-06T12:00:00.000Z  comment       demo_support             high     (report first)
//  evt_Z10   2026-12-07T12:00:00.000Z  dm_incoming   demo_z, Low_one          medium
//  evt_a12   2026-12-07T12:00:00.000Z  comment       demo_a                   medium   (same time as evt_Z10)
//  evt_11 R  2026-10-01T00:00:00.000Z  comment       demo_z                   medium   (old, historical)
//
// Newest first, ties by ASCII eventId ("Z" sorts before "a"):
const ALL = ['evt_Z10', 'evt_a12', 'evt_09', 'evt_08', 'evt_07', 'evt_06', 'evt_05', 'evt_03', 'evt_04', 'evt_02', 'evt_01', 'evt_11'];
const REPORTED = ['evt_09', 'evt_06', 'evt_03', 'evt_02', 'evt_11'];

const events: { id: string; at: string; source: string; rules: string[]; reported?: 'first' | 'after'; language: 'he' | 'en' }[] = [
    { id: 'evt_01', at: '2026-12-01T08:00:00.000Z', source: 'comment', rules: ['demo_z'], language: 'he' },
    { id: 'evt_02', at: '2026-12-01T09:00:00.000Z', source: 'post', rules: ['demo_a', 'demo_z'], reported: 'first', language: 'en' },
    { id: 'evt_03', at: '2026-12-02T00:00:00.000Z', source: 'dm_incoming', rules: ['Low_one'], reported: 'after', language: 'en' },
    { id: 'evt_04', at: '2026-12-02T00:00:00.000Z', source: 'comment', rules: ['demo_support', 'demo_z'], language: 'he' },
    { id: 'evt_05', at: '2026-12-03T10:00:00.000Z', source: 'dm_draft', rules: ['demo_z'], language: 'en' },
    { id: 'evt_06', at: '2026-12-03T23:59:59.999Z', source: 'comment', rules: ['demo_a'], reported: 'after', language: 'en' },
    { id: 'evt_07', at: '2026-12-04T00:00:00.000Z', source: 'comment', rules: ['demo_a'], language: 'en' },
    { id: 'evt_08', at: '2026-12-05T12:00:00.000Z', source: 'post', rules: ['Low_one', 'demo_a'], language: 'he' },
    { id: 'evt_09', at: '2026-12-06T12:00:00.000Z', source: 'comment', rules: ['demo_support'], reported: 'first', language: 'he' },
    { id: 'evt_Z10', at: '2026-12-07T12:00:00.000Z', source: 'dm_incoming', rules: ['demo_z', 'Low_one'], language: 'en' },
    { id: 'evt_a12', at: '2026-12-07T12:00:00.000Z', source: 'comment', rules: ['demo_a'], language: 'en' },
    { id: 'evt_11', at: '2026-10-01T00:00:00.000Z', source: 'comment', rules: ['demo_z'], reported: 'after', language: 'en' }
];
const REPORT_TEXT = 'synthetic dumb text @private_handle call 050-1234567 or mail leak@example.org';

let t: Awaited<ReturnType<typeof createAdminTestApp>>;
let cookie = '';
const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } };
const invalid = { error: { code: 'INVALID_INPUT', message: 'Invalid request.' } };

before(async () => {
    t = await createAdminTestApp({ now: () => Date.parse('2026-12-21T10:00:00Z'), trustProxy: 1 });
    const login = await request(t.app).post('/admin/session').set('X-Forwarded-For', '198.51.100.9')
        .send({ password: testPassword }).expect(204);
    cookie = String(login.headers['set-cookie'][0]).split(';')[0];

    await t.query(`INSERT INTO rules ("ruleId", category, severity, active, "patternsByLanguage",
        "explanationsByLanguage", "alternativesByLanguage", "sortOrder")
        VALUES ('Low_one', 'scam', 'low', true, $1::jsonb, $2::jsonb, $3::jsonb, 9)`,
        [JSON.stringify({ he: ['נמוך'], en: ['lowword'] }), JSON.stringify({ he: 'הסבר', en: 'Explanation' }),
            JSON.stringify({ he: [], en: [] })]);

    for (const e of events) {
        const sent = { eventId: e.id, source: e.source, language: e.language, matchedRuleIds: e.rules };
        if (e.reported !== 'first') await request(t.app).post('/events').send(sent).expect(204);
        if (e.reported) {
            await request(t.app).post('/reports').send({
                submissionId: `rep_${e.id}`, eventId: e.id, source: e.source, text: REPORT_TEXT, matchedRuleIds: e.rules
            }).expect(200);
        }
        // Fixed times: the report comes one minute after the flag.
        await t.query(`UPDATE flag_events SET "createdAt" = $2::timestamptz,
            "reportedAt" = CASE WHEN "reportedAt" IS NULL THEN NULL ELSE $2::timestamptz + interval '1 minute' END
            WHERE "eventId" = $1`, [e.id, e.at]);
    }
});
after(() => t.close());

const reports = (query = '') => request(t.app).get(`/admin/reports${query}`).set('Cookie', cookie);
const stats = (query = '') => request(t.app).get(`/admin/stats${query}`).set('Cookie', cookie);
const ids = (response: request.Response) => response.body.items.map((item: { eventId: string }) => item.eventId);
const number = async (sql: string) => ((await t.query(sql, []))[0] as { n: number }).n;

test('The history was built as described (12 flags, 5 reports, 16 rule links)', async () => {
    assert.equal(await number('SELECT count(*)::int AS n FROM flag_events'), 12);
    assert.equal(await number('SELECT count(*)::int AS n FROM flag_events WHERE "reportedAt" IS NOT NULL'), 5);
    assert.equal(await number('SELECT count(*)::int AS n FROM flag_event_rules'), 16);
});

test('Both routes need a session, whatever the query', async () => {
    for (const path of ['/admin/reports', '/admin/reports?limit=0', '/admin/stats', '/admin/stats?bad=1']) {
        const response = await request(t.app).get(path).expect(401);
        assert.deepEqual(response.body, unauthenticated);
        assert.equal(response.headers['cache-control'], 'no-store');
    }
});

// ---------------------------------------------------------------- reports

test('By default only user reports are listed, newest first, with the count and no-store', async () => {
    const response = await reports().expect(200);
    assert.equal(response.headers['cache-control'], 'no-store');
    AdminReportsResponseSchema.parse(response.body);
    assert.deepEqual(ids(response), REPORTED);
    assert.equal(response.body.total, 5);
});

test('reportedOnly=false lists every flag; ties on the same instant sort by ASCII eventId', async () => {
    const response = await reports('?reportedOnly=false').expect(200);
    assert.deepEqual(ids(response), ALL);
    assert.equal(response.body.total, 12);
    // evt_Z10 and evt_a12 share a time: "Z" (0x5A) sorts before "a" (0x61). evt_03 before evt_04 likewise.
    assert.ok(ids(response).indexOf('evt_Z10') < ids(response).indexOf('evt_a12'));
    assert.ok(ids(response).indexOf('evt_03') < ids(response).indexOf('evt_04'));
});

test('The total counts distinct events, not the 16 joined rule rows', async () => {
    assert.equal((await reports('?reportedOnly=false&limit=1').expect(200)).body.total, 12);
    assert.equal((await reports('?reportedOnly=false&ruleId=demo_z').expect(200)).body.total, 6);
    assert.equal((await reports('?reportedOnly=false&severity=medium&limit=2').expect(200)).body.total, 9);
});

test('matchedRuleIds keep the order the extension sent (matchOrder), not alphabetical or severity order', async () => {
    const byId = Object.fromEntries((await reports('?reportedOnly=false').expect(200)).body.items
        .map((item: { eventId: string; matchedRuleIds: string[] }) => [item.eventId, item.matchedRuleIds]));
    assert.deepEqual(byId.evt_04, ['demo_support', 'demo_z']);
    assert.deepEqual(byId.evt_02, ['demo_a', 'demo_z']);
    assert.deepEqual(byId.evt_08, ['Low_one', 'demo_a']);
    assert.deepEqual(byId.evt_Z10, ['demo_z', 'Low_one']);
    assert.deepEqual(byId.evt_01, ['demo_z']);
});

test('Each filter on its own, with the manually derived results', async () => {
    const expectIds = async (query: string, expected: string[]) => {
        const response = await reports(query).expect(200);
        assert.deepEqual(ids(response), expected, query);
        assert.equal(response.body.total, expected.length, query);
    };
    await expectIds('?reportedOnly=false&ruleId=demo_a', ['evt_a12', 'evt_08', 'evt_07', 'evt_06', 'evt_02']);
    await expectIds('?ruleId=demo_a', ['evt_06', 'evt_02']);
    await expectIds('?reportedOnly=false&ruleId=Low_one', ['evt_Z10', 'evt_08', 'evt_03']);
    await expectIds('?reportedOnly=false&ruleId=demo_support', ['evt_09', 'evt_04']);
    await expectIds('?reportedOnly=false&severity=high', ['evt_09', 'evt_04']);
    await expectIds('?severity=high', ['evt_09']);
    await expectIds('?reportedOnly=false&severity=low', ['evt_03']);
    await expectIds('?reportedOnly=false&source=comment', ['evt_a12', 'evt_09', 'evt_07', 'evt_06', 'evt_04', 'evt_01', 'evt_11']);
    await expectIds('?reportedOnly=false&source=dm_draft', ['evt_05']);
    await expectIds('?source=dm_draft', []);
    await expectIds('?reportedOnly=false&source=post', ['evt_08', 'evt_02']);
    await expectIds('?reportedOnly=false&source=dm_incoming', ['evt_Z10', 'evt_03']);
    await expectIds('?reportedOnly=true', REPORTED);
});

test('Filters combine with AND', async () => {
    const response = await reports('?reportedOnly=false&ruleId=demo_z&severity=medium&source=comment'
        + '&from=2026-12-01T00:00:00.000Z&to=2026-12-05T00:00:00.000Z').expect(200);
    assert.deepEqual(ids(response), ['evt_01']);
    assert.equal(response.body.total, 1);
    assert.deepEqual(ids(await reports('?ruleId=demo_z&severity=low').expect(200)), []);
    assert.deepEqual(ids(await reports('?reportedOnly=false&ruleId=Low_one&severity=low').expect(200)), ['evt_03']);
});

test('from is inclusive and to is exclusive, to the millisecond', async () => {
    const range = async (from: string, to: string) =>
        ids(await reports(`?reportedOnly=false&from=${from}&to=${to}`).expect(200));
    assert.deepEqual(await range('2026-12-01T00:00:00.000Z', '2026-12-04T00:00:00.000Z'),
        ['evt_06', 'evt_05', 'evt_03', 'evt_04', 'evt_02', 'evt_01']);
    // evt_07 sits exactly on the boundary: included by from, excluded by to.
    assert.deepEqual(await range('2026-12-04T00:00:00.000Z', '2026-12-04T00:00:00.001Z'), ['evt_07']);
    assert.deepEqual(await range('2026-12-03T23:59:59.999Z', '2026-12-04T00:00:00.000Z'), ['evt_06']);
    assert.deepEqual(await range('2026-12-03T23:59:59.998Z', '2026-12-03T23:59:59.999Z'), []);
    // Only a lower bound, only an upper bound.
    assert.deepEqual(ids(await reports('?reportedOnly=false&from=2026-12-04T00:00:00.000Z').expect(200)),
        ['evt_Z10', 'evt_a12', 'evt_09', 'evt_08', 'evt_07']);
    assert.deepEqual(ids(await reports('?reportedOnly=false&to=2026-12-02T00:00:00.000Z').expect(200)),
        ['evt_02', 'evt_01', 'evt_11']);
    assert.deepEqual(ids(await reports('?from=2026-12-04T00:00:00Z').expect(200)), ['evt_09']);
});

test('The window is on the time the flag was created, not the time of the report', async () => {
    // evt_06 was created one millisecond before midnight and reported a minute later, on the next day.
    assert.deepEqual(ids(await reports('?from=2026-12-04T00:00:00.000Z&to=2026-12-05T00:00:00.000Z').expect(200)), []);
    assert.deepEqual(ids(await reports('?to=2026-12-04T00:00:00.000Z&from=2026-12-03T00:00:00.000Z').expect(200)), ['evt_06']);
});

test('Pagination: pages cover the list once, the total stays the same, and past the end is empty', async () => {
    const pages: string[][] = [];
    for (const offset of [0, 5, 10, 12, 15, 1000]) {
        const response = await reports(`?reportedOnly=false&limit=5&offset=${offset}`).expect(200);
        assert.equal(response.body.total, 12);
        pages.push(ids(response));
    }
    assert.deepEqual(pages, [ALL.slice(0, 5), ALL.slice(5, 10), ALL.slice(10), [], [], []]);
    assert.deepEqual(ids(await reports('?reportedOnly=false&limit=1&offset=3').expect(200)), [ALL[3]]);
    assert.equal((await reports('?reportedOnly=false&limit=100').expect(200)).body.items.length, 12);
    assert.deepEqual(ids(await reports('?limit=2&offset=1').expect(200)), REPORTED.slice(1, 3));
    // The default page size is 20 and the default offset 0.
    assert.equal((await reports('?reportedOnly=false').expect(200)).body.items.length, 12);
});

test('Pages of one item walk the list in the same order, even where two events share a timestamp', async () => {
    // Page boundaries fall between evt_Z10/evt_a12 and between evt_03/evt_04 (same createdAt each).
    const walked: string[] = [];
    for (let offset = 0; offset < 12; offset += 1) {
        walked.push(...ids(await reports(`?reportedOnly=false&limit=1&offset=${offset}`).expect(200)));
    }
    assert.deepEqual(walked, ALL);
    const twos: string[] = [];
    for (let offset = 0; offset < 12; offset += 2) {
        twos.push(...ids(await reports(`?reportedOnly=false&limit=2&offset=${offset}`).expect(200)));
    }
    assert.deepEqual(twos, ALL);
});

test('Only user-reported events carry a masked excerpt; automatic flags have no excerpt key at all', async () => {
    const response = await reports('?reportedOnly=false&limit=100').expect(200);
    for (const item of response.body.items) {
        if (REPORTED.includes(item.eventId)) {
            assert.equal(typeof item.excerpt, 'string');
            assert.ok(item.excerpt.length > 0 && Array.from(item.excerpt as string).length <= 200);
            assert.match(item.reportedAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
            assert.deepEqual(Object.keys(item).sort(), [
                'createdAt', 'eventId', 'excerpt', 'language', 'matchedRuleIds', 'reportedAt', 'severity', 'source'
            ]);
        } else {
            assert.equal(item.reportedAt, null);
            assert.equal('excerpt' in item, false, item.eventId);
            assert.deepEqual(Object.keys(item).sort(), [
                'createdAt', 'eventId', 'language', 'matchedRuleIds', 'reportedAt', 'severity', 'source'
            ]);
        }
    }
});

test('Privacy: excerpts are masked, raw contact details never leave, and the draft is never reported', async () => {
    const response = await reports('?reportedOnly=false&limit=100').expect(200);
    const everything = JSON.stringify(response.body);
    for (const leaked of ['@private_handle', '050-1234567', 'leak@example.org']) {
        assert.ok(!everything.includes(leaked), leaked);
    }
    assert.match(everything, /\[REDACTED\]/);
    const draft = response.body.items.find((item: { eventId: string }) => item.eventId === 'evt_05');
    assert.equal(draft.source, 'dm_draft');
    assert.equal(draft.reportedAt, null);
});

test('Timestamps are UTC with Z, and createdAt keeps its millisecond', async () => {
    const response = await reports('?reportedOnly=false&limit=100').expect(200);
    const byId = Object.fromEntries(response.body.items.map((item: { eventId: string }) => [item.eventId, item]));
    for (const e of events) assert.equal(byId[e.id].createdAt, e.at);
    assert.equal(byId.evt_02.reportedAt, '2026-12-01T09:01:00.000Z');
    assert.equal(byId.evt_06.reportedAt, '2026-12-04T00:00:59.999Z');
});

test('Derived fields come from the stored event: language, source and the maximum severity', async () => {
    const byId = Object.fromEntries((await reports('?reportedOnly=false&limit=100').expect(200)).body.items
        .map((item: { eventId: string }) => [item.eventId, item]));
    assert.equal(byId.evt_04.severity, 'high');
    assert.equal(byId.evt_03.severity, 'low');
    assert.equal(byId.evt_08.severity, 'medium');
    assert.equal(byId.evt_01.language, 'he');
    assert.equal(byId.evt_02.source, 'post');
});

test('An unknown rule gives an empty result, a future window too', async () => {
    for (const query of ['?ruleId=no_such_rule', '?reportedOnly=false&ruleId=no_such_rule', '?from=2030-01-01T00:00:00Z',
        '?reportedOnly=false&to=2020-01-01T00:00:00Z']) {
        const response = await reports(query).expect(200);
        assert.deepEqual(response.body, { total: 0, items: [] }, query);
    }
});

test('Invalid queries are 400 with the standard body, and nothing is run', async () => {
    const before = t.statements.length;
    const bad = [
        '?limit=0', '?limit=101', '?limit=-1', '?limit=abc', '?limit=1.5', '?limit=', '?offset=-1', '?offset=abc',
        '?severity=urgent', '?severity=HIGH', '?source=story', '?reportedOnly=yes', '?reportedOnly=TRUE', '?reportedOnly=',
        '?ruleId=bad%20id', '?ruleId=' + 'x'.repeat(65), "?ruleId=x'%20OR%20'1'='1", '?from=2026-12-01', '?from=yesterday',
        '?from=2026-12-01T00:00:00%2B02:00', '?to=2026-13-01T00:00:00Z', '?from=2026-12-05T00:00:00Z&to=2026-12-05T00:00:00Z',
        '?from=2026-12-06T00:00:00Z&to=2026-12-05T00:00:00Z', '?unknown=1', '?limit=1&limit=2', '?severity=low&severity=high'
    ];
    for (const query of bad) {
        const response = await reports(query);
        assert.equal(response.status, 400, query);
        assert.deepEqual(response.body, invalid);
    }
    assert.equal(t.statements.length, before, 'invalid requests never reach the database');
});

test('All values reach the database as parameters, never inside the SQL text', async () => {
    t.statements.length = 0;
    await reports('?reportedOnly=false&ruleId=demo_a&severity=high&source=comment&from=2026-12-01T00:00:00Z&limit=7').expect(200);
    const reportsSql = t.statements.join('\n');
    for (const value of ['demo_a', "'high'", "'comment'", '2026-12-01', 'LIMIT 7']) assert.ok(!reportsSql.includes(value), value);
    t.statements.length = 0;
    await stats('?from=2026-12-01T00:00:00Z').expect(200);
    assert.ok(!t.statements.join('\n').includes('2026-12-01'));
});

test('Reading never writes: no rows, no version change', async () => {
    const [versionBefore, rowsBefore] = [
        await t.query('SELECT "rulesVersion" FROM rules_version', []),
        await t.query('SELECT * FROM flag_events ORDER BY "eventId"', [])
    ];
    await reports('?reportedOnly=false').expect(200);
    await stats().expect(200);
    assert.deepEqual(await t.query('SELECT "rulesVersion" FROM rules_version', []), versionBefore);
    assert.deepEqual(await t.query('SELECT * FROM flag_events ORDER BY "eventId"', []), rowsBefore);
});

// ------------------------------------------------------------------ stats

const zero = { flagCount: 0, reportCount: 0, bySeverity: { low: 0, medium: 0, high: 0 }, topRule: null };

test('Statistics for all of the history match the hand-counted numbers', async () => {
    const response = await stats().expect(200);
    assert.equal(response.headers['cache-control'], 'no-store');
    AdminStatsResponseSchema.parse(response.body);
    // 12 flags (one each, although 16 rule links), 5 reported; low 1, medium 9, high 2.
    // demo_z is in evt_01, 02, 04, 05, Z10, 11 = 6 events; demo_a 5; Low_one 3; demo_support 2.
    assert.deepEqual(response.body, {
        flagCount: 12, reportCount: 5, bySeverity: { low: 1, medium: 9, high: 2 }, topRule: { ruleId: 'demo_z', count: 6 }
    });
});

test('Statistics for a date window, with the boundaries', async () => {
    // 1 Dec to before 4 Dec: evt_01..06. demo_z in 01, 02, 04, 05 = 4. Reported: 02, 03, 06.
    assert.deepEqual((await stats('?from=2026-12-01T00:00:00.000Z&to=2026-12-04T00:00:00.000Z').expect(200)).body, {
        flagCount: 6, reportCount: 3, bySeverity: { low: 1, medium: 4, high: 1 }, topRule: { ruleId: 'demo_z', count: 4 }
    });
    // The single instant of evt_07.
    assert.deepEqual((await stats('?from=2026-12-04T00:00:00.000Z&to=2026-12-04T00:00:00.001Z').expect(200)).body, {
        flagCount: 1, reportCount: 0, bySeverity: { low: 0, medium: 1, high: 0 }, topRule: { ruleId: 'demo_a', count: 1 }
    });
    // From 4 Dec on: evt_07, 08, 09, Z10, a12. Only evt_09 is reported.
    assert.deepEqual((await stats('?from=2026-12-04T00:00:00.000Z').expect(200)).body, {
        flagCount: 5, reportCount: 1, bySeverity: { low: 0, medium: 4, high: 1 }, topRule: { ruleId: 'demo_a', count: 3 }
    });
    // Only the old event.
    assert.deepEqual((await stats('?to=2026-11-01T00:00:00Z').expect(200)).body, {
        flagCount: 1, reportCount: 1, bySeverity: { low: 0, medium: 1, high: 0 }, topRule: { ruleId: 'demo_z', count: 1 }
    });
});

test('A tie for the top rule goes to the smaller ASCII ruleId ("Low_one" before "demo_a")', async () => {
    // 5 to 7 Dec: evt_08 (Low_one, demo_a), 09 (demo_support), Z10 (demo_z, Low_one), a12 (demo_a).
    // Low_one 2, demo_a 2, demo_z 1, demo_support 1. A locale-aware sort would pick demo_a; ASCII picks Low_one.
    assert.deepEqual((await stats('?from=2026-12-05T00:00:00Z&to=2026-12-08T00:00:00Z').expect(200)).body, {
        flagCount: 4, reportCount: 1, bySeverity: { low: 0, medium: 3, high: 1 }, topRule: { ruleId: 'Low_one', count: 2 }
    });
});

test('An event with several rules counts once as a flag and once for each of its rules', async () => {
    // evt_03 and evt_04 share 2 Dec 00:00:00.000: three rule links between two flags.
    const response = await stats('?from=2026-12-02T00:00:00.000Z&to=2026-12-02T00:00:00.001Z').expect(200);
    assert.deepEqual(response.body, {
        flagCount: 2, reportCount: 1, bySeverity: { low: 1, medium: 0, high: 1 },
        // Low_one 1, demo_support 1, demo_z 1: a three-way tie, so the smallest ASCII id wins.
        topRule: { ruleId: 'Low_one', count: 1 }
    });
});

test('An empty window gives zeros and topRule null', async () => {
    assert.deepEqual((await stats('?from=2030-01-01T00:00:00Z').expect(200)).body, zero);
    assert.deepEqual((await stats('?to=2020-01-01T00:00:00Z').expect(200)).body, zero);
    assert.deepEqual((await stats('?from=2026-12-03T23:59:59.998Z&to=2026-12-03T23:59:59.999Z').expect(200)).body, zero);
});

test('Invalid statistics queries are 400', async () => {
    for (const query of ['?limit=5', '?reportedOnly=true', '?from=2026-12-01', '?from=bad', '?from=2026-12-06T00:00:00Z&to=2026-12-05T00:00:00Z',
        '?from=2026-12-05T00:00:00Z&to=2026-12-05T00:00:00Z', '?from=2026-12-01T00:00:00Z&from=2026-12-02T00:00:00Z']) {
        const response = await stats(query);
        assert.equal(response.status, 400, query);
        assert.deepEqual(response.body, invalid);
    }
});

test('Statistics agree with the report list for the same window', async () => {
    for (const window of ['', '?from=2026-12-01T00:00:00Z&to=2026-12-04T00:00:00Z', '?from=2026-12-04T00:00:00Z',
        '?to=2026-12-02T00:00:00Z', '?from=2030-01-01T00:00:00Z']) {
        const [summary, flags, reported] = await Promise.all([
            stats(window).expect(200),
            reports(`${window}${window ? '&' : '?'}reportedOnly=false`).expect(200),
            reports(`${window}${window ? '&' : '?'}reportedOnly=true`).expect(200)
        ]);
        assert.equal(summary.body.flagCount, flags.body.total, window);
        assert.equal(summary.body.reportCount, reported.body.total, window);
    }
});

test('Later rule edits do not rewrite history: old events keep their rules, severity and counts', async () => {
    const before = [(await reports('?reportedOnly=false&limit=100').expect(200)).body, (await stats().expect(200)).body];
    await request(t.app).patch('/admin/rules/demo_z').set('Cookie', cookie).send({ active: false, severity: 'low' }).expect(200);
    await request(t.app).patch('/admin/rules/demo_a').set('Cookie', cookie)
        .send({ category: 'threats', patternsByLanguage: { he: ['חדש'], en: ['fresh'] } }).expect(200);
    const after = [(await reports('?reportedOnly=false&limit=100').expect(200)).body, (await stats().expect(200)).body];
    assert.deepEqual(after, before);
    assert.equal((await reports('?reportedOnly=false&ruleId=demo_z').expect(200)).body.total, 6);
    await request(t.app).patch('/admin/rules/demo_z').set('Cookie', cookie).send({ active: true, severity: 'medium' }).expect(200);
    await request(t.app).patch('/admin/rules/demo_a').set('Cookie', cookie).send({
        category: 'scam', patternsByLanguage: { he: ['פרס מזויף'], en: ['fake prize'] }
    }).expect(200);
});

test('An empty database gives an empty list and zero statistics', async () => {
    const empty = await createAdminTestApp({ now: () => Date.parse('2026-12-21T10:00:00Z'), trustProxy: 1 });
    try {
        const login = await request(empty.app).post('/admin/session').set('X-Forwarded-For', '198.51.100.10')
            .send({ password: testPassword }).expect(204);
        const mine = String(login.headers['set-cookie'][0]).split(';')[0];
        const get = (path: string) => request(empty.app).get(path).set('Cookie', mine).expect(200);
        assert.deepEqual((await get('/admin/reports')).body, { total: 0, items: [] });
        assert.deepEqual((await get('/admin/reports?reportedOnly=false&offset=40')).body, { total: 0, items: [] });
        assert.deepEqual((await get('/admin/stats')).body, zero);
    } finally {
        await empty.close();
    }
});

test('No contact detail or cookie reaches the logs', async context => {
    const log = context.mock.method(console, 'log', () => {});
    await reports('?reportedOnly=false&limit=100').expect(200);
    await stats().expect(200);
    const everything = JSON.stringify(log.mock.calls.map(call => call.arguments));
    assert.ok(log.mock.callCount() >= 2);
    for (const leaked of ['@private_handle', '050-1234567', 'leak@example.org', 'REDACTED', cookie.split('=')[1]]) {
        assert.ok(!everything.includes(leaked), leaked);
    }
});

test('Offsets above the 32-bit integer range give an empty page with the right total, not a 500', async () => {
    for (const offset of [2147483647, 2147483648, 4294967296, Number.MAX_SAFE_INTEGER]) {
        const response = await reports(`?reportedOnly=false&limit=5&offset=${offset}`).expect(200);
        assert.deepEqual(response.body, { total: 12, items: [] }, String(offset));
    }
    assert.deepEqual((await reports(`?offset=${Number.MAX_SAFE_INTEGER}`).expect(200)).body, { total: 5, items: [] });
    await reports(`?offset=${Number.MAX_SAFE_INTEGER + 1}`).expect(400, invalid);
});
