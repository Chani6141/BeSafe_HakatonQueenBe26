import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import express from 'express';
import request from 'supertest';
import { seed } from '../prisma/data';
import { registerExtensionRoutes } from '../src/extension';
import { registerReports } from '../src/reports';
import { errorHandler } from '../src/middleware/errorHandler';
import { requestLogger } from '../src/middleware/requestLogger';

const db = new PGlite();
const app = express();
app.use(requestLogger, express.json());
registerExtensionRoutes(app, async (sql, params) => (await db.query(sql, params)).rows);
registerReports(app, work => db.transaction(tx => work(async (sql, params) => {
    assert.doesNotMatch(JSON.stringify(params), /@demo|050-123|example\.org|202-555-0123|privateSentinel|private_author/);
    return (await tx.query(sql, params)).rows;
})));
app.use(errorHandler);

before(async () => {
    const dir = resolve(__dirname, '../prisma/migrations');
    for (const migration of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory())) {
        await db.exec(readFileSync(resolve(dir, migration.name, 'migration.sql'), 'utf8'));
    }
    await seed((sql, params) => db.query(sql, params), 'missing-fixture.json');
});
after(() => db.close());

const report = (id: string) => ({
    eventId: id, submissionId: 'rep_' + id, source: 'comment',
    text: 'את מטומטמת @demo', matchedRuleIds: ['demo_support', 'demo_z']
});
const send = (body: object) => request(app).post('/reports').send(body);
const event = (id: string) => request(app).post('/events').send({
    eventId: id, source: 'comment', language: 'en', matchedRuleIds: report(id).matchedRuleIds
});
const read = async (id: string) => (await db.query<{
    excerpt: string; severity: string; language: string; createdAt: Date; reportedAt: Date;
    submissionId: string; ids: string[];
}>(`SELECT e.*, ARRAY(SELECT "ruleId" FROM flag_event_rules WHERE "eventId"=$1
    ORDER BY "matchOrder") AS ids FROM flag_events e WHERE "eventId"=$1`, [id])).rows[0];

test('report after event preserves metadata and masks contacts before SQL and logging', async t => {
    const log = t.mock.method(console, 'log', () => {});
    await event('after').expect(204);
    const before = await read('after');
    await send({ ...report('after'), username: 'private_author', text: '@demo demo@example.org 050-1234567, +1 202-555-0123' })
        .expect(200, { reported: true, eventId: 'after' });
    const saved = await read('after');
    assert.equal(saved.excerpt, '[REDACTED] [REDACTED] [REDACTED], [REDACTED]');
    assert.deepEqual(saved.createdAt, before.createdAt);
    assert.equal(saved.language, 'en');
    assert.ok(saved.reportedAt);
    assert.doesNotMatch(JSON.stringify(log.mock.calls.map(c => c.arguments)), /@demo|example\.org|050-1234567|private_author/);
});

test('invisible separators and multiline numbers are removed before database writes', async () => {
    await send({ ...report('pasted'), text: 'privateSentinel\u200f@example.org @de\u200bmo 050-123\n4567' })
        .expect(200, { reported: true, eventId: 'pasted' });
    assert.equal((await read('pasted')).excerpt, '[REDACTED] [REDACTED] [REDACTED]');
});

test('report first computes severity and language, then survives a late T08 event', async () => {
    await send(report('first')).expect(200);
    const saved = await read('first');
    assert.equal(saved.severity, 'high');
    assert.equal(saved.language, 'he');
    assert.deepEqual(saved.ids, report('first').matchedRuleIds);
    assert.equal(saved.excerpt, 'את מטומטמת [REDACTED]');
    await event('first').expect(204);
    assert.deepEqual(await read('first'), saved);
});

test('omitted eventId uses submissionId, retains the match in a bounded Unicode excerpt', async () => {
    const body = { ...report('fallback'), eventId: undefined, text: '🙂'.repeat(450) + ' dumb' };
    await send(body).expect(200, { reported: true, eventId: body.submissionId });
    assert.equal((await read(body.submissionId)).excerpt, '🙂'.repeat(195) + ' dumb');
});

test('concurrent retries and a second submission preserve the first report', async () => {
    const body = report('retry');
    await Promise.all([send(body).expect(200), send(body).expect(200)]);
    const saved = await read('retry');
    await send(body).expect(200, { reported: true, eventId: 'retry' });
    await send({ ...body, submissionId: 'other', text: 'different' }).expect(200);
    assert.deepEqual(await read('retry'), saved);
    await send({ ...body, eventId: 'different' }).expect(400);
    assert.equal(await read('different'), undefined);
});

test('invalid reports and conflicting metadata cannot change an event', async () => {
    await event('invalid').expect(204);
    const before = await read('invalid');
    for (const change of [
        { source: 'dm_draft' }, { source: 'post' }, { text: '  ' }, { text: 'a'.repeat(5001) },
        { submissionId: undefined }, { eventId: null }, { matchedRuleIds: ['unknown'] },
        { matchedRuleIds: ['demo_z'] }, { severity: 'high' }
    ]) await send({ ...report('invalid'), ...change }).expect(400);
    assert.deepEqual(await read('invalid'), before);
});

test('link failure rolls back the report and event together', async () => {
    await db.exec(`ALTER TABLE flag_event_rules ADD CONSTRAINT fail_report_link
        CHECK ("eventId" <> 'rollback' OR "matchOrder" <> 1)`);
    await send(report('rollback')).expect(500);
    assert.equal(await read('rollback'), undefined);
});
