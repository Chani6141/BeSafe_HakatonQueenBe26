import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { activeRules, cleanup, seed } from '../prisma/data';
import { RulesResponseSchema } from '@besafe/shared';

test('T05 migration, browser ordering, privacy and retention on an empty database', async t => {
  const db = new PGlite();
  t.after(async () => db.close());
  await db.exec(readFileSync(resolve(__dirname, '../prisma/migrations/20261217000100_initial/migration.sql'), 'utf8'));
  const load = () => seed((sql, args) => db.query(sql, args), 'missing-fixture.json');
  await load();
  await load();
  const version = async () => (await db.query('SELECT "rulesVersion" FROM rules_version')).rows[0];
  assert.deepEqual(await version(), { rulesVersion: 3 });
  const response = RulesResponseSchema.parse({ rulesVersion: 3, items: (await db.query(activeRules)).rows });
  assert.deepEqual(response.items.map(r => r.ruleId), ['demo_z', 'demo_a', 'demo_support']);
  await db.exec(`UPDATE rules SET "sortOrder" = 0 WHERE "ruleId" = 'demo_a'`);
  assert.deepEqual(await version(), { rulesVersion: 4 });
  assert.equal((await db.query<{ruleId:string}>(activeRules)).rows[0].ruleId, 'demo_a');
  const insert = `INSERT INTO flag_events ("eventId", source, language, severity)
    VALUES ('evt', 'dm_incoming', 'he', 'medium')`;
  await db.exec(insert);
  await assert.rejects(db.exec(insert), { code: '23505' });
  await assert.rejects(db.exec("UPDATE flag_events SET excerpt='private'"), { code: '23514' });
  const report = `INSERT INTO flag_events ("eventId", source, language, severity, "reportedAt", excerpt, "submissionId")
    VALUES ('first', 'post', 'en', 'high', NOW(), 'masked', 'sub')`;
  await db.exec(report);
  await assert.rejects(db.exec(report.replace('first', 'second')), { code: '23505' });
  await assert.rejects(db.exec("UPDATE flag_events SET source='dm_draft' WHERE \"eventId\"='first'"), { code: '23514' });
  await db.exec(`INSERT INTO flag_event_rules VALUES ('first','demo_z'), ('first','demo_a'), ('evt','demo_z');
    UPDATE flag_events SET "createdAt"=NOW()-INTERVAL '31 days' WHERE "eventId"='first'`);
  await db.exec(cleanup);
  assert.deepEqual((await db.query('SELECT "eventId" FROM flag_events')).rows, [{ eventId: 'evt' }]);
  assert.deepEqual((await db.query('SELECT "eventId" FROM flag_event_rules')).rows, [{ eventId: 'evt' }]);
});
