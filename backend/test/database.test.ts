import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { pgOptions, prismaUrl } from '../prisma/connection';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { activeRules, cleanup, orderedMatches, seed } from '../prisma/data';
import { RulesResponseSchema } from '@besafe/shared';

const harden = readFileSync(resolve(__dirname, '../prisma/migrations/20261217000200_harden_events/migration.sql'), 'utf8');

test('reader migration preserves existing writer edits and refreshes old caches', async t => {
  const db = new PGlite();
  t.after(() => db.close());
  const migration = (name: string) => readFileSync(resolve(__dirname, '../prisma/migrations', name, 'migration.sql'), 'utf8');
  await db.exec(migration('20261217000100_initial'));
  await db.exec(harden);
  await db.exec(`INSERT INTO rules ("ruleId", category, severity, "patternsByLanguage", "explanationsByLanguage", "alternativesByLanguage")
    SELECT id, 'harassment', 'medium', '{"he":["א"],"en":["a"]}', '{"he":"ערוך","en":"Edited"}', '{"he":[],"en":[]}'
    FROM (VALUES ('harassment_insults'), ('custom')) AS input(id)`);
  await db.exec(migration('20261222000100_reader_explanations'));
  const rows = RulesResponseSchema.parse({ rulesVersion: 4, items: (await db.query(activeRules)).rows }).items;
  assert.equal(rows.length, 2);
  for (const row of rows) assert.equal(row.explanationsByLanguage.en, 'Edited');
  assert.equal(rows[0].readerExplanationsByLanguage?.en, 'Edited');
  assert.match(rows[1].readerExplanationsByLanguage!.en, /This wording can hurt/);
  assert.deepEqual((await db.query('SELECT "rulesVersion" FROM rules_version')).rows, [{ rulesVersion: 4 }]);
});

test('Supabase uses verified TLS even with insecure query defaults', () => {
  const url = 'postgresql://db.example.supabase.co:5432/postgres?sslmode=disable';
  const options = pgOptions(prismaUrl(url));
  assert.ok(typeof options.ssl === 'object' && options.ssl.rejectUnauthorized);
  assert.ok(options.ssl.ca);
  assert.equal(new URL(options.connectionString!).search, '');
  assert.equal(new URL(prismaUrl(url)).searchParams.get('sslaccept'), 'strict');
  assert.equal(new URL(prismaUrl(url)).searchParams.get('sslmode'), 'require');
});

test('match links preserve input order and reject duplicate IDs', () => {
  assert.deepEqual(orderedMatches(['z','a']), [{ruleId:'z', matchOrder:0}, {ruleId:'a', matchOrder:1}]);
  assert.throws(() => orderedMatches(['a','a']));
});

test('T05 migration, browser ordering, privacy and retention on an empty database', async t => {
  const db = new PGlite();
  t.after(async () => db.close());
  await db.exec(readFileSync(resolve(__dirname, '../prisma/migrations/20261217000100_initial/migration.sql'), 'utf8'));
  await db.exec(readFileSync(resolve(__dirname, '../prisma/migrations/20261222000100_reader_explanations/migration.sql'), 'utf8'));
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
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; GRANT ALL ON rules, flag_events, rules_version, flag_event_rules TO anon, authenticated');
  await db.exec(harden);
  for (const role of ['anon', 'authenticated']) {
    const grants = await db.query(`SELECT table_name FROM information_schema.role_table_grants WHERE grantee=$1`, [role]);
    assert.equal(grants.rows.length, 0);
  }
  await assert.rejects(db.exec('DELETE FROM rules_version'), { code: '23514' });
  await assert.rejects(db.exec('TRUNCATE rules_version'), { code: '23514' });
  await db.exec(`UPDATE rules SET severity='high' WHERE "ruleId"='demo_z'`);
  assert.deepEqual(await version(), { rulesVersion: 5 });
  const history = await db.query(`SELECT "ruleId" FROM flag_event_rules WHERE "eventId"='first' ORDER BY "matchOrder"`);
  assert.deepEqual(history.rows, [{ruleId:'demo_a'}, {ruleId:'demo_z'}]);
  await assert.rejects(db.exec("INSERT INTO flag_event_rules VALUES ('evt','demo_a',0)"), { code: '23505' });
  await assert.rejects(db.exec("INSERT INTO flag_event_rules VALUES ('evt','demo_a',50)"), { code: '23514' });
  await db.exec(cleanup);
  assert.deepEqual((await db.query('SELECT "eventId" FROM flag_events')).rows, [{ eventId: 'evt' }]);
  assert.deepEqual((await db.query('SELECT "eventId" FROM flag_event_rules')).rows, [{ eventId: 'evt' }]);
  await db.exec('ALTER TABLE rules_version DISABLE TRIGGER preserve_version; DELETE FROM rules_version');
  await assert.rejects(db.exec('UPDATE rules SET active=false'), {code: '23514'});
  assert.equal((await db.query(activeRules)).rows.length, 3);
});

test('T15 transition is atomic, preserves historical links and enforces the active limit', async t => {
  const db = new PGlite();
  t.after(async () => db.close());
  await db.exec(readFileSync(resolve(__dirname, '../prisma/migrations/20261217000100_initial/migration.sql'), 'utf8'));
  await db.exec(readFileSync(resolve(__dirname, '../prisma/migrations/20261222000100_reader_explanations/migration.sql'), 'utf8'));
  await db.exec(harden);
  const dir = mkdtempSync(resolve(tmpdir(), 'besafe-seed-'));
  const file = resolve(dir, 'rules.json');
  t.after(() => { unlinkSync(file); rmdirSync(dir); });
  const load = () => db.transaction(tx => seed((sql, args) => tx.query(sql, args), file));
  await load();
  const template = (await db.query<Record<string, unknown>>(activeRules)).rows[0];
  const items = Array.from({length:50}, (_, i) => ({...template, ruleId:'real_'+i}));
  writeFileSync(file, JSON.stringify(items));
  await db.exec(`INSERT INTO flag_events ("eventId",source,language,severity) VALUES ('old','post','en','medium');
    INSERT INTO flag_event_rules VALUES ('old','demo_z',0);
    INSERT INTO rules SELECT 'extra',category,severity,active,"patternsByLanguage","explanationsByLanguage","alternativesByLanguage",99,NOW() FROM rules LIMIT 1`);
  await assert.rejects(load(), {code:'23514'});
  assert.equal((await db.query(activeRules)).rows.length, 4);
  await db.exec("UPDATE rules SET active=false WHERE \"ruleId\"='extra'");
  await load();
  await load();
  const result = (await db.query(activeRules)).rows;
  assert.equal(result.length, 50);
  RulesResponseSchema.parse({rulesVersion: 1, items: result});
  assert.deepEqual((await db.query('SELECT "ruleId" FROM flag_event_rules')).rows, [{ruleId:'demo_z'}]);
});
