import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import express, { type RequestHandler } from 'express';
import request from 'supertest';
import {
    EventRequestSchema,
    InvalidInputErrorSchema,
    ReportRequestSchema
} from '@besafe/shared';
import { validateBody } from '../src/middleware/validateBody';
import { errorHandler } from '../src/middleware/errorHandler';

function readMock(name: string): unknown {
    const path = resolve(__dirname, '../../docs/mocks', name);
    return JSON.parse(readFileSync(path, 'utf8'));
}

const event = EventRequestSchema.parse(readMock('event.request.json'));
const report = ReportRequestSchema.parse(readMock('report.request.json'));
const invalidInput = InvalidInputErrorSchema.parse(readMock('error-400.json'));

// Echo the body only in this test app to verify what reaches the next handler.
const echoBody: RequestHandler = (req, res) => {
    res.json(req.body);
};

const app = express();
app.use(express.json());
app.post('/events', validateBody(EventRequestSchema), echoBody);
app.post('/reports', validateBody(ReportRequestSchema), echoBody);
app.use(errorHandler);

test('A valid event reaches the next handler', async () => {
    await request(app).post('/events').send(event).expect(200, event);
});

test('An event cannot include original text', async () => {
    await request(app).post('/events')
        .send({ ...event, text: 'Original message' })
        .expect(400, invalidInput);
});

test('A valid report reaches the next handler with its text', async () => {
    await request(app).post('/reports').send(report).expect(200, report);
});

test('A DM draft cannot be reported', async () => {
    await request(app).post('/reports')
        .send({ ...report, source: 'dm_draft' })
        .expect(400, invalidInput);
});

test('An event requires an eventId', async () => {
    const { eventId, ...withoutId } = event;
    await request(app).post('/events').send(withoutId).expect(400, invalidInput);
});
