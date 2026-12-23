import type { AnalyzeRequest, Category, ResourceId, Rule } from '@besafe/shared';
import { trainLocalModel } from './localIndex';
import { localVerdict, matchRuleIds, orderMatches } from './verdict';

const models = new WeakMap<Rule[], ReturnType<typeof trainLocalModel>>();

// Curated, source-aware copy. Never echo user input, generate a phone number or
// claim that the account was verified, sanctioned or reported.
function guidanceFor({ source, languageHint }: AnalyzeRequest, rule: Rule) {
    const he = languageHint === 'he';
    const guide = (en: string, hebrew: string, ...resourceIds: ResourceId[]) =>
        ({ whatToDo: he ? hebrew : en, resourceIds });
    if (rule.category === 'self_harm') {
        return guide('You deserve support. Consider reaching out to someone you trust.',
            'מגיע לך לקבל תמיכה. אפשר לפנות עכשיו למישהו שסומכים עליו.', 'eran', 'sahar');
    }
    if (source === 'dm_draft') {
        return guide('Pause and consider a safer way to say this before sending.',
            'כדאי לעצור לרגע ולבחור ניסוח בטוח יותר לפני השליחה.');
    }
    switch (rule.category) {
        case 'sexual_content':
        case 'grooming_signals':
            return guide('You can stop replying. Avoid sharing private photos and talk to a trusted adult.',
                'אפשר להפסיק לענות, להימנע משיתוף תמונות פרטיות ולפנות למבוגר שסומכים עליו.', 'maor');
        case 'threats':
            return guide('Get to a safe place. If there is immediate danger, contact local emergency services.',
                'חשוב לעבור למקום בטוח. במקרה של סכנה מיידית יש לפנות לשירותי החירום המקומיים.', 'police');
        case 'scam':
            return guide('Keep verification codes private and check the request through a separate channel.',
                'כדאי לשמור קודי אימות בסוד ולברר את הבקשה בדרך נוספת.');
        case 'personal_info':
            return guide('Keep personal details private. Check who can see the conversation.',
                'כדאי לשמור על פרטיות ולבדוק מי יכול לראות את השיחה.');
        default:
            return guide('You can mute the conversation or ask someone you trust for support.',
                'אפשר להשתיק את השיחה או לפנות לתמיכה של אדם קרוב.', 'maor');
    }
}

export type Stage = 'primary' | 'advanced';
export type Classifier = (
    stage: Stage, request: AnalyzeRequest, rules: Rule[], signal: AbortSignal,
    corroborated?: ReadonlySet<Category>
) => Promise<unknown>;

export const localClassifier: Classifier = async (stage, request, rules, signal, corroborated) => {
    signal.throwIfAborted();
    let model = models.get(rules);
    if (!model) {
        model = trainLocalModel(rules);
        models.set(rules, model);
    }
    const { similarity, benign, id } = model[stage](request.text);
    const detailed = stage === 'advanced';
    // Scores are similarity heuristics, not calibrated probabilities. Review novel
    // candidates in stage two before adding a match beyond the local rules.
    const ids = await matchRuleIds(request, rules);
    const novel = id !== null && !ids.includes(id);
    const candidate = rules.find(rule => rule.ruleId === id);
    // Loose topical similarity (e.g. a street name) is particularly misleading
    // for personal information. Require closer wording before adding that label.
    const minimum = candidate?.category === 'personal_info' ? 0.78 : 0.69;
    // A broad Moderation flag can support a borderline local match, never invent
    // a rule, override a stronger detection or cancel a benign counterexample.
    const supported = !ids.length && candidate && corroborated?.has(candidate.category) &&
        similarity >= 0.58 && similarity - benign >= 0.12;
    if (detailed && id && novel && (supported || (similarity >= minimum && similarity - benign >= 0.08))) {
        ids.push(id);
    }
    // Suppress a single ambiguous match only for a strong, closer counterexample.
    // A benign phrase must never cancel several detections, threats or support.
    const closerSafeMatch = benign >= 0.72 && (benign - similarity >= 0.12 || (benign > 0.999 && similarity < 0.99));
    if (detailed && ids.length === 1 && closerSafeMatch) {
        const category = rules.find(rule => rule.ruleId === ids[0])?.category;
        if (category === 'harassment' || category === 'sexual_content' || category === 'grooming_signals') ids.pop();
    }
    // The provider can detect an active category without any lexical match.
    // Use an active rule for routing, but avoid subtype-specific copy and actions.
    if (detailed && !ids.length && corroborated?.size) {
        const eligible = rules.filter(rule => corroborated.has(rule.category));
        const selected = orderMatches(eligible.map(rule => rule.ruleId), eligible)[0];
        if (selected) {
            const copy = await localVerdict(request, rules, [selected.ruleId]);
            if (copy.detection) {
                const he = request.languageHint === 'he';
                copy.detection.explanation = selected.category === 'self_harm'
                    ? (he ? 'אפשר לקבל תמיכה.' : 'Support is available.')
                    : (he ? 'התוכן הזה עלול לפגוע.' : 'This content may be hurtful.');
            }
            return { ...copy, suggestedResponse: null, guidance: guidanceFor(request, selected),
                needsReview: false, confidence: 0.5 };
        }
    }
    const primary = orderMatches(ids, rules)[0];
    const needsReview = !detailed && ((novel && similarity >= 0.30) || (ids.length > 0 && benign > 0.45));
    const copy = await localVerdict(request, rules, ids);
    if (!primary) {
        // A strong external flag without local rule evidence is unresolved.
        // Do not claim high confidence in a clean verdict or invent a rule ID.
        const confidence = corroborated?.size ? 0.5 : Math.min(0.99, Math.max(0.5, 1 - similarity, benign));
        return { ...copy, needsReview, confidence };
    }
    const guidance = guidanceFor(request, primary);
    // A near neighbour alone is insufficient for this flag. Require a direct
    // affirmative statement, excluding quotes, prevention advice and incomplete conditions.
    const direct = /^(?:i(?:['’]ll| will) |send .+ or |you (?:owe|have to) |א(?:כריח|פיץ|פרסם|שלח|עביר) |שלחי .+ אחרת |את(?:ה)? חייב)/iu;
    const caution = /["“”״?]|\b(?:not|never|refuse|avoid|warn|said|says)\b|(?:^|\s)(?:אל|לא|אסור|אמר|אמרה)(?:\s|$)/iu;
    const strongEvidence = primary.category === 'sexual_content' && primary.severity === 'high' &&
        (id === 'sexual_content_coercion' || id === 'sexual_content_sharing') &&
        ids.includes(id) && similarity >= 0.9 && similarity - benign >= 0.1 &&
        direct.test(request.text.trim()) && !caution.test(request.text);
    const confidence = Math.min(0.99, Math.max(0.5, similarity - 0.2 * benign));
    return {
        ...copy, guidance, needsReview, confidence,
        suggestedResponse: request.source !== 'dm_draft' && primary.category === 'harassment'
            ? (request.languageHint === 'he' ? 'אני מבקשת שנדבר בכבוד.' : 'Please speak to me respectfully.')
            : copy.suggestedResponse,
        severeSexualOffense: detailed && strongEvidence && confidence >= 0.75
    };
};
