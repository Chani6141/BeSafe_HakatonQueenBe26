import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import express from 'express';
import request from 'supertest';
import { ErrorSchemasByStatus, type ErrorStatus } from '@besafe/shared';
import { ApiError, errorHandler } from '../src/middleware/errorHandler';

async function checkError(error: Error, status: ErrorStatus) {
    const app = express();
    app.use(express.json());
    app.post('/probe', () => {
        throw error;
    });
    app.use(errorHandler);

    const response = await request(app)
        .post('/probe')
        .send({ text: 'Private test input' })
        .expect(status)
        .expect('Content-Type', /application\/json/);

    // Strict schemas and exact mock equality also catch leaked input or stack traces.
    ErrorSchemasByStatus[status].parse(response.body);
    const path = resolve(__dirname, `../../docs/mocks/error-${status}.json`);
    assert.deepEqual(response.body, JSON.parse(readFileSync(path, 'utf8')));
}

test('Invalid input returns 400 INVALID_INPUT without echoing the request', async () => {
    await checkError(new ApiError(400), 400);
});

test('An authentication error returns 401 UNAUTHENTICATED', async () => {
    await checkError(new ApiError(401), 401);
});

test('A missing rule returns 404 NOT_FOUND with the contract message', async () => {
    await checkError(new ApiError(404), 404);
});

test('An unexpected exception returns 500 INTERNAL_ERROR without internal details', async () => {
    await checkError(new Error('Internal test failure details'), 500);
});
