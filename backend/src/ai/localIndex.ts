import type { Rule } from '@besafe/shared';
import { examples, benign } from './trainingExamples';

// Nearest-neighbour text classification. Fit two sparse TF-IDF indices per rules snapshot.
// The first retrieves word matches. The second uses subwords and word pairs to compare
// spelling variants and context against both harmful examples and benign counterexamples.
type Example = { id: string | null; tokens: string[] };
type Posting = { row: number; weight: number };
type Signal = { id: string | null; similarity: number; benign: number };

function tokenize(text: string) {
    return text.normalize('NFKC').toLowerCase()
        .replace(/\beverybody\b/gu, 'everyone')
        .replace(/\bnobody\b/gu, 'no one')
        .replace(/\b([a-z])[.-]([a-z])[.-]([a-z])\b/gu, '$1$2$3')
        .replace(/\bi['’]ll\b/gu, 'i will')
        .replace(/\bdon['’]?t\b/gu, 'do not')
        .replace(/\bwon['’]?t\b/gu, 'will not')
        .replace(/[\u0591-\u05c7'’]/gu, '')
        .replace(/([\p{L}])\1{2,}/gu, '$1')
        .match(/[\p{L}\p{N}]+/gu) ?? [];
}

function features(tokens: string[], detailed: boolean) {
    const vector = new Map<string, number>();
    for (const [i, token] of tokens.entries()) {
        vector.set('w:' + token, 1);
        if (!detailed) continue;
        if (i) vector.set('p:' + tokens[i - 1] + ' ' + token, 0.55);
        const word = '^' + token + '$';
        // Keep long unbroken tokens from dominating the representation.
        for (let j = 0; j < Math.min(40, token.length); j++) {
            vector.set('c:' + word.slice(j, j + 3), 0.55);
        }
    }
    return vector;
}

function fit(rows: Example[], detailed: boolean) {
    const index = new Map<string, { postings: Posting[]; idf: number }>();
    const lengths = new Float64Array(rows.length);
    rows.forEach(({ tokens }, row) => {
        for (const [feature, weight] of features(tokens, detailed)) {
            let column = index.get(feature);
            if (!column) {
                column = { postings: [], idf: 0 };
                index.set(feature, column);
            }
            column.postings.push({ row, weight });
        }
    });
    for (const column of index.values()) {
        column.idf = 1 + Math.log((rows.length + 1) / (column.postings.length + 1));
        for (const entry of column.postings) {
            entry.weight *= column.idf;
            lengths[entry.row] += entry.weight ** 2;
        }
    }

    return (text: string): Signal => {
        const tokens = tokenize(text);
        const best: Signal = { id: null, similarity: 0, benign: 0 };
        // Overlap windows so a phrase near a boundary is still seen as a unit.
        for (let i = 0; i < tokens.length; i += 12) {
            const window = tokens.slice(i, i + 24);
            const dots = new Map<number, number>();
            let norm = 0;
            for (const [feature, weight] of features(window, detailed)) {
                const column = index.get(feature);
                const scaled = weight * (column?.idf ?? 4);
                norm += scaled ** 2;
                if (column) {
                    for (const { row, weight: value } of column.postings) {
                        dots.set(row, (dots.get(row) ?? 0) + scaled * value);
                    }
                }
            }
            for (const [row, dot] of dots) {
                const sample = rows[row];
                // A one-word insult must be a whole token, never just a similar substring.
                if (sample.tokens.length === 1 && !window.includes(sample.tokens[0])) continue;
                const cosine = dot / Math.sqrt(norm * lengths[row]);
                const coverage = dot / lengths[row];
                const score = Math.min(1, 0.65 * cosine + 0.35 * coverage);
                if (sample.id === null) {
                    best.benign = Math.max(best.benign, score);
                } else if (score > best.similarity) {
                    best.id = sample.id;
                    best.similarity = score;
                }
            }
            if (i + 24 >= tokens.length) break;
        }
        return best;
    };
}

export function trainLocalModel(rules: readonly Rule[]) {
    const rows: Example[] = [];
    const seen = new Set<string>();
    function add(id: string | null, text: string) {
        const tokens = tokenize(text);
        const key = JSON.stringify([id, tokens]);
        if (tokens.length && !seen.has(key)) {
            rows.push({ id, tokens });
            seen.add(key);
        }
    }
    for (const rule of rules) {
        for (const text of [...rule.patternsByLanguage.he, ...rule.patternsByLanguage.en]) add(rule.ruleId, text);
        if (Object.hasOwn(examples, rule.ruleId)) {
            for (const text of examples[rule.ruleId]) add(rule.ruleId, text);
        }
    }
    for (const text of benign) add(null, text);
    return { primary: fit(rows, false), advanced: fit(rows, true), trainingRows: rows.length };
}
