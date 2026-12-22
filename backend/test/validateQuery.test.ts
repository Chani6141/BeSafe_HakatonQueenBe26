import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import express from 'express';
import request from 'supertest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/errorHandler';
import { parsedQuery, validateQuery } from '../src/middleware/validateQuery';

const schema = z.object({
    limit: z.string().regex(/^\d+$/).transform(Number).default('20'),
    flag: z.enum(['true', 'false']).optional()
}).strict();

const app = express();
let seenOriginal: unknown;
app.get('/q', validateQuery(schema), (req, res) => {
    seenOriginal = { ...req.query };
    res.json(parsedQuery(res, schema));
});
app.use(errorHandler);

test('A valid query is parsed, converted and given its defaults', async () => {
    await request(app).get('/q').expect(200, { limit: 20 });
    await request(app).get('/q?limit=5&flag=true').expect(200, { limit: 5, flag: 'true' });
});

test('The original request query is left untouched (Express 5 makes it read-only)', async () => {
    await request(app).get('/q?limit=5').expect(200);
    assert.deepEqual(seenOriginal, { limit: '5' });
});

test('Invalid values, unknown keys and repeated keys are rejected with 400', async () => {
    for (const url of ['/q?limit=abc', '/q?limit=-1', '/q?flag=maybe', '/q?other=1', '/q?limit=1&limit=2']) {
        await request(app).get(url).expect(400, {
            error: { code: 'INVALID_INPUT', message: 'Invalid request.' }
        });
    }
});
