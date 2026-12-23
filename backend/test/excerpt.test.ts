import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Rule } from '@besafe/shared';
import { createReportExcerpt } from '../src/excerpt';

const rule: Rule = {
    ruleId: 'demo', category: 'harassment', severity: 'medium',
    patternsByLanguage: { he: ['מטומטם'], en: ['idiot'] },
    explanationsByLanguage: { he: 'עלבון', en: 'insult' },
    alternativesByLanguage: { he: [], en: [] }
};
const padding = 'word '.repeat(70);

test('short reports keep the full masked message', async () => {
    assert.equal(await createReportExcerpt('את מטומטמת @demo', [rule]), 'את מטומטמת [REDACTED]');
});

test('centers the first occurrence of the highest ranked rule across both languages', async () => {
    const other = { ...rule, ruleId: 'other', patternsByLanguage: { he: ['אחר'], en: ['other'] } };
    const text = 'other ' + padding + 'idiot ' + padding + 'מטומטם';
    const excerpt = await createReportExcerpt(text, [rule, other]);
    assert.equal(excerpt.indexOf('idiot'), 98);
    assert.equal(excerpt.length, 200);
    assert.equal((await createReportExcerpt(text, [other, rule])).slice(0, 5), 'other');
});

test('tracks niqqud, repetitions and mask length changes before the match', async () => {
    const prefix = 'אָ'.repeat(250) + ' demo.user@example.com @a 050-1234567 ';
    const excerpt = await createReportExcerpt(prefix + 'מְטוּמטם ' + padding, [rule]);
    assert.ok(excerpt.includes('[REDACTED] [REDACTED] [REDACTED] מְטוּמטם'));
    assert.ok(Math.abs(excerpt.indexOf('מְטוּמטם') - 100) < 8);
});

test('counts Unicode points and shifts the window to retain a match at the end', async () => {
    const text = '🙂'.repeat(450) + ' 1D10T';
    assert.equal(await createReportExcerpt(text, [rule]), '🙂'.repeat(194) + ' 1D10T');
});

test('masks the complete message even when the hit is inside an email', async () => {
    const text = padding + 'idiot.tag@example.com ' + padding;
    const excerpt = await createReportExcerpt(text, [rule]);
    assert.ok(excerpt.includes('[REDACTED]'));
    assert.doesNotMatch(excerpt, /idiot|tag|example/);
});

test('skips stale rules and falls back to the masked beginning if all are stale', async () => {
    const stale = { ...rule, ruleId: 'old', patternsByLanguage: { he: ['ישן'], en: ['old'] } };
    const text = 'x'.repeat(195) + ' 050-1234567 ' + padding + 'idiot';
    assert.ok((await createReportExcerpt(text, [stale, rule])).endsWith('idiot'));
    assert.equal(await createReportExcerpt(text, [stale]), 'x'.repeat(195) + ' ');
});

test('never cuts through a mask at the left edge', async () => {
    const text = padding + '@demo ' + 'x'.repeat(92) + ' idiot ' + padding;
    const excerpt = await createReportExcerpt(text, [rule]);
    assert.ok(excerpt.includes('idiot'));
    assert.doesNotMatch(excerpt, /\]|@demo/);
    assert.ok(excerpt.length <= 200);
});
