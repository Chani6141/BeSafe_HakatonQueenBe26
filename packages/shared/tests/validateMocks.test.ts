import * as ai from '../src/moderation';
import { test } from 'node:test';
import { strict as assert } from 'node:assert';import { readFileSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import type { ZodTypeAny } from 'zod';

import {
    RulesResponseSchema,
    EventRequestSchema,
    ReportRequestSchema,
    ReportConfirmationSchema,
    AdminLoginRequestSchema,
    AdminReportsQuerySchema,
    AdminReportsResponseSchema,
    AdminRulesResponseSchema,
    AdminRuleUpdateSchema,
    AdminRuleSchema,
    AdminStatsResponseSchema,
    InvalidInputErrorSchema,
    UnauthenticatedErrorSchema,
    NotFoundErrorSchema,
    InternalErrorSchema
} from '../src';

const mocksDirectory = resolve(__dirname, '../../../docs/mocks');

const schemas: Record<string, ZodTypeAny> = {
    'analyze.request.json': ai.AnalyzeRequestSchema,
    'analyze.response.json': ai.AnalyzeResponseSchema,
    'analyze.safe.response.json': ai.AnalyzeResponseSchema,
    'analyze.support.response.json': ai.AnalyzeResponseSchema,
    'watchlist.incident.request.json': ai.WatchlistIncidentRequestSchema,
    'admin.watchlist.query.json': ai.AdminWatchlistQuerySchema,
    'admin.watchlist.response.json': ai.AdminWatchlistResponseSchema,
    'admin.watchlist.patch.json': ai.AdminWatchlistPatchSchema,
    'rules.response.json': RulesResponseSchema,

    'event.request.json': EventRequestSchema,

    'report.request.json': ReportRequestSchema,

    'report.without-event.request.json': ReportRequestSchema,
    'report.with-username.request.json': ReportRequestSchema,

    'report.confirmation.json': ReportConfirmationSchema,

    'admin.login.request.json': AdminLoginRequestSchema,

    'admin.reports.query.json': AdminReportsQuerySchema,

    'admin.reports.response.json': AdminReportsResponseSchema,

    'admin.rules.response.json': AdminRulesResponseSchema,

    'admin.rule.update.json': AdminRuleUpdateSchema,

    'admin.rule.response.json': AdminRuleSchema,

    'admin.stats.response.json': AdminStatsResponseSchema,

    'error-400.json': InvalidInputErrorSchema,

    'error-401.json': UnauthenticatedErrorSchema,

    'error-404.json': NotFoundErrorSchema,

    'error-500.json': InternalErrorSchema
};

const mockFiles = readdirSync(mocksDirectory)
    .filter(file => file.endsWith('.json'));

test('AI privacy and support boundaries', () => {
    const mock = (name: string) => JSON.parse(readFileSync(join(mocksDirectory, name + '.json'), 'utf8'));
    const request = mock('analyze.request');
    const incident = mock('watchlist.incident.request');
    const support = mock('analyze.support.response');
    assert.ok(!ai.AnalyzeRequestSchema.safeParse({ ...request, username: 'test' }).success);
    assert.ok(!ai.AnalyzeRequestSchema.safeParse({ ...request, text: 'a'.repeat(5001) }).success);
    assert.ok(!ai.WatchlistIncidentRequestSchema.safeParse({ ...incident, source: 'dm_draft' }).success);
    assert.ok(!ai.WatchlistIncidentRequestSchema.safeParse({ ...incident, confidence: 1 }).success);
    for (const change of [
        { suggestedResponse: 'Try this instead' },
        { guidance: { whatToDo: 'Call 12345', resourceIds: ['eran'] } },
        { guidance: { whatToDo: 'Ask for help', resourceIds: ['eran', 'unknown'] } },
        { confidence: 2 }, { detection: null }, { severeSexualOffense: true }
    ]) assert.ok(!ai.AnalyzeResponseSchema.safeParse({ ...support, ...change }).success);
});

test('Dashboard AI flags require unverified attribution and matching risk bands', () => {
    const page = JSON.parse(readFileSync(join(mocksDirectory, 'admin.watchlist.response.json'), 'utf8'));
    const accepts = (fields: Record<string, unknown>) =>
        ai.AdminWatchlistResponseSchema.safeParse({
            ...page, entries: [{ ...page.entries[0], ...fields }]
        }).success;
    for (const [confidence, expected] of [
        [0.7499, null], [0.75, 'suspected'], [0.8999, 'suspected'],
        [0.90, 'high_risk'], [0.9499, 'high_risk'], [0.95, 'critical'],
        [1, 'critical'], [1.001, null]
    ] as const) {
        for (const riskLevel of ai.WatchlistRiskLevelSchema.options) {
            assert.equal(accepts({ confidence, riskLevel }), riskLevel === expected);
        }
    }
    for (const fields of [
        { status: 'confirmed' }, { attributionStatus: 'verified' }, { classificationSource: 'admin' },
        { attributionStatus: undefined }, { classificationSource: undefined }
    ]) assert.ok(!accepts(fields));
});

test('Admin corrections cannot confirm or assign AI scores', () => {
    const patch = (action: string, extra = {}) =>
        ai.AdminWatchlistPatchSchema.safeParse({ id: 'entry_1', action, ...extra }).success;
    assert.ok(patch('dismiss') && patch('remove'));
    assert.ok(!patch('confirm'));
    assert.ok(!patch('dismiss', { confidence: 1 }));
    const incident = JSON.parse(readFileSync(join(mocksDirectory, 'watchlist.incident.request.json'), 'utf8'));
    for (const extra of [{ riskLevel: 'critical' }, { username: '@invalid' }, { status: 'confirmed' }]) {
        assert.ok(!ai.WatchlistIncidentRequestSchema.safeParse({ ...incident, ...extra }).success);
    }
});

test('Reviewer pages are bounded and require an explicit continuation or end', () => {
    const page = JSON.parse(readFileSync(join(mocksDirectory, 'admin.watchlist.response.json'), 'utf8'));
    assert.ok(ai.AdminWatchlistQuerySchema.safeParse({ cursor: 'page_2' }).success);
    assert.ok(!ai.AdminWatchlistQuerySchema.safeParse({ limit: 500 }).success);
    assert.ok(!ai.AdminWatchlistResponseSchema.safeParse({ entries: page.entries }).success);
    assert.ok(!ai.AdminWatchlistResponseSchema.safeParse({
        entries: Array(21).fill(page.entries[0]), nextCursor: null
    }).success);
});

test('Every mock file has a matching schema', () => {
    for (const file of mockFiles) {
        assert.ok(
            Object.prototype.hasOwnProperty.call(schemas, file),
            `Missing schema for ${file}`
        );
    }
});

test('Every required mock file exists', () => {
    for (const file of Object.keys(schemas)) {
        assert.ok(
            mockFiles.includes(file),
            `Missing mock file: ${file}`
        );
    }
});

for (const [file, schema] of Object.entries(schemas)) {
    test(`Validate ${file}`, () => {
        const filePath = join(mocksDirectory, file);

        const content = readFileSync(filePath, 'utf8');

        const data = JSON.parse(content);

        const result = schema.safeParse(data);

        if (!result.success) {
            assert.fail(
                `${file} failed validation:\n` +
                JSON.stringify(result.error.issues, null, 2)
            );
        }
    });
}
