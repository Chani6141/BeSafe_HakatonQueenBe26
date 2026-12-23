import {
    AnalyzeResponseSchema, type AnalyzeRequest, type AnalyzeResponse, type Rule
} from '@besafe/shared';
import { redactPersonalInfo } from '../redaction';

const rank = { low: 1, medium: 2, high: 3 };

export function orderMatches(ids: string[], rules: Rule[]) {
    const selected = new Set(ids);
    const priority = (rule: Rule) => rule.category === 'self_harm' ? 4 : rank[rule.severity];
    return rules.filter(rule => selected.has(rule.ruleId)).sort((a, b) => priority(b) - priority(a));
}

function safeProse(text: string) {
    return redactPersonalInfo(text) === text && !/(?:www\.|https?:|\b[\w-]+\.[a-z]{2,}\b)/iu.test(text);
}

export function validateVerdict(raw: unknown, rules: Rule[]) {
    if (!raw || typeof raw !== 'object' || !('needsReview' in raw) || typeof raw.needsReview !== 'boolean') {
        throw new Error('Invalid review decision');
    }
    const { needsReview, ...body } = raw;
    const result = AnalyzeResponseSchema.parse(body);
    const { detection, guidance, suggestedResponse } = result;
    if (detection) {
        // The model may select rules, but the admin controls category and severity.
        const matches = orderMatches(detection.matchedRuleIds, rules);
        const primary = matches[0];
        if (!primary || matches.length !== detection.matchedRuleIds.length ||
            detection.category !== primary.category || detection.severity !== primary.severity) {
            throw new Error('Inconsistent classification');
        }
        detection.matchedRuleIds = matches.map(rule => rule.ruleId);
        for (const text of [detection.explanation, guidance?.whatToDo, suggestedResponse]) {
            if (text && !safeProse(text)) throw new Error('Unsafe response');
        }
    }
    return { result, needsReview };
}

// Each refresh of the active rules creates a new items array.
type Engine = typeof import('@besafe/rule-engine', { with: { 'resolution-mode': 'import' } });
const compiledRules = new WeakMap<Rule[], ReturnType<Engine['compileRules']>>();

export async function matchRuleIds({ text, source }: AnalyzeRequest, rules: Rule[]) {
    const { compileRules, matchText } = await import('@besafe/rule-engine');
    let compiled = compiledRules.get(rules);
    if (!compiled) {
        compiled = compileRules(rules);
        compiledRules.set(rules, compiled);
    }
    return matchText(text, compiled, source).matchedRuleIds;
}

// A zero score denotes the absence of an AI verdict. Local rules never authorize incident intake.
export async function localVerdict(request: AnalyzeRequest, rules: Rule[], ids?: string[]): Promise<AnalyzeResponse> {
    const { source, languageHint: lang } = request;
    const matches = orderMatches(ids ?? await matchRuleIds(request, rules), rules);
    const primary = matches[0];
    const local = { confidence: 0, severeSexualOffense: false, suggestedResponse: null };
    if (!primary) return { ...local, detection: null, guidance: null };

    const support = primary.category === 'self_harm';
    const draft = source === 'dm_draft';
    const he = lang === 'he';
    const explanation = (!draft && primary.readerExplanationsByLanguage?.[lang]) ||
        primary.explanationsByLanguage[lang];
    const whatToDo = support
        ? (he ? 'אפשר לפנות לאדם קרוב ולבקש תמיכה.' : 'Consider reaching out to someone you trust for support.')
        : draft
            ? (he ? 'כדאי לקרוא שוב לפני השליחה.' : 'Consider reviewing this before sending.')
            : (he ? 'אפשר לעצור ולבחור אם להגיב.' : 'Take a moment to decide whether to reply.');
    const fallback = {
        ...local,
        detection: {
            category: primary.category, severity: primary.severity,
            explanation, matchedRuleIds: matches.map(rule => rule.ruleId)
        },
        guidance: { whatToDo, resourceIds: support ? ['eran', 'sahar'] : [] },
        suggestedResponse: draft && !support ? primary.alternativesByLanguage[lang][0] ?? null : null
    };
    const parsed = AnalyzeResponseSchema.safeParse(fallback);
    if (parsed.success && safeProse(explanation) && (!fallback.suggestedResponse || safeProse(fallback.suggestedResponse))) {
        return parsed.data;
    }
    // Admin copy may contain a phone number or URL forbidden by the analysis contract.
    return AnalyzeResponseSchema.parse({
        ...fallback, suggestedResponse: null,
        detection: { ...fallback.detection, explanation: support
            ? (he ? 'יש מי שיכול להקשיב ולעזור.' : 'Support is available.')
            : (he ? 'התוכן הזה עלול לפגוע.' : 'This content may be hurtful.') }
    });
}
