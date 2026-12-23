import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import express from 'express';
import request from 'supertest';
import { PGlite } from '@electric-sql/pglite';
import { RulesResponseSchema } from '@besafe/shared';
import { seed } from '../prisma/data';
import { registerExtensionRoutes } from '../src/extension';
import { registerAnalysis } from '../src/ai/routes';
import { errorHandler } from '../src/middleware/errorHandler';
import { requestLogger } from '../src/middleware/requestLogger';

const db = new PGlite();
const app = express();
app.use(requestLogger, express.json());
let reads = 0;
const { reloadRules, getRules } = registerExtensionRoutes(app, async (sql, params) => {
    if (!params.length) reads++;
    return (await db.query(sql, params)).rows;
});
registerAnalysis(app, {
    getRules, timeoutMs: 1000, cacheTtlMs: 0, escalationThreshold: 0.75,
    callsPerMinute: 0, requestsPerMinute: 10
});
app.use(errorHandler);

before(async () => {
    for (const migration of ['20261217000100_initial', '20261217000200_harden_events', '20261222000100_reader_explanations']) {
        await db.exec(readFileSync(resolve(__dirname, '../prisma/migrations', migration, 'migration.sql'), 'utf8'));
    }
    await seed((sql, params) => db.query(sql, params), 'missing-fixture.json');
});
after(() => db.close());

test('rules share a versioned cache, support 304 and refresh after admin edits', async () => {
    const first = await request(app).get('/rules').expect(200);
    const rules = RulesResponseSchema.parse(first.body);
    assert.deepEqual(rules.items.map(r => r.ruleId), ['demo_z', 'demo_a', 'demo_support']);
    const tag = `"${rules.rulesVersion}"`;
    assert.equal(first.headers.etag, tag);
    await request(app).get('/rules').set('If-None-Match', tag).expect('ETag', tag).expect(304, '');
    assert.equal(reads, 1);
    await db.exec('UPDATE rules SET active = false');
    try {
        await reloadRules();
        const updated = await request(app).get('/rules').set('If-None-Match', tag).expect(200);
        assert.notEqual(updated.headers.etag, tag);
        assert.deepEqual(updated.body.items, []);
    } finally {
        await db.exec('UPDATE rules SET active = true');
        await reloadRules();
    }
});

test('Analysis shares the active rules snapshot without saving events or reports', async () => {
    const analyze = () => request(app).post('/analyze').send({
        text: 'dumb', source: 'dm_draft', languageHint: 'en'
    }).expect(200);
    const before = await db.query('SELECT count(*) FROM flag_events');
    await request(app).get('/rules').expect(200);
    const previousReads = reads;
    assert.deepEqual((await analyze()).body.detection.matchedRuleIds, ['demo_z']);
    assert.equal(reads, previousReads);
    await db.exec(`UPDATE rules SET active = false WHERE "ruleId" = 'demo_z'`);
    try {
        await reloadRules();
        assert.equal((await analyze()).body.detection, null);
        assert.deepEqual((await db.query('SELECT count(*) FROM flag_events')).rows, before.rows);
    } finally {
        await db.exec(`UPDATE rules SET active = true WHERE "ruleId" = 'demo_z'`);
        await reloadRules();
    }
});

const event = {
    eventId: 'evt_1', source: 'comment', language: 'he',
    matchedRuleIds: ['demo_support', 'demo_z']
};
const post = (body: object) => request(app).post('/events').send(body);
const events = async (id: string) =>
    (await db.query<{ severity: string }>('SELECT * FROM flag_events WHERE "eventId" = $1', [id])).rows;
const links = async (id: string) =>
    (await db.query('SELECT "ruleId" FROM flag_event_rules WHERE "eventId" = $1 ORDER BY "matchOrder"', [id])).rows;

test('event stores maximum severity and original order once, including disabled rules', async () => {
    await db.exec(`UPDATE rules SET active=false WHERE "ruleId"='demo_z'`);
    await post(event).expect(204, '');
    const original = await events(event.eventId);
    assert.equal(original.length, 1);
    assert.equal(original[0].severity, 'high');
    await post(event).expect(204, '');
    assert.deepEqual(await events(event.eventId), original);
    assert.deepEqual(await links(event.eventId), event.matchedRuleIds.map(ruleId => ({ ruleId })));
});

test('invalid input never creates an event or logs the supplied text', async t => {
    const log = t.mock.method(console, 'log', () => {});
    for (const invalid of [
        { text: 'private-sentinel' }, { source: 'invalid' }, { matchedRuleIds: ['demo_z', 'unknown'] },
        { matchedRuleIds: ['demo_z', 'demo_z'] }, { severity: 'low' }, { eventId: 'x'.repeat(65) }
    ]) {
        const response = await post({ ...event, eventId: 'invalid', ...invalid }).expect(400);
        assert.doesNotMatch(response.text, /private-sentinel/);
    }
    assert.ok(log.mock.callCount() > 0);
    assert.doesNotMatch(JSON.stringify(log.mock.calls.map(c => c.arguments)), /private-sentinel/);
    assert.deepEqual(await events('invalid'), []);
});

test('a late event preserves the report and fills missing links', async () => {
    await db.exec(`INSERT INTO flag_events
        ("eventId", source, language, severity, "reportedAt", excerpt, "submissionId")
        VALUES ('reported','comment','en','high',now(),'masked','sub_1');
        INSERT INTO flag_event_rules ("eventId","ruleId","matchOrder") VALUES ('reported','demo_support',0)`);
    const original = await events('reported');
    await post({ ...event, eventId: 'reported', matchedRuleIds: ['demo_z', 'demo_a'] }).expect(204);
    assert.deepEqual(await links('reported'), [{ ruleId: 'demo_support' }]);
    await post({ ...event, eventId: 'reported' }).expect(204);
    assert.deepEqual(await events('reported'), original);
    assert.deepEqual(await links('reported'), event.matchedRuleIds.map(ruleId => ({ ruleId })));
});

test('overlapping retries create one event and one ordered set of links', async () => {
    const retry = { ...event, eventId: 'parallel' };
    await Promise.all([post(retry).expect(204), post(retry).expect(204)]);
    assert.equal((await events(retry.eventId)).length, 1);
    assert.deepEqual(await links(retry.eventId), event.matchedRuleIds.map(ruleId => ({ ruleId })));
});

test('a failed rules load can be retried and concurrent reads share the next load', async () => {
    const isolated = express();
    let attempts = 0;
    registerExtensionRoutes(isolated, async () => {
        if (++attempts === 1) throw new Error('database unavailable');
        return [{ rulesVersion: 1, items: [] }];
    });
    isolated.use(errorHandler);
    const get = () => request(isolated).get('/rules');
    await get().expect(500);
    await Promise.all([get().expect(200), get().expect(200)]);
    assert.equal(attempts, 2);
});

test('link insertion failure rolls the whole event back', async () => {
    await db.exec(`ALTER TABLE flag_event_rules ADD CONSTRAINT fail_link
        CHECK ("eventId" <> 'rollback' OR "matchOrder" <> 1)`);
    await post({ ...event, eventId: 'rollback' }).expect(500);
    assert.deepEqual(await events('rollback'), []);
    assert.deepEqual(await links('rollback'), []);
});

test('GET /rules serves the T01 fixture with the database version', async () => {
    const path = resolve(__dirname, '../../docs/mocks/rules.response.json');
    const fixture = JSON.parse(readFileSync(path, 'utf8'));
    for (const rule of fixture.items) rule.readerExplanationsByLanguage ??= rule.explanationsByLanguage;
    await seed((sql, params) => db.query(sql, params), path);
    const { rows } = await db.query<{ rulesVersion: number }>('SELECT "rulesVersion" FROM rules_version');
    await reloadRules();
    await request(app).get('/rules').expect(200, { ...fixture, rulesVersion: rows[0].rulesVersion });
});
