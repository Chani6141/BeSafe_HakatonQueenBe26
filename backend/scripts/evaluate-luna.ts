import 'dotenv/config';
import { examples, benign } from '../src/ai/trainingExamples';
import { lunaModerator } from '../src/ai/luna';
import { readFileSync } from 'node:fs';
import { parse } from 'csv-parse/sync';
import { AnalyzeRequestSchema, RulesResponseSchema, type AnalyzeRequest } from '@besafe/shared';
import { createAnalysisService } from '../src/ai/analysisService';
import { localClassifier } from '../src/ai/localClassifier';
import { redactPersonalInfo } from '../src/redaction';

async function main() {
    if (!process.argv.includes('--send-redacted')) throw Error('Opt in required');
    const rules = RulesResponseSchema.parse({
        rulesVersion: 1, items: JSON.parse(readFileSync('../docs/rules/seed-rules.json', 'utf8'))
    });
    const blind = !process.argv.includes('--original');
    const rows: Record<string, string>[] = parse(readFileSync(blind ? '../docs/qa/blind-he.csv' : '../docs/qa/dataset.csv'), { columns: true, bom: true });
    const samples = rows.flatMap(row => {
        const text = redactPersonalInfo(row.text).replace(/דנה|example123|רחוב הדוגמה 1, דירה 2|הדוגמה, כיתה ט2|1 Example Street, apartment 2|Example High/giu, '[REDACTED]');
        const parsed = AnalyzeRequestSchema.safeParse({ text: row.text, source: row.source, languageHint: row.language });
        return parsed.success ? [{ row, input: { ...parsed.data, text } }] : [];
    });
    if (samples.length !== (blind ? 32 : 284)) throw Error('Unexpected dataset size');
    if (blind) {
        const normalize = (s: string) => s.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
        const old: {text: string}[] = parse(readFileSync('../docs/qa/dataset.csv'), { columns: true, bom: true });
        const seen = new Set([...old.map(r => r.text), ...benign, ...Object.values(examples).flat(),
            ...rules.items.flatMap(r => r.patternsByLanguage.he)].map(normalize));
        for (const {input, row} of samples) {
            const key = normalize(input.text);
            if (!key || seen.has(key) || input.languageHint !== 'he') throw Error(row.id);
            seen.add(key);
        }
        console.log('32 unique Hebrew examples');
    }
    let tokens = 0, output = 0, retries = 0, slow = 0;
    const luna = lunaModerator(process.env.OPENAI_API_KEY!, (i,o) => { tokens += i; output += o; });
    const options = { classify: localClassifier, cacheTtlMs: 0, timeoutMs: 5000,
        callsPerMinute: Infinity, escalationThreshold: 0.75 };
    const local = createAnalysisService(options);
    const stats: Record<string, { TP: number, FP: number, TN: number, FN: number, categoryHits: number }> = {};
    const groups: Record<string, number[]> = {};
    async function classify(input: AnalyzeRequest) {
        for (let attempt = 0; ; attempt++) {
            try {
                const start = Date.now();
                const result = await luna(input.text, AbortSignal.timeout(20000), input.source);
                if (Date.now() - start >= 5000) slow++;
                return result;
            } catch (err) {
                if (attempt >= 2) throw err;
                retries++;
                await new Promise(resolve => setTimeout(resolve, 2000 * (attempt + 1)));
            }
        }
    }
    for (let i = 0; i < samples.length; i += 8) {
        const batch = samples.slice(i, i + 8);
        await Promise.all(batch.map(async ({row, input}) => {
            const result = await classify(input);
            const flags = result.categories;
            const combined = createAnalysisService({ ...options, moderate: async () => result });
            const a = await local(input, rules);
            const b = await combined(input, rules);
            if (!a.confidence || !b.confidence) throw Error('Fallback');
            const yes = row.should_be_flagged === 'yes';
            const group = groups[row.language + '-' + row.expected_rule] ??= [0,0,0,0];
            group[0]++;
            group[1] += flags.size;
            group[2] += Number(!!a.detection);
            group[3] += Number(!!b.detection);
            for (const [mode, categories] of Object.entries({
                local: [a.detection?.category], luna: [...flags], combined: [b.detection?.category]
            })) {
                const count = stats[row.language + '-' + mode] ??= { TP: 0, FP: 0, TN: 0, FN: 0, categoryHits: 0 };
                count[categories.some(Boolean) ? yes ? 'TP' : 'FP' : yes ? 'FN' : 'TN']++;
                if (yes && categories.some(c => c && row.expected_rule.split('|').includes(c))) count.categoryHits++;
            }
            if (!a.detection && b.detection) console.log(row.id, yes ? 'TP' : 'FP', b.detection.category);
        }));
        console.log(i + batch.length);
    }
    console.log({tokens, output, retries, slow});
    console.table(stats);
    console.log('Group counts: total, Luna flags, local detections, combined detections');
    console.log(groups);
}
main().catch(error => {
    console.error('Evaluation incomplete', error.name, error.status, error.code, error.cause?.code);
    process.exitCode = 1;
});
