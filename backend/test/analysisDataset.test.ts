import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { parse } from 'csv-parse/sync';
import express from 'express';
import request from 'supertest';
import { AnalyzeRequestSchema, AnalyzeResponseSchema, RulesResponseSchema } from '@besafe/shared';
import { registerAnalysis } from '../src/ai/routes';
import { localClassifier } from '../src/ai/localClassifier';
import { errorHandler } from '../src/middleware/errorHandler';

const read = (name: string) => readFileSync(resolve(__dirname, '../../docs', name), 'utf8');

test('Offline /analyze checks the rule fallback and compares the local classifier to the same baseline', async t => {
    const { compileRules, matchText } = await import('@besafe/rule-engine');
    const rows: Record<string, string>[] = parse(read('qa/dataset.csv'), { columns: true, bom: true });
    const snapshot = RulesResponseSchema.parse({
        rulesVersion: 1, items: JSON.parse(read('rules/seed-rules.json'))
    });
    const compiled = compileRules(snapshot.items);
    // No SDK, credentials, server database or external network. Supertest uses loopback only.
    let moderationCalls = 0;
    function offline(model: boolean, hybrid = false) {
        const app = express();
        app.use(express.json());
        registerAnalysis(app, {
            getRules: async () => snapshot, requestsPerMinute: rows.length,
            classify: model ? localClassifier : undefined,
            // A neutral stub tests the merge path without using labels as signals.
            moderate: hybrid ? async () => { moderationCalls++; return new Set(); } : undefined,
            timeoutMs: 5000, cacheTtlMs: 0, callsPerMinute: rows.length * 2, escalationThreshold: 0.75
        });
        app.use(errorHandler);
        return app;
    }
    const app = offline(false);
    const model = offline(true);
    const combined = offline(true, true);

    const invalid = [];
    let positives = 0, truePositives = 0, falsePositives = 0, hebrew = 0;
    let modelTP = 0, modelFP = 0;
    const languageStats = { he: { hits: 0, misses: 0, fp: 0 }, en: { hits: 0, misses: 0, fp: 0 } };
    for (const row of rows) {
        const input = { text: row.text, source: row.source, languageHint: row.language };
        const parsed = AnalyzeRequestSchema.safeParse(input);
        const response = await request(app).post('/analyze').send(input);
        const predicted = await request(model).post('/analyze').send(input);
        const hybrid = await request(combined).post('/analyze').send(input);
        assert.equal(hybrid.status, predicted.status, row.id);
        assert.deepEqual(hybrid.body, predicted.body, 'Neutral Moderation changed ' + row.id);
        if (!parsed.success) {
            assert.equal(response.status, 400, row.id);
            assert.equal(predicted.status, 400, row.id);
            invalid.push(row.id);
            continue;
        }
        assert.equal(response.status, 200, row.id);
        assert.equal(predicted.status, 200, row.id);
        const verdict = AnalyzeResponseSchema.parse(predicted.body);
        assert.ok(verdict.confidence > 0, 'Unexpected rules fallback on ' + row.id);
        const stats = languageStats[parsed.data.languageHint];
        if (row.should_be_flagged === 'yes') {
            if (verdict.detection) {
                modelTP++;
                stats.hits++;
            } else stats.misses++;
        } else if (verdict.detection) {
            modelFP++;
            stats.fp++;
        }
        const result = AnalyzeResponseSchema.parse(response.body);
        const baseline = matchText(row.text, compiled, parsed.data.source);
        assert.equal(result.confidence, 0, row.id);
        assert.equal(result.severeSexualOffense, false, row.id);
        assert.deepEqual(new Set(result.detection?.matchedRuleIds), new Set(baseline.matchedRuleIds), row.id);
        assert.equal(!!result.detection, baseline.matched, row.id);
        if (row.language === 'he') hebrew++;
        if (row.should_be_flagged === 'yes') {
            positives++;
            if (result.detection) truePositives++;
        } else if (result.detection) falsePositives++;
    }
    assert.deepEqual(invalid.sort(), ['EDGE-EMPTY-01', 'EDGE-EMPTY-02', 'EDGE-LONG-01', 'EDGE-LONG-02']);
    assert.ok(hebrew && positives);
    const valid = rows.length - invalid.length;
    assert.equal(moderationCalls, valid);
    t.diagnostic(`Hybrid with neutral stub preserved local output for ${valid} valid rows. No external calls.`);
    t.diagnostic(`Local classifier: TP ${modelTP}/${positives}, FP ${modelFP}/${valid - positives}. ` +
        JSON.stringify(languageStats));
    assert.ok(modelTP >= truePositives, 'Local model recall must meet or exceed the rule baseline');
    assert.ok(modelFP <= falsePositives, 'Local model introduced excess false positives');
    t.diagnostic(`Rules only: ${valid} valid (he ${hebrew}, en ${valid - hebrew}), ${invalid.length} invalid. ` +
        `TP ${truePositives}/${positives}, FP ${falsePositives}/${valid - positives}.`);
});
