import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { metrics, meetsTarget, enforceTargetsAt } from './metrics.js';
import { parse } from 'csv-parse/sync';
import { compileRules, matchText, type Source } from '../../packages/rule-engine/src/index.js';
import { createRequire } from 'node:module';
const shared: typeof import('../../packages/shared/src/index.js') = createRequire(import.meta.url)(
  '../../packages/shared/src/index.ts',
);

const file = (path: string) => new URL(path, import.meta.url);
const check20 = process.argv.slice(2).join(' ') === '--check20';
const seed = '../rules/seed-rules.json';
const path = !check20 && existsSync(file(seed)) ? seed : '../mocks/rules.response.json';
const data = JSON.parse(readFileSync(file(path), 'utf8'));
const rules = compileRules(
  shared.RulesResponseSchema.parse(Array.isArray(data) ? { items: data, rulesVersion: 0 } : data)
    .items,
);
if (!rules.length) throw Error('Empty rules');

const groups = ['HARM', 'SAFE', 'FORM', 'RED', 'EDGE'];
const args = process.argv.slice(2).map((s) => s.toUpperCase());
if (args.includes('ALL') && args.length > 1) throw Error('Use all by itself');
const selected = check20
  ? ['HARM', 'SAFE']
  : args.length && !args.includes('ALL')
    ? [...new Set(args)]
    : groups;
const rows: Record<string, string>[] = parse(readFileSync(file('dataset.csv'), 'utf8'), {
  columns: true,
  bom: true,
});
const ids = new Set<string>();
for (const r of rows) {
  if (
    !/^[A-Z0-9]+(?:-[A-Z0-9]+)+$/.test(r.id) || !groups.includes(r.id.split('-')[0]) ||
    ids.has(r.id) ||
    !['yes', 'no'].includes(r.should_be_flagged) ||
    !['he', 'en'].includes(r.language) ||
    !['comment', 'post', 'dm_incoming', 'dm_draft'].includes(r.source) ||
    r.text === undefined ||
    (r.id.startsWith('HARM-') && r.should_be_flagged !== 'yes') ||
    (r.id.startsWith('SAFE-') && r.should_be_flagged !== 'no') ||
    (r.should_be_flagged === 'no'
      ? r.expected_rule !== 'none' || r.expected_severity !== 'none'
      : !shared.SeveritySchema.safeParse(r.expected_severity).success ||
        !r.expected_rule?.split('|').every(c => shared.CategorySchema.safeParse(c).success))
  ) {
    throw Error('Invalid or duplicate row ' + r.id);
  }
  ids.add(r.id);
}

const enforceTargets = !check20 && enforceTargetsAt(Date.now());
const report = [
  '## T17 dataset',
  '',
  'Rules: ' + path + (check20 ? ' (hand count)' : path === seed ? '' : ' (mock only, T15 seed missing)'),
  '',
];
// Never let a missing or deleted seed silently turn a required CI check green.
let failed = enforceTargets && path !== seed;
if (failed) report.push('**FAIL** Missing docs/rules/seed-rules.json. Mock rates are diagnostic only.', '');
const handHits = new Set(['HARM-HE-HAR-01', 'HARM-HE-HAR-02']);
const counts = { HARM: { total: 0, flagged: 0 }, SAFE: { total: 0, flagged: 0 } };
let total = 0;
let exact = 0;
for (const group of selected) {
  const subset = rows.filter(
    (r) =>
      r.id.startsWith(group + '-') &&
      (!check20 || /^(HARM-HE-HA[RT]-0[1-5]|SAFE-HE-(0[1-9]|10))$/.test(r.id)),
  );
  if (!subset.length || !groups.includes(group)) throw Error('Unknown or empty group ' + group);
  const misses = new Map<string, string[]>();
  let flagged = 0;
  let passed = 0;
  for (const r of subset) {
    const result = matchText(r.text, rules, r.source as Source);
    if (check20 && result.matched !== handHits.has(r.id)) {
      throw Error('Hand count mismatch at ' + r.id);
    }
    if (result.matched) flagged++;
    const actual =
      result.displayCategories
        .map((c) => c.category)
        .sort()
        .join('|') || 'none';
    const expected = r.expected_rule.split('|').sort().join('|');
    const differences = [
      result.matched !== (r.should_be_flagged === 'yes') && (result.matched ? 'FP' : 'FN'),
      result.language !== r.language && `language=${result.language} expected ${r.language}`,
      (result.severity ?? 'none') !== r.expected_severity && `severity=${result.severity ?? 'none'} expected ${r.expected_severity}`,
      actual !== expected && `categories=${actual} expected ${expected}`,
    ].filter(Boolean);
    if (!differences.length) {
      passed++;
      continue;
    }
    const category = expected === 'none' ? actual : expected;
    if (!misses.has(category)) misses.set(category, []);
    misses.get(category)!.push(r.id + ' (' + differences.join(', ') + ')');
  }
  const n = subset.length;
  total += n;
  exact += passed;
  report.push('- ' + group + ': ' + passed + '/' + n + ' exact matches');
  if (group === 'HARM' || group === 'SAFE') {
    const harm = group === 'HARM';
    counts[group] = { total: n, flagged };
    const ok = meetsTarget(group, flagged, n);
    if (check20) {
      if (n !== 10 || flagged !== (harm ? 2 : 0)) throw Error('Hand count mismatch: ' + group);
    } else if (enforceTargets) failed ||= !ok;
    if (check20) report.push('  - Hand count verified: ' + flagged + '/' + n);
    else
      report.push(
        '  - ' +
          (harm ? 'Catch rate' : 'False alarms') +
          ': ' +
          flagged +
          '/' +
          n +
          ' (' +
          ((100 * flagged) / n).toFixed(2) +
          '%) ' +
          (path !== seed ? 'MOCK' : enforceTargets ? (ok ? 'PASS' : 'FAIL') : ok ? 'INFO' : 'WARN') +
          (harm ? ' (minimum 85%)' : ' (maximum 10%)'),
      );
  }
  for (const [category, items] of misses) report.push('  - ' + category + ': ' + items.join(', '));
}
const { HARM, SAFE } = counts;
const overview = [`Exact matches across selected rows: ${exact}/${total} (${total - exact} differences)`, ''];
if (HARM.total && SAFE.total) {
  const { tp, tn, fp, fn, precision, recall } = metrics(HARM.total, SAFE.total, HARM.flagged, SAFE.flagged);
  const percent = (rate: number | null) => rate === null ? 'N/A' : (100 * rate).toFixed(2) + '%';
  overview.push(
    `HARM + SAFE only: TP ${tp}, TN ${tn}, FP ${fp}, FN ${fn}. ` +
    `Precision ${percent(precision)}, Recall ${percent(recall)}.`, '',
  );
}
report.splice(4, 0, ...overview);
const summary = report.join('\n') + '\n';
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
if (process.env.QA_REPORT) appendFileSync(process.env.QA_REPORT, summary);
if (failed) process.exitCode = 1;
