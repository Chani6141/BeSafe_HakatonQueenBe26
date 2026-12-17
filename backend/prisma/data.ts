import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { RulesResponseSchema } from '@besafe/shared';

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
  const data = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : placeholders;
  const { items } = RulesResponseSchema.parse(Array.isArray(data) ? { items: data, rulesVersion: 0 } : data);
  for (const [index, rule] of items.entries()) {
    await run(`INSERT INTO rules ("ruleId", category, severity, "patternsByLanguage",
      "explanationsByLanguage", "alternativesByLanguage", "sortOrder")
      VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT ("ruleId") DO NOTHING`,
      [rule.ruleId, rule.category, rule.severity, JSON.stringify(rule.patternsByLanguage),
       JSON.stringify(rule.explanationsByLanguage), JSON.stringify(rule.alternativesByLanguage), index]);
  }
}

export const cleanup = `DELETE FROM flag_events WHERE "createdAt" < NOW() - INTERVAL '720 hours'`;
export const activeRules = `SELECT "ruleId", category, severity, "patternsByLanguage",
  "explanationsByLanguage", "alternativesByLanguage" FROM rules
  WHERE active ORDER BY "sortOrder", "ruleId" COLLATE "C"`;
