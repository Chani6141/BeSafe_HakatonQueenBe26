import { strict as assert } from 'node:assert';
import { test, type TestContext } from 'node:test';
import express from 'express';
import request from 'supertest';
import { AdminLoginRequestSchema, ReportRequestSchema } from '@besafe/shared';
import { requestLogger } from '../src/middleware/requestLogger';
import { ApiError, errorHandler } from '../src/middleware/errorHandler';
import { validateBody } from '../src/middleware/validateBody';

// Exercise the real middleware with synthetic routes and no database connection.
const app = express();
app.use(requestLogger);
app.use(express.json());
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/rules', () => { throw new Error('synthetic-internal-detail'); });
app.post('/reports', validateBody(ReportRequestSchema), (_req, res) => res.sendStatus(200));
app.post('/admin/session', validateBody(AdminLoginRequestSchema), (_req, res) => res.sendStatus(204));
app.patch('/admin/rules/:ruleId', (_req, res) => res.json({ result: 'synthetic-response' }));
app.use((_req, _res, next) => next(new ApiError(404)));
app.use(errorHandler);

async function capture(t: TestContext, req: request.Test, status: number, ...privateValues: string[]) {
    const log = t.mock.method(console, 'log', () => {});
    const warn = t.mock.method(console, 'warn', () => {});
    const error = t.mock.method(console, 'error', () => {});

    await req.expect(status);

    assert.equal(log.mock.callCount(), 1);
    assert.equal(warn.mock.callCount(), 0);
    assert.equal(error.mock.callCount(), 0);
    const args = log.mock.calls[0].arguments;
    assert.equal(args.length, 1);
    const line = args[0];
    assert.equal(typeof line, 'string');
    const entry = JSON.parse(line);
    for (const value of privateValues) {
        assert.ok(!line.includes(value) && !JSON.stringify(entry).includes(value));
    }
    assert.equal(entry.statusCode, status);
    return entry;
}

test('A successful health check logs INFO and 200', async t => {
    const entry = await capture(t, request(app).get('/health'), 200);
    assert.equal(entry.level, 'INFO');
    assert.equal(entry.route, '/health');
});

test('An invalid report logs WARN and 400', async t => {
    const entry = await capture(t, request(app).post('/reports').send({}), 400);
    assert.equal(entry.level, 'WARN');
    assert.equal(entry.route, '/reports');
});

test('A server failure logs ERROR and 500 without exception details', async t => {
    const entry = await capture(t, request(app).get('/rules'), 500, 'synthetic-internal-detail');
    assert.equal(entry.level, 'ERROR');
});

test('Report text and identifiers stay out of logs', async t => {
    const report = {
        submissionId: 'synthetic_submission',
        source: 'comment',
        matchedRuleIds: ['synthetic_rule'],
        text: 'synthetic private report'
    };
    await capture(t, request(app).post('/reports').send(report), 200,
        report.text, report.submissionId, report.matchedRuleIds[0]);
});

test('Login passwords stay out of logs', async t => {
    const password = 'synthetic-password';
    await capture(t, request(app).post('/admin/session').send({ password }), 204, password);
});

test('Cookies and authorization tokens stay out of logs', async t => {
    const req = request(app).get('/health')
        .set('Cookie', 'session=synthetic-cookie')
        .set('Authorization', 'Bearer synthetic-token');
    await capture(t, req, 200, 'synthetic-cookie', 'synthetic-token');
});

test('Query parameters stay out of the logged route', async t => {
    const req = request(app).get('/health').query({ privateKey: 'synthetic-query' });
    const entry = await capture(t, req, 200, 'privateKey', 'synthetic-query');
    assert.equal(entry.route, '/health');
});

test('An unknown URL logs UNKNOWN_ROUTE without the supplied path', async t => {
    const entry = await capture(t, request(app).get('/synthetic-path'), 404, 'synthetic-path');
    assert.equal(entry.route, 'UNKNOWN_ROUTE');
});

test('Malformed JSON logs no fragments of the request body', async t => {
    const req = request(app).post('/reports').type('json').send('{"text":"synthetic-fragment"');
    const entry = await capture(t, req, 400, 'synthetic-fragment');
    assert.equal(entry.route, 'UNKNOWN_ROUTE');
    assert.equal(entry.level, 'WARN');
});

test('A log contains only six approved fields and uses the route template', async t => {
    const req = request(app).patch('/admin/rules/synthetic-id');
    const entry = await capture(t, req, 200, 'synthetic-id', 'synthetic-response');
    assert.deepEqual(entry, {
        timestamp: new Date(entry.timestamp).toISOString(),
        level: 'INFO',
        method: 'PATCH',
        route: '/admin/rules/:ruleId',
        statusCode: 200,
        durationMs: entry.durationMs
    });
    assert.ok(Number.isInteger(entry.durationMs) && entry.durationMs >= 0);
});
