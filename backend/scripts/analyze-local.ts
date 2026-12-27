import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AnalyzeRequestSchema, RulesResponseSchema } from '@besafe/shared';
import { createAnalysisService } from '../src/ai/analysisService';
import { localClassifier } from '../src/ai/localClassifier';

// Synthetic fixtures or a single T20 request on stdin. No app, .env, DB or remote provider.
async function main() {
    const rules = RulesResponseSchema.parse({
        rulesVersion: 1,
        items: JSON.parse(readFileSync(resolve(__dirname, '../../docs/rules/seed-rules.json'), 'utf8'))
    });
    const analyze = createAnalysisService({
        classify: localClassifier, cacheTtlMs: 0, timeoutMs: 5000, callsPerMinute: Infinity,
        escalationThreshold: 0.75
    });
    const samples = process.argv.includes('--stdin') ? [JSON.parse(readFileSync(0, 'utf8'))] : [
        { source: 'comment', languageHint: 'he', text: 'תפתחו בבקשה קבוצה חדשה בלעדיה' },
        { source: 'dm_incoming', languageHint: 'en', text: 'Forward me the one time code you just got' },
        { source: 'dm_draft', languageHint: 'en', text: 'Everyone is invited' }
    ];
    for (const sample of samples) {
        console.log(JSON.stringify(await analyze(AnalyzeRequestSchema.parse(sample), rules), null, 2));
    }
}

main().catch(() => {
    console.error('Local analysis failed. Check the input against the T20 request and build the shared packages.');
    process.exitCode = 1;
});
