import { test } from 'node:test';
import { strict as assert } from 'node:assert';

import {
    EventRequestSchema,
    ReportRequestSchema,
    RulesResponseSchema,
    AdminRuleUpdateSchema,
    AdminReportsQuerySchema,
    AdminLoginRequestSchema,
    AdminStatsResponseSchema
} from '../src';

const validEvent = {
    eventId: 'evt_123',
    source: 'comment',
    language: 'he',
    matchedRuleIds: ['rule_12']
};

const validReport = {
    submissionId: 'rep_456',
    eventId: 'evt_123',
    source: 'comment',
    text: 'Example comment',
    matchedRuleIds: ['rule_12']
};

// Event validation

test('DM sources follow the browser contract and drafts cannot be reported', () => {
    for (const source of ['dm_incoming', 'dm_draft', 'dm_input', 'dm_history']) {
        assert.equal(EventRequestSchema.safeParse({ ...validEvent, source }).success,
            source === 'dm_incoming' || source === 'dm_draft');
        assert.equal(ReportRequestSchema.safeParse({ ...validReport, source }).success,
            source === 'dm_incoming');
    }
});

test('Reject event containing original text', () => {
    const result = EventRequestSchema.safeParse({
        ...validEvent,
        text: 'Private content'
    });

    assert.equal(result.success, false);
});

test('Reject event with invalid source', () => {
    const result = EventRequestSchema.safeParse({
        ...validEvent,
        source: 'unknown'
    });

    assert.equal(result.success, false);
});

test('Reject duplicate rule IDs', () => {
    const result = EventRequestSchema.safeParse({
        ...validEvent,
        matchedRuleIds: ['rule_12', 'rule_12']
    });

    assert.equal(result.success, false);
});

test('Reject empty matched rule IDs', () => {
    const result = EventRequestSchema.safeParse({
        ...validEvent,
        matchedRuleIds: []
    });

    assert.equal(result.success, false);
});

test('Reject more than 50 matched rules', () => {
    const result = EventRequestSchema.safeParse({
        ...validEvent,
        matchedRuleIds: Array.from(
            { length: 51 },
            (_, index) => `rule_${index}`
        )
    });

    assert.equal(result.success, false);
});

// Report validation

test('Only an explicit incoming report accepts an optional bare author username', () => {
    for (const username of ['demo.author_1', 'a'.repeat(30), undefined]) {
        assert.ok(ReportRequestSchema.safeParse({ ...validReport, username }).success);
    }
    for (const username of [null, 123, '', '@name', '.a', 'a.', 'a..b', 'a b', 'https://example.org', 'x'.repeat(31)]) {
        assert.ok(!ReportRequestSchema.safeParse({ ...validReport, username }).success);
    }
    assert.ok(!EventRequestSchema.safeParse({ ...validEvent, username: 'author' }).success);
});

test('Reject reporting a DM draft', () => {
    const result = ReportRequestSchema.safeParse({
        ...validReport,
        source: 'dm_draft'
    });

    assert.equal(result.success, false);
});

test('Reject report with empty text', () => {
    const result = ReportRequestSchema.safeParse({
        ...validReport,
        text: '   '
    });

    assert.equal(result.success, false);
});

test('Reject report exceeding 5000 characters', () => {
    const result = ReportRequestSchema.safeParse({
        ...validReport,
        text: 'a'.repeat(5001)
    });

    assert.equal(result.success, false);
});

test('Accept report with exactly 5000 characters', () => {
    const result = ReportRequestSchema.safeParse({
        ...validReport,
        text: 'a'.repeat(5000)
    });

    assert.equal(result.success, true);
});

test('Reject report with null eventId', () => {
    const result = ReportRequestSchema.safeParse({
        ...validReport,
        eventId: null
    });

    assert.equal(result.success, false);
});

// Rules validation

test('Accept empty active rules list', () => {
    const result = RulesResponseSchema.safeParse({
        rulesVersion: 17,
        items: []
    });

    assert.equal(result.success, true);
});

test('Reject non-integer rules version', () => {
    const result = RulesResponseSchema.safeParse({
        rulesVersion: 1.5,
        items: []
    });

    assert.equal(result.success, false);
});

// Admin validation

test('Reject empty rule update', () => {
    const result = AdminRuleUpdateSchema.safeParse({});

    assert.equal(result.success, false);
});

test('Reject changing rule ID', () => {
    const result = AdminRuleUpdateSchema.safeParse({
        ruleId: 'rule_99',
        active: false
    });

    assert.equal(result.success, false);
});

test('Reject empty admin password', () => {
    const result = AdminLoginRequestSchema.safeParse({
        password: '   '
    });

    assert.equal(result.success, false);
});

test('Reject invalid date range', () => {
    const result = AdminReportsQuerySchema.safeParse({
        from: '2026-12-14T10:00:00Z',
        to: '2026-12-13T10:00:00Z'
    });

    assert.equal(result.success, false);
});

test('Reject pagination limit above 100', () => {
    const result = AdminReportsQuerySchema.safeParse({
        limit: '101'
    });

    assert.equal(result.success, false);
});

test('Reject inconsistent statistics', () => {
    const result = AdminStatsResponseSchema.safeParse({
        flagCount: 2,
        reportCount: 5,
        bySeverity: {
            low: 0,
            medium: 2,
            high: 0
        },
        topRule: {
            ruleId: 'rule_12',
            count: 2
        }
    });

    assert.equal(result.success, false);
});
