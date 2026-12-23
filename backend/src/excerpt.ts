import type { Rule } from '@besafe/shared';
import { MASK, redactWithFocus } from './redaction';

const LIMIT = 200;

// T06 removes niqqud and collapses repeated letters. Align its output with
// the original text so the excerpt retains the user's spelling and punctuation.
function originalOffset(text: string, clean: string, index: number, normalize: (s: string) => string) {
    let position = 0;
    let offset = 0;
    for (const point of text) {
        const normalized = normalize(point);
        if (normalized && clean.startsWith(normalized, position)) {
            if (position + normalized.length > index) return offset;
            position += normalized.length;
        }
        offset += point.length;
    }
    return 0;
}

function splitMaskStart(points: string[], boundary: number): number | undefined {
    if (boundary === 0) return;
    const start = points.lastIndexOf('[', boundary - 1);
    if (start >= 0 && start + MASK.length > boundary &&
        points.slice(start, start + MASK.length).join('') === MASK) return start;
}

function windowAround(text: string, focus: number): string {
    const points = Array.from(text);
    if (points.length <= LIMIT) return text;
    const center = Array.from(text.slice(0, focus)).length;
    const start = Math.max(0, Math.min(center - LIMIT / 2, points.length - LIMIT));
    const end = start + LIMIT;
    // Move boundaries inward if they would split a placeholder.
    const leftMask = splitMaskStart(points, start);
    return points.slice(
        leftMask === undefined ? start : leftMask + MASK.length,
        splitMaskStart(points, end) ?? end
    ).join('');
}

/** Pass the reported rules in matchedRuleIds order, including disabled rules. */
export async function createReportExcerpt(text: string, rankedRules: readonly Rule[]): Promise<string> {
    const { compileRules, normalize } = await import('@besafe/rule-engine');
    const clean = normalize(text);
    let focus = 0; // A cached pattern may have changed since detection.
    for (const rule of compileRules(rankedRules)) {
        let first: RegExpExecArray | undefined;
        for (const pattern of rule.patterns) {
            const hit = pattern.exec(clean);
            if (hit?.[0] && (!first || hit.index < first.index)) first = hit;
        }
        if (first) {
            focus = originalOffset(text, clean, first.index + Math.floor(first[0].length / 2), normalize);
            break;
        }
    }
    const masked = redactWithFocus(text, focus);
    const excerpt = windowAround(masked.text, masked.focus);
    // A stale rule and long leading whitespace can leave the fallback blank.
    return excerpt.trim() ? excerpt : windowAround(masked.text.trimStart(), 0);
}
