import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalize,
  detectLanguage,
  buildPattern,
  compileRules,
  matchText,
  type Rule,
} from '../src/index.js';

// Small rule set for the tests. Real rules come from T15.
const rules: Rule[] = [
  {
    ruleId: 'harass_1',
    category: 'harassment',
    severity: 'medium',
    patternsByLanguage: { he: ['טיפש'], en: ['dumb'] },
    explanationsByLanguage: { he: 'עלבון בינוני', en: 'medium insult' },
    alternativesByLanguage: { he: ['אני לא מסכים'], en: ['I disagree'] },
  },
  {
    ruleId: 'harass_2',
    category: 'harassment',
    severity: 'high',
    patternsByLanguage: { he: ['מטומטם', 'אידיוט'], en: ['idiot', 'c++ idiot'] },
    explanationsByLanguage: { he: 'עלבון חמור', en: 'serious insult' },
    alternativesByLanguage: { he: ['בוא נדבר יפה'], en: ["let's talk nicely"] },
  },
  {
    ruleId: 'harass_3',
    category: 'harassment',
    severity: 'medium',
    patternsByLanguage: { he: ['מגעיל'], en: ['gross'] },
    explanationsByLanguage: { he: 'עלבון', en: 'insult' },
    alternativesByLanguage: { he: ['לא אהבתי'], en: ["I didn't like it"] },
  },
  {
    ruleId: 'self_1',
    category: 'self_harm',
    severity: 'high',
    patternsByLanguage: { he: ['להתאבד'], en: ['kill myself'] },
    explanationsByLanguage: { he: 'פגיעה עצמית', en: 'self harm' },
    alternativesByLanguage: { he: [], en: [] },
  },
];
const compiled = compileRules(rules);
const flagged = (text: string) => matchText(text, compiled, 'comment').matched;

test('normalize', () => {
  assert.equal(normalize('HELLO'), 'hello');
  assert.equal(normalize('1d10t'), 'idiot');
  assert.equal(normalize('p@ss'), 'pass');
  assert.equal(normalize('אידיוטטטט'), 'אידיוט');
  assert.equal(normalize('מְטוּמְטָם'), 'מטומטמ');
  assert.equal(normalize('cool'), 'cool');
  assert.equal(normalize(null as unknown as string), '');
});

test('detectLanguage', () => {
  assert.equal(detectLanguage('שלום עולם'), 'he');
  assert.equal(detectLanguage('hello world'), 'en');
  assert.equal(detectLanguage('אתה אידיוט idiot'), 'he'); // more Hebrew letters than English
  assert.equal(detectLanguage('אתה idiot'), 'en'); // more English letters than Hebrew
  assert.equal(detectLanguage('12345'), 'en');
  assert.equal(detectLanguage('אב ab'), 'he');
});

test('buildPattern: a single keyword', () => {
  assert.ok(buildPattern('אידיוט', 'he').test(normalize('האידיוט')));
  assert.ok(buildPattern('idiot', 'en').test('you idiot!'));
  assert.ok(!buildPattern('idiot', 'en').test('idiotic'));
});

test('Hebrew forms of מטומטם (spec table)', () => {
  for (const text of [
    'מטומטם',
    'אתה מטומטם!',
    'מטומטמת',
    'מטומטמים',
    'מטומטמות',
    'המטומטם',
    'והמטומטם',
    'שהמטומטמת',
    'מטמטם',
    'מטומטםםם',
    'מְטוּמְטָם',
    'ה-אידיוט',
  ]) {
    assert.ok(flagged(text), text);
  }
});

test('English and word boundaries', () => {
  assert.ok(flagged('You IDIOT'));
  assert.ok(flagged('you are an 1d10t'));
  assert.ok(flagged('idiiiiot'));
  assert.ok(flagged('c++ idiot'));
  assert.ok(flagged('I want to kill myself'));
  assert.ok(!flagged('ididiot'));
  assert.ok(!flagged('idiotic'));
  assert.ok(!flagged('לאידיוטיזם'));
  assert.ok(!flagged('וההמטומטם'));
});

test('healthy texts are not flagged', () => {
  for (const text of ['מלך', 'יום יפה היום', 'hello world', '', '   ']) {
    assert.ok(!flagged(text), text);
  }
  assert.deepEqual(matchText(null as unknown as string, compiled, 'comment').matchedRuleIds, []);
  assert.equal(matchText('', compiled, 'post').severity, null);
});

test('severity, category and order of ties', () => {
  const r = matchText('אתה טיפש מגעיל אידיוט', compiled, 'comment');
  assert.equal(r.severity, 'high');
  assert.equal(r.category, 'harassment');
  // high first, then the two medium rules in the fixed rule order
  assert.deepEqual(r.matchedRuleIds, ['harass_2', 'harass_1', 'harass_3']);
  assert.deepEqual(r.explanations, ['עלבון חמור', 'עלבון בינוני', 'עלבון']);
});

test('alternatives only for dm_draft, in the text language', () => {
  assert.deepEqual(matchText('אתה אידיוט', compiled, 'comment').alternatives, []);
  assert.deepEqual(matchText('אתה אידיוט', compiled, 'post').alternatives, []);
  assert.deepEqual(matchText('אתה אידיוט', compiled, 'dm_incoming').alternatives, []);
  assert.deepEqual(matchText('אתה אידיוט', compiled, 'dm_draft').alternatives, ['בוא נדבר יפה']);
  assert.deepEqual(matchText('you idiot', compiled, 'dm_draft').alternatives, ["let's talk nicely"]);
  assert.deepEqual(matchText('you idiot', compiled, 'comment').explanations, ['serious insult']);
});

test('self-harm rules never offer alternatives', () => {
  assert.deepEqual(matchText('להתאבד', compiled, 'dm_draft').alternatives, []);
  assert.equal(matchText('להתאבד', compiled, 'dm_draft').category, 'self_harm');
});

test('any self-harm match suppresses draft alternatives regardless of rank', () => {
  for (const text of ['idiot kill myself', 'dumb kill myself']) {
    const result = matchText(text, compiled, 'dm_draft');
    assert.equal(result.matchedRuleIds.length, 2);
    assert.ok(result.matchedRuleIds.includes('self_1'));
    assert.deepEqual(result.alternatives, []);
  }
});

test('draft alternatives follow input order on ties and deduplicate before UI truncation', () => {
  const ordered = compileRules([...rules].reverse().map(rule => ({
    ...rule,
    alternativesByLanguage: { he: [], en: [rule.ruleId, 'shared'] },
  })));
  const result = matchText('שלום idiot dumb gross', ordered, 'dm_draft');
  assert.deepEqual(result.matchedRuleIds, ['harass_2', 'harass_3', 'harass_1']);
  assert.deepEqual(result.alternatives, ['harass_2', 'shared', 'harass_3', 'harass_1']);
});

test('bad rules do not break matching', () => {
  const bad = compileRules([
    {
      ruleId: 'bad_1',
      category: 'scam',
      severity: 'low',
      patternsByLanguage: { he: [''], en: ['   '] },
      explanationsByLanguage: { he: 'a', en: 'a' },
      alternativesByLanguage: { he: [], en: [] },
    },
    {
      ruleId: 'bad_2',
      category: 'scam',
      severity: 'low',
      patternsByLanguage: { he: ['מילה'] } as unknown as Rule['patternsByLanguage'],
      explanationsByLanguage: { he: 'a', en: 'a' },
      alternativesByLanguage: { he: [], en: [] },
    },
  ]);
  assert.equal(matchText('hello world', bad, 'comment').matched, false);
  assert.equal(matchText('שלום עולם', bad, 'comment').matched, false);
  assert.equal(matchText('מילה', bad, 'comment').matched, true);
});

// One single timing is noisy (the computer sometimes pauses for cleanup),
// so we time many runs and look at the median.
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

test('performance: 500 chars under 5 ms, 50 comments in a row', () => {
  // the biggest rule set the API allows: 50 rules x 50 keywords per language
  const big = compileRules(
    Array.from({ length: 50 }, (_, i) => ({
      ruleId: 'p' + i,
      category: 'scam' as const,
      severity: 'low' as const,
      patternsByLanguage: {
        he: Array.from({ length: 50 }, (_, j) => 'מילה' + i + 'א' + j),
        en: Array.from({ length: 50 }, (_, j) => 'word' + i + 'x' + j),
      },
      explanationsByLanguage: { he: 'a', en: 'a' },
      alternativesByLanguage: { he: [], en: [] },
    })),
  );
  const texts = [
    'שלום עולם יפה '.repeat(40).slice(0, 500),
    'hello world today '.repeat(40).slice(0, 500),
  ];
  for (const text of texts) {
    for (let i = 0; i < 3; i++) matchText(text, big, 'comment'); // warm-up
    const runs: number[] = [];
    for (let i = 0; i < 21; i++) {
      const start = performance.now();
      matchText(text, big, 'comment');
      runs.push(performance.now() - start);
    }
    assert.ok(median(runs) < 5, 'a 500-char text took ' + median(runs) + ' ms (median)');
  }
  const start50 = performance.now();
  for (let i = 0; i < 50; i++) matchText(texts[0]!, big, 'comment');
  assert.ok(performance.now() - start50 < 250, '50 texts in a row took 250 ms or more');
});
