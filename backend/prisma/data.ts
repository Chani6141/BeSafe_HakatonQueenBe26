import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MatchedRuleIdsSchema, RulesResponseSchema } from '@besafe/shared';

// Shared by the event and report-first write paths. Preserve browser ranking.
export function orderedMatches(ids: string[]) {
  return MatchedRuleIdsSchema.parse(ids).map((ruleId, matchOrder) => ({ ruleId, matchOrder }));
}

const placeholders = [
  ['demo_z', 'harassment', 'medium', 'טיפש', 'dumb', 'עלבון אישי', 'Personal insult'],
  ['demo_a', 'scam', 'medium', 'פרס מזויף', 'fake prize', 'חשד להונאה', 'Possible scam'],
  ['demo_support', 'self_harm', 'high', 'לפגוע בעצמי', 'hurt myself', 'אפשר לפנות לאדם שסומכים עליו', 'Consider talking to someone you trust'],
].map(([ruleId, category, severity, he, en, heText, enText]) => ({
  ruleId, category, severity, patternsByLanguage: { he: [he], en: [en] },
  explanationsByLanguage: { he: heText, en: enText },
  alternativesByLanguage: { he: [], en: [] },
}));

type Run = (sql: string, params: unknown[]) => Promise<unknown>;

export async function seed(run: Run, path = resolve(__dirname, '../../docs/rules/seed-rules.json')) {
  const real = existsSync(path);
  const data = real ? JSON.parse(readFileSync(path, 'utf8')) : placeholders;
  const { items } = RulesResponseSchema.parse(Array.isArray(data) ? { items: data, rulesVersion: 0 } : data);
  const demos = placeholders.map(rule => rule.ruleId);
  if (real && (!items.length || items.some(rule => demos.includes(rule.ruleId)))) {
    throw new Error('Expected nonempty T15 rules with non-demo IDs');
  }
  if (real) {
    await run(`UPDATE rules SET active=false, "updatedAt"=NOW()
      WHERE active AND "ruleId" = ANY($1::text[])`, [demos]);
  }
  for (const [index, rule] of items.entries()) {
    await run(`INSERT INTO rules ("ruleId", category, severity, "patternsByLanguage",
      "explanationsByLanguage", "alternativesByLanguage", "sortOrder", "readerExplanationsByLanguage")
      SELECT $1,$2::"Category",$3::"Severity",$4::jsonb,$5::jsonb,$6::jsonb,$7::int,$10::jsonb
      WHERE $8::boolean OR NOT EXISTS (SELECT 1 FROM rules WHERE "ruleId" <> ALL($9::text[]))
      ON CONFLICT ("ruleId") DO NOTHING`,
      [rule.ruleId, rule.category, rule.severity, JSON.stringify(rule.patternsByLanguage),
       JSON.stringify(rule.explanationsByLanguage), JSON.stringify(rule.alternativesByLanguage), index, real, demos,
       JSON.stringify(rule.readerExplanationsByLanguage ?? rule.explanationsByLanguage)]);
  }
}

export const cleanup = `DELETE FROM flag_events WHERE "createdAt" < NOW() - INTERVAL '720 hours'`;
export const activeRules = `SELECT "ruleId", category, severity, "patternsByLanguage",
  "explanationsByLanguage", COALESCE("readerExplanationsByLanguage", "explanationsByLanguage") AS "readerExplanationsByLanguage", "alternativesByLanguage" FROM rules
  WHERE active ORDER BY "sortOrder", "ruleId" COLLATE "C"`;
