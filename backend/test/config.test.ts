import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const valid = {
    DATABASE_URL: 'postgresql://db.example.test/besafe',
    DASHBOARD_ORIGIN: 'https://dashboard.example.test',
    PORT: '4100',
    EXTENSION_ID: 'abcdefghijklmnopabcdefghijklmnop',
    ADMIN_PASSWORD: 'synthetic-team-password',
    SESSION_SECRET: 's'.repeat(32)
};

function loadConfig(overrides: NodeJS.ProcessEnv = {}) {
    const env: NodeJS.ProcessEnv = { ...valid, ...overrides };
    for (const key of Object.keys(env)) {
        if (env[key] === undefined) delete env[key];
    }

    // Reload the real configuration with synthetic values and no dotenv file access.
    const configPath = require.resolve('../src/config');
    const dotenvPath = require.resolve('dotenv/config');
    const saved = [configPath, dotenvPath].map(path => [path, require.cache[path]] as const);
    const originalEnv = process.env;
    try {
        process.env = env;
        require.cache[dotenvPath] = { exports: {} } as NodeModule;
        delete require.cache[configPath];
        return (require(configPath) as typeof import('../src/config')).config;
    } finally {
        process.env = originalEnv;
        for (const [path, previous] of saved) {
            if (previous) require.cache[path] = previous;
            else delete require.cache[path];
        }
    }
}

function expectInvalid(field: keyof typeof valid, value: string | undefined) {
    assert.throws(() => loadConfig({ [field]: value }), {
        message: `Missing or invalid environment variables: ${field}`
    });
}

test('Valid configuration loads and converts the port to a number', () => {
    assert.deepEqual(loadConfig(), {
        ...valid, PORT: 4100, SESSION_TTL_HOURS: 8, TRUST_PROXY: 0,
        LOCAL_MODEL_ENABLED: true, AI_ENABLED: false, AI_MODEL: 'omni-moderation-latest',
        AI_TIMEOUT_MS: 5000, AI_CACHE_TTL_SECONDS: 300, AI_ESCALATION_THRESHOLD: 0.75,
        AI_REQUESTS_PER_MINUTE: 60, AI_CALLS_PER_MINUTE: 120
    });
});

test('A key alone never sends text externally and hybrid mode needs both engines', () => {
    assert.equal(loadConfig({ AI_MODEL: 'gpt-6-luna' }).AI_MODEL, 'gpt-6-luna');
    assert.throws(() => loadConfig({ AI_MODEL: 'unknown' }), /AI_MODEL/);
    assert.equal(loadConfig({ OPENAI_API_KEY: 'test' }).AI_ENABLED, false);
    assert.equal(loadConfig({ LOCAL_MODEL_ENABLED: 'false' }).LOCAL_MODEL_ENABLED, false);
    assert.equal(loadConfig({ OPENAI_API_KEY: 'test', AI_ENABLED: 'true' }).AI_ENABLED, true);
    assert.throws(() => loadConfig({ AI_ENABLED: 'true', OPENAI_API_KEY: ' ' }), /OPENAI_API_KEY/);
    assert.throws(() => loadConfig({
        AI_ENABLED: 'true', OPENAI_API_KEY: 'test', LOCAL_MODEL_ENABLED: 'false'
    }), /LOCAL_MODEL_ENABLED/);
    for (const [field, value] of Object.entries({
        AI_ENABLED: 'yes', LOCAL_MODEL_ENABLED: 'no', AI_ESCALATION_THRESHOLD: '1.2', AI_TIMEOUT_MS: '0',
        AI_CACHE_TTL_SECONDS: '-1', AI_REQUESTS_PER_MINUTE: '0', AI_CALLS_PER_MINUTE: '0'
    })) {
        assert.throws(() => loadConfig({ [field]: value }), new RegExp(field));
    }
});

test('A missing database URL stops configuration loading', () => {
    expectInvalid('DATABASE_URL', undefined);
});

test('A database URL must be a valid PostgreSQL URL', () => {
    expectInvalid('DATABASE_URL', 'https://db.example.test');
    expectInvalid('DATABASE_URL', 'invalid-url');
});

test('A missing dashboard origin stops configuration loading', () => {
    expectInvalid('DASHBOARD_ORIGIN', undefined);
});

test('Dashboard origins allow HTTPS and local HTTP and report invalid values clearly', () => {
    for (const origin of [valid.DASHBOARD_ORIGIN, 'http://localhost:5173', 'http://127.0.0.1:5173']) {
        assert.equal(loadConfig({ DASHBOARD_ORIGIN: origin }).DASHBOARD_ORIGIN, origin);
    }
    expectInvalid('DASHBOARD_ORIGIN', 'http://dashboard.example.test');
    expectInvalid('DASHBOARD_ORIGIN', valid.DASHBOARD_ORIGIN + '/admin');
    expectInvalid('DASHBOARD_ORIGIN', 'invalid-url');
});

test('An omitted port defaults to 3000', () => {
    assert.equal(loadConfig({ PORT: undefined }).PORT, 3000);
});

test('Ports must be integers between 1 and 65535 inclusive', () => {
    for (const port of ['1', '3000', '65535']) {
        assert.equal(loadConfig({ PORT: port }).PORT, Number(port));
    }
    for (const port of ['0', '-1', '65536', '3.5', 'abc']) {
        expectInvalid('PORT', port);
    }
});

test('Extension IDs are optional and must match the Chrome format when provided', () => {
    for (const id of [valid.EXTENSION_ID, undefined, '']) {
        assert.equal(loadConfig({ EXTENSION_ID: id }).EXTENSION_ID, id);
    }
    for (const id of ['a'.repeat(31), 'a'.repeat(33), 'q'.repeat(32), '1'.repeat(32)]) {
        expectInvalid('EXTENSION_ID', id);
    }
});

test('Configuration errors identify invalid fields without exposing any values', () => {
    assert.throws(() => loadConfig({
        DATABASE_URL: 'https://synthetic-user:synthetic-secret@db.example.test/private',
        PORT: 'invalid-port',
        UNRELATED_SECRET: 'synthetic-private-value'
    }), { message: 'Missing or invalid environment variables: DATABASE_URL, PORT' });
});

test('The admin password and session secret are required, and the password cannot be blank', () => {
    expectInvalid('ADMIN_PASSWORD', undefined);
    expectInvalid('ADMIN_PASSWORD', '');
    expectInvalid('ADMIN_PASSWORD', '   ');
    expectInvalid('SESSION_SECRET', undefined);
});

test('The session secret must have at least 32 characters', () => {
    assert.equal(loadConfig({ SESSION_SECRET: 'x'.repeat(32) }).SESSION_SECRET, 'x'.repeat(32));
    expectInvalid('SESSION_SECRET', 'x'.repeat(31));
});

test('The session length defaults to 8 hours and accepts whole hours from 1 to 72', () => {
    assert.equal(loadConfig().SESSION_TTL_HOURS, 8);
    for (const hours of ['1', '24', '72']) {
        assert.equal(loadConfig({ SESSION_TTL_HOURS: hours }).SESSION_TTL_HOURS, Number(hours));
    }
    for (const hours of ['0', '73', '1.5', '-2', 'abc']) {
        assert.throws(() => loadConfig({ SESSION_TTL_HOURS: hours }), {
            message: 'Missing or invalid environment variables: SESSION_TTL_HOURS'
        });
    }
});

test('The trusted proxy count defaults to 0 and accepts 0 to 10', () => {
    assert.equal(loadConfig().TRUST_PROXY, 0);
    for (const hops of ['0', '1', '10']) {
        assert.equal(loadConfig({ TRUST_PROXY: hops }).TRUST_PROXY, Number(hops));
    }
    for (const hops of ['-1', '11', '1.5', 'yes']) {
        assert.throws(() => loadConfig({ TRUST_PROXY: hops }), {
            message: 'Missing or invalid environment variables: TRUST_PROXY'
        });
    }
});

test('A configuration error never shows the password or the secret', () => {
    assert.throws(() => loadConfig({ ADMIN_PASSWORD: '   ', SESSION_SECRET: 'short-synthetic-secret' }), error => {
        assert.equal((error as Error).message, 'Missing or invalid environment variables: ADMIN_PASSWORD, SESSION_SECRET');
        return true;
    });
});
