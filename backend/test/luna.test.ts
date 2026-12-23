import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lunaModerator } from '../src/ai/luna';

test('Luna accepts only category labels or safe and disables storage', async () => {
    let label = 'threats';
    const moderate = lunaModerator('test', undefined, async (_, init) => {
        const body = JSON.parse(String(init?.body));
        assert.equal(body.store, false);
        assert.equal(body.model, 'gpt-6-luna');
        return Response.json({ object: 'response', status: 'completed', output: [
            { type: 'message', content: [{ type: 'output_text', text: label }] }
        ] });
    });
    const run = () => moderate('test', new AbortController().signal);
    assert.deepEqual(await run(), new Set(['threats']));
    label = 'safe';
    assert.equal((await run()).size, 0);
    label = 'unknown';
    await assert.rejects(run);
});
