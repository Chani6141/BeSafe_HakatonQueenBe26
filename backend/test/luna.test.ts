import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lunaModerator } from '../src/ai/luna';
import { createAnalysisService } from '../src/ai/analysisService';
import { localClassifier } from '../src/ai/localClassifier';
import type { RulesResponse } from '@besafe/shared';

const copy = {
    category: 'harassment',
    explanation: 'הכינוי הזה משפיל את מי שקורא אותו.',
    whatToDo: 'אין חובה להגיב; אפשר להשתיק את השיחה.'
};
function reply(value: unknown, status = 'completed') {
    return Response.json({ object: 'response', status, output: [
        { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(value) }] }
    ] });
}
const rules: RulesResponse = { rulesVersion: 1, items: [{
    ruleId: 'insult', category: 'harassment', severity: 'medium',
    patternsByLanguage: { he: ['אידיוט'], en: ['idiot'] },
    explanationsByLanguage: { he: 'הסבר מקומי.', en: 'Local explanation.' },
    alternativesByLanguage: { he: [], en: [] }
}] };
const input = { text: 'אתה אידיוט', source: 'comment', languageHint: 'he' } as const;
const options = { classify: localClassifier, timeoutMs: 2000, callsPerMinute: 20,
    cacheTtlMs: 5000, escalationThreshold: 0.75 };

test('one masked Luna call adds two sentences without changing routing, resources or confidence', async () => {
    const requests: Array<{ input: string; instructions: string; model: string; store: boolean;
        text: { format: { strict: boolean } } }> = [];
    const moderate = lunaModerator('test', undefined, async (_, init) => {
        requests.push(JSON.parse(String(init?.body)));
        return reply(copy);
    });
    const analyze = createAnalysisService({ ...options, moderate });
    const request = { ...input, text: input.text + ' @example' };
    const baseline = await createAnalysisService(options)(request, rules);
    const result = await analyze(request, rules);
    assert.deepEqual(result, { ...baseline,
        detection: { ...baseline.detection, explanation: copy.explanation },
        guidance: { ...baseline.guidance, whatToDo: copy.whatToDo }
    });
    assert.deepEqual(await analyze(request, rules), result);
    assert.equal(requests.length, 1);
    assert.equal(requests[0].store, false);
    assert.equal(requests[0].model, 'gpt-6-luna');
    assert.equal(requests[0].input, input.text + ' [REDACTED]');
    assert.equal(requests[0].text.format.strict, true);
    await analyze({ ...request, source: 'dm_draft' }, rules);
    assert.match(requests[1].instructions, /unsent draft/);
});

test('a Luna-only finding uses specific guidance, rejecting unsafe prose without losing the category', async () => {
    let value = copy;
    const moderate = lunaModerator('test', undefined, async () => reply(value));
    const analyze = createAnalysisService({ ...options, moderate });
    const request = { ...input, text: 'טקסט חדש' };
    assert.equal((await createAnalysisService(options)(request, rules)).detection, null);
    for (const whatToDo of ['משפט אחד. עוד משפט.', 'Go away.', 'פנו אל @example.', 'חייגו 123.',
        'בקרו באתר example.com.', 'הנה [REDACTED].', 'מילה '.repeat(22) + 'סוף.', copy.explanation]) {
        value = { ...copy, whatToDo };
        const result = await analyze(request, rules);
        assert.equal(result.detection?.category, 'harassment');
        assert.equal(result.detection.explanation, 'התוכן הזה עלול לפגוע.');
        assert.notEqual(result.guidance?.whatToDo, whatToDo);
    }
    value = copy;
    const result = await analyze(request, rules);
    assert.equal(result.detection?.explanation, copy.explanation);
    assert.equal(result.guidance?.whatToDo, copy.whatToDo);
});

test('safe, mismatched, malformed and incomplete results leave a local detection intact', async () => {
    const baseline = await createAnalysisService(options)(input, rules);
    for (const response of [reply({ ...copy, category: 'safe' }), reply({ ...copy, category: 'scam' }),
        reply({ ...copy, category: 'unknown' }), reply(null), reply(copy, 'incomplete'), reply({ ...copy, whatToDo: '' })]) {
        const moderate = lunaModerator('test', undefined, async () => response);
        assert.deepEqual(await createAnalysisService({ ...options, moderate })(input, rules), baseline);
    }
});

test('safe and self-harm labels never carry generated text', async () => {
    for (const category of ['safe', 'self_harm']) {
        const moderate = lunaModerator('test', undefined, async () => reply({ ...copy, category }));
        const result = await moderate('test', new AbortController().signal);
        assert.equal(result.guidance, undefined);
        assert.deepEqual([...result.categories], category === 'safe' ? [] : ['self_harm']);
    }
});
