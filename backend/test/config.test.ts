import { strict as assert } from 'node:assert';
import { test } from 'node:test';

const valid = {
    DATABASE_URL: 'postgresql://db.example.test/besafe',
    DASHBOARD_ORIGIN: 'https://dashboard.example.test',
    PORT: '4100',
    EXTENSION_ID: 'abcdefghijklmnopabcdefghijklmnop'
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
    assert.deepEqual(loadConfig(), { ...valid, PORT: 4100 });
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
