import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const { migrateOnRender } = require('../scripts/render-migrate.js');
const session = 'postgresql://test.pooler.supabase.com:5432/postgres';
const transaction = session.replace('5432', '6543');
const render = { RENDER: 'true', DATABASE_URL: session };

test('local startup skips migrations', () => {
    migrateOnRender({ DIRECT_URL: session }, () => assert.fail());
});

test('Render uses DIRECT_URL first and otherwise accepts a session pooler', () => {
    const direct = 'postgresql://db.example.test:5432/postgres';
    const calls: string[] = [];
    function run(command: string, args: string[], options: { env: NodeJS.ProcessEnv }) {
        assert.equal(command, process.execPath);
        assert.deepEqual(args, [require.resolve('../prisma/deploy.js')]);
        calls.push(options.env.DIRECT_URL!);
    }
    migrateOnRender({ ...render, DIRECT_URL: direct }, run);
    migrateOnRender(render, run);
    assert.deepEqual(calls, [direct, session]);
});

test('Render rejects missing or transaction connections and propagates deploy errors', () => {
    for (const env of [{ RENDER: 'true' }, { ...render, DATABASE_URL: transaction },
        { ...render, DIRECT_URL: transaction }]) {
        assert.throws(() => migrateOnRender(env, () => assert.fail()), /Set DIRECT_URL/);
    }
    assert.throws(() => migrateOnRender(render, () => { throw new Error('deploy failed'); }), /deploy failed/);
});
