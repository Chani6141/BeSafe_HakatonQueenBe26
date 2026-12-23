import { strict as assert } from 'node:assert';
import { mock, test } from 'node:test';
import express, { type RequestHandler } from 'express';
import request from 'supertest';
import { AdminRuleUpdateSchema, ReportRequestSchema } from '@besafe/shared';
import { validateBody } from '../src/middleware/validateBody';
import { adminSettings } from './helpers/adminSettings';

const limit = 192 * 1024;
const invalidInput = { error: { code: 'INVALID_INPUT', message: 'Invalid request.' } };
const emoji = '😊';
const report = {
    submissionId: 'rep_1',
    source: 'comment',
    matchedRuleIds: ['rule_12']
};

function loadTestApp(): express.Express {
    // Keep startup isolated from environment files and Prisma.
    const config = require.resolve('../src/config');
    const db = require.resolve('../src/db');
    const appPath = require.resolve('../src/app');
    const saved = [config, db, appPath].map(path => [path, require.cache[path]] as const);
    const json = express.json;
    const accepted: RequestHandler = (_req, res) => res.sendStatus(204);

    // Insert test routes after the real parser and before the app's 404 handler.
    const parser = mock.method(express, 'json', (options: Parameters<typeof json>[0]) => {
        const router = express.Router();
        router.use(json(options));
        router.post('/probe', accepted);
        router.post('/reports', validateBody(ReportRequestSchema), accepted);
        router.patch('/rules', validateBody(AdminRuleUpdateSchema), accepted);
        return router;
    });
    try {
        require.cache[config] = { exports: { config: { DASHBOARD_ORIGIN: 'https://example.test', ...adminSettings } } } as NodeModule;
        require.cache[db] = { exports: {} } as NodeModule;
        delete require.cache[appPath];
        return require(appPath).default;
    } finally {
        parser.mock.restore();
        for (const [path, previous] of saved) {
            if (previous) require.cache[path] = previous;
            else delete require.cache[path];
        }
    }
}

const app = loadTestApp();

function probe(body: string) {
    return request(app).post('/probe').type('json').send(body);
}

test('Malformed JSON returns INVALID_INPUT', async () => {
    await probe('{"text":').expect(400, invalidInput);
});

test('A report with 5,000 emojis passes parsing and validation', async () => {
    await request(app).post('/reports')
        .send({ ...report, text: emoji.repeat(5000) }).expect(204);
});

test('A report with 5,001 characters fits the parser but fails validation', async () => {
    const body = JSON.stringify({ ...report, text: emoji.repeat(5001) });
    await probe(body).expect(204);
    await request(app).post('/reports').type('json').send(body).expect(400, invalidInput);
});

test('Exactly 192 KiB of valid JSON passes parsing', async () => {
    // ASCII spaces are valid trailing JSON whitespace and take one byte each.
    await probe('{}'.padEnd(limit)).expect(204);
});

test('One byte above 192 KiB returns INVALID_INPUT', async () => {
    await probe('{}'.padEnd(limit + 1)).expect(400, invalidInput);
});

test('A large valid bilingual rule update passes parsing and validation', async () => {
    const patterns = Array(50).fill(emoji.repeat(100));
    const explanation = emoji.repeat(500);
    const alternatives = Array(5).fill(emoji.repeat(300));
    const body = JSON.stringify({
        patternsByLanguage: { he: patterns, en: patterns },
        explanationsByLanguage: { he: explanation, en: explanation },
        alternativesByLanguage: { he: alternatives, en: alternatives }
    }).replaceAll(emoji, '\\ud83d\\ude0a');
    assert.ok(Buffer.byteLength(body) > 160 * 1024);
    await request(app).patch('/rules').type('json').send(body).expect(204);
});
