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
    'rules.response.json': RulesResponseSchema,

    'event.request.json': EventRequestSchema,

    'report.request.json': ReportRequestSchema,

    'report.without-event.request.json': ReportRequestSchema,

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