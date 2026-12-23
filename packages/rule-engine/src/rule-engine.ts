import type { CompiledRule, Language, MatchResult, Rule, Severity, Source } from './types.js';

const ORDER: Record<Severity, number> = { low: 1, medium: 2, high: 3 };
const FINALS: Record<string, string> = { 'ם': 'מ', 'ן': 'נ', 'ך': 'כ', 'ף': 'פ', 'ץ': 'צ' };

/**
 * Cleans a text so every spelling trick looks the same:
 * lowercase, 0/1/@ to o/i/a, no niqqud, final letters unified,
 * and letters repeated 3+ times collapsed to one.
 */
export function normalize(text: string): string {
  if (typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .replace(/0/g, 'o')
    .replace(/1/g, 'i')
    .replace(/@/g, 'a')
    .replace(/[֑-ׇ]/g, '')
    .replace(/[םןךףץ]/g, ch => FINALS[ch] ?? ch)
    .replace(/(.)\1{2,}/g, '$1');
}

/** Hebrew wins positive ties. With no letters, default to English. */
export function detectLanguage(text: string): Language {
  const he = (text.match(/[א-ת]/g) || []).length;
  const en = (text.match(/[a-z]/gi) || []).length;
  return he > 0 && he >= en ? 'he' : 'en';
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The word itself, cleaned and escaped. In Hebrew every ו is optional.
function wordSource(keyword: string, language: Language): string {
  const word = escapeRegex(normalize(keyword).trim());
  return language === 'he' ? word.replace(/ו/g, 'ו?') : word;
}

// Adds the word boundaries. Hebrew: optional prefixes before, optional ending after.
function wrap(source: string, language: Language): string {
  return language === 'he'
    ? '(?<![א-ת])[ושהבלמכ]{0,2}(?:' + source + ')(?:ת|ימ|ות)?(?![א-ת])'
    : '(?<![a-z])(?:' + source + ')(?![a-z])';
}

/** Builds the search pattern of one keyword. */
export function buildPattern(keyword: string, language: Language): RegExp {
  return new RegExp(wrap(wordSource(keyword, language), language));
}

// One regex for all the keywords of one language. Empty keywords are skipped.
function buildGroup(keywords: readonly string[] | undefined, language: Language): RegExp | null {
  const sources = (keywords ?? [])
    .filter(k => typeof k === 'string')
    .map(k => wordSource(k, language))
    .filter(s => s.length > 0);
  return sources.length ? new RegExp(wrap(sources.join('|'), language)) : null;
}

/** Builds all the regexes once, so matchText can run fast many times. */
export function compileRules(rules: readonly Rule[]): CompiledRule[] {
  return rules.map((rule, index) => ({
    ruleId: rule.ruleId,
    category: rule.category,
    severity: rule.severity,
    explanations: rule.explanationsByLanguage ?? {},
    readerExplanations: rule.readerExplanationsByLanguage,
    alternatives: rule.alternativesByLanguage ?? {},
    order: index, // GET /rules delivers sortOrder, then ASCII ruleId.
    patterns: [
      buildGroup(rule.patternsByLanguage?.he, 'he'),
      buildGroup(rule.patternsByLanguage?.en, 'en'),
    ].filter((p): p is RegExp => p !== null),
  }));
}

/**
 * Checks a text against the compiled rules.
 * Highest severity first, ties by rule order. Alternatives only for 'dm_draft'.
 */
export function matchText(
  text: string,
  compiledRules: readonly CompiledRule[],
  source: Source,
): MatchResult {
  const clean = normalize(text);
  return resultFor(
    compiledRules.filter(rule => rule.patterns.some(p => p.test(clean))),
    detectLanguage(clean),
    source,
  );
}

/**
 * The result for rules that were found some other way (T22: the AI names the rules by id).
 * Ids that are not in the rules are skipped. Same order and grouping as matchText.
 */
export function resultForRuleIds(
  ruleIds: readonly string[],
  text: string,
  compiledRules: readonly CompiledRule[],
  source: Source,
): MatchResult {
  const ids = new Set(ruleIds);
  return resultFor(
    compiledRules.filter(rule => ids.has(rule.ruleId)),
    detectLanguage(normalize(text)),
    source,
  );
}

function resultFor(found: readonly CompiledRule[], lang: Language, source: Source): MatchResult {
  const matched = [...found]
    .sort((a, b) => (ORDER[b.severity] ?? 0) - (ORDER[a.severity] ?? 0) || a.order - b.order);
  const top = matched[0];
  // Group for the UI without changing the ranking used for reports.
  const displayCategories: MatchResult['displayCategories'] = [];
  const explanations: string[] = [];
  for (const rule of matched) {
    let group = displayCategories.find(item => item.category === rule.category);
    if (!group) {
      group = { category: rule.category, severity: rule.severity, explanations: [] };
      if (rule.category === 'self_harm') displayCategories.unshift(group);
      else displayCategories.push(group);
    }
    const explanation = source === 'dm_draft' ? rule.explanations[lang]
      : rule.readerExplanations?.[lang] ?? rule.explanations[lang];
    if (explanation) {
      group.explanations.push(explanation);
      explanations.push(explanation);
    }
  }
  const hasSelfHarm = displayCategories[0]?.category === 'self_harm';

  return {
    matched: matched.length > 0,
    language: lang,
    hasSelfHarm,
    displayCategories,
    severity: top ? top.severity : null,
    category: top ? top.category : null,
    matchedRuleIds: matched.map(r => r.ruleId),
    explanations,
    alternatives:
      source === 'dm_draft' && !hasSelfHarm
        ? [...new Set(matched.flatMap(r => r.alternatives[lang] ?? []))]
        : [],
  };
}
