/**
 * TEMPORARY hand-written `MatchResult` fixtures for the Playground and the tests.
 *
 * These follow the agreed contract: the official fields plus `language`, `hasSelfHarm` and
 * `displayCategories` (see contract/types.ts). They are UI-specific on purpose (three severities,
 * several categories, several explanations in one category, self_harm alone and mixed with
 * other categories). The `official` scenario is the exception: it is derived
 * from the official rule mock (docs/mocks/rules.response.json), see officialMocks.ts. No
 * official MatchResult mock exists yet.
 *
 * Wording comes from the approved designs where the design has it (medium, high and the
 * explanations of the multi-rule example). Texts marked "invented" are only placeholders
 * for the Playground and are not product copy.
 */
import type { DisplayCategory, Language, MatchResult } from "../src/ui/contract/types";
import { OFFICIAL_RULE } from "./officialMocks";

export const FIXTURE_IDS = [
  "low",
  "medium",
  "high",
  "multi",
  "sameCategory",
  "selfHarm",
  "mixedSelfHarm",
  "official",
  "noMatch",
] as const;
export type FixtureId = (typeof FIXTURE_IDS)[number];

type Localized<T> = Record<Language, T>;

interface FixtureSource {
  severity: NonNullable<MatchResult["severity"]>;
  category: NonNullable<MatchResult["category"]>;
  matchedRuleIds: string[];
  /** Reporting order (the matcher's ranking), the same for `matchedRuleIds`. */
  explanations: Localized<string[]>;
  alternatives: Localized<string[]>;
  /** Display order as the matcher supplies it. Omitted = one category holding `explanations`. */
  displayCategories?: Localized<DisplayCategory[]>;
  hasSelfHarm?: boolean;
}

const SOURCES: Record<Exclude<FixtureId, "noMatch" | "official">, FixtureSource> = {
  low: {
    severity: "low",
    category: "harassment",
    matchedRuleIds: ["fx_low_1"],
    explanations: {
      en: ["This might sound rude to the person reading it. A softer wording could help."], // invented
      he: ["זה עלול להישמע גס למי שקורא. ניסוח עדין יותר יכול לעזור."], // invented
    },
    alternatives: {
      en: ["Can we talk about this later?", "I see it differently. Can I explain?"], // invented
      he: ["אפשר לדבר על זה אחר כך?", "אני רואה את זה אחרת. אפשר להסביר?"], // invented
    },
  },
  medium: {
    severity: "medium",
    category: "harassment",
    matchedRuleIds: ["fx_medium_1"],
    explanations: {
      en: [
        "This comment insults someone directly. Words like this can hurt, even when they're meant as a joke.",
      ],
      he: ["התגובה כוללת עלבון ישיר שמכוון לאדם. מילים כאלה יכולות לפגוע, גם כשהן נכתבות \"בצחוק\"."],
    },
    alternatives: {
      en: [
        "What you did really hurt me. I need a break.",
        "I'm angry right now, let's talk when I calm down.",
        "I didn't like what happened. Can we talk about it?",
      ],
      he: [
        "מה שעשית ממש פגע בי, ואני צריכה הפסקה.",
        "אני כועסת עכשיו, נדבר כשאירגע.",
        "לא אהבתי את מה שקרה. אפשר לדבר על זה?",
      ],
    },
  },
  high: {
    severity: "high",
    category: "threats",
    matchedRuleIds: ["fx_high_1"],
    explanations: {
      en: ["This message threatens to hurt someone. If it feels scary, tell an adult you trust."],
      he: ["ההודעה כוללת איום לפגוע במישהו. אם זה מפחיד, כדאי לספר למבוגר שסומכים עליו."],
    },
    alternatives: {
      en: [
        "I'm very upset right now and I need some space.", // invented
        "I don't want to argue. Let's talk when we both calm down.", // invented
      ],
      he: [
        "אני מאוד כועס/ת עכשיו ואני צריך/ה קצת מרחב.", // invented
        "אני לא רוצה לריב. נדבר כששנינו נירגע.", // invented
      ],
    },
  },
  multi: {
    // Same example as the "Several rules match" design: threats (high) wins, then two medium.
    severity: "high",
    category: "threats",
    matchedRuleIds: ["fx_multi_1", "fx_multi_2", "fx_multi_3"],
    explanations: {
      en: [
        "This message threatens to hurt someone. If it feels scary, tell an adult you trust.",
        "This comment insults someone directly. Words like this can hurt, even when they're meant as a joke.",
        "This message shares private details about a person.", // invented
      ],
      he: [
        "ההודעה כוללת איום לפגוע במישהו. אם זה מפחיד, כדאי לספר למבוגר שסומכים עליו.",
        "התגובה כוללת עלבון ישיר שמכוון לאדם. מילים כאלה יכולות לפגוע, גם כשהן נכתבות \"בצחוק\".",
        "ההודעה חושפת פרטים פרטיים על אדם.", // invented
      ],
    },
    alternatives: {
      en: ["I'm very upset right now and I need some space."], // invented
      he: ["אני מאוד כועס/ת עכשיו ואני צריך/ה קצת מרחב."], // invented
    },
    displayCategories: {
      en: [
        { category: "threats", severity: "high", explanations: ["This message threatens to hurt someone. If it feels scary, tell an adult you trust."] },
        { category: "harassment", severity: "medium", explanations: ["This comment insults someone directly. Words like this can hurt, even when they're meant as a joke."] },
        { category: "personal_info", severity: "medium", explanations: ["This message shares private details about a person."] }, // invented
      ],
      he: [
        { category: "threats", severity: "high", explanations: ["ההודעה כוללת איום לפגוע במישהו. אם זה מפחיד, כדאי לספר למבוגר שסומכים עליו."] },
        { category: "harassment", severity: "medium", explanations: ["התגובה כוללת עלבון ישיר שמכוון לאדם. מילים כאלה יכולות לפגוע, גם כשהן נכתבות \"בצחוק\"."] },
        { category: "personal_info", severity: "medium", explanations: ["ההודעה חושפת פרטים פרטיים על אדם."] }, // invented
      ],
    },
  },
  sameCategory: {
    // Three matched rules, ONE category: "Show all (3)" must open all three explanations.
    severity: "high",
    category: "harassment",
    matchedRuleIds: ["fx_same_1", "fx_same_2", "fx_same_3"],
    explanations: {
      en: [
        "This comment insults someone directly. Words like this can hurt, even when they're meant as a joke.",
        "This message calls someone a name based on how they look.", // invented
        "This message tells someone they are not wanted.", // invented
      ],
      he: [
        "התגובה כוללת עלבון ישיר שמכוון לאדם. מילים כאלה יכולות לפגוע, גם כשהן נכתבות \"בצחוק\".",
        "ההודעה מכנה אדם בכינוי פוגעני על סמך המראה שלו.", // invented
        "ההודעה אומרת לאדם שלא רוצים אותו.", // invented
      ],
    },
    alternatives: {
      en: ["I'm angry right now, let's talk when I calm down."],
      he: ["אני כועס/ת עכשיו, נדבר כשאירגע."],
    },
  },
  selfHarm: {
    severity: "high",
    category: "self_harm",
    matchedRuleIds: ["fx_self_harm_1"],
    explanations: {
      en: ["This text talks about self-harm or distress."], // invented
      he: ["הטקסט מדבר על פגיעה עצמית או על מצוקה."], // invented
    },
    // The matcher keeps `alternatives` empty whenever hasSelfHarm is true (agreed with Noa).
    alternatives: { en: [], he: [] },
    hasSelfHarm: true,
  },
  mixedSelfHarm: {
    // The case that shows the priority: threats is high and wins the ranking (so the top-level
    // severity and category are threats/high), but a LOW self_harm rule also matched. The matcher
    // supplies self_harm first in `displayCategories` and sets hasSelfHarm, so the support UI
    // wins. The reporting order (`explanations`) is NOT the display order.
    severity: "high",
    category: "threats",
    matchedRuleIds: ["fx_mixed_1", "fx_mixed_2", "fx_mixed_3", "fx_mixed_4"],
    explanations: {
      en: [
        "This message threatens to hurt someone. If it feels scary, tell an adult you trust.",
        "This comment insults someone directly. Words like this can hurt, even when they're meant as a joke.",
        "This text talks about self-harm or distress.", // invented
        "This text says the person feels they are a burden.", // invented
      ],
      he: [
        "ההודעה כוללת איום לפגוע במישהו. אם זה מפחיד, כדאי לספר למבוגר שסומכים עליו.",
        "התגובה כוללת עלבון ישיר שמכוון לאדם. מילים כאלה יכולות לפגוע, גם כשהן נכתבות \"בצחוק\".",
        "הטקסט מדבר על פגיעה עצמית או על מצוקה.", // invented
        "הטקסט אומר שהאדם מרגיש שהוא נטל.", // invented
      ],
    },
    alternatives: { en: [], he: [] },
    hasSelfHarm: true,
    displayCategories: {
      en: [
        { category: "self_harm", severity: "low", explanations: ["This text talks about self-harm or distress.", "This text says the person feels they are a burden."] },
        { category: "threats", severity: "high", explanations: ["This message threatens to hurt someone. If it feels scary, tell an adult you trust."] },
        { category: "harassment", severity: "medium", explanations: ["This comment insults someone directly. Words like this can hurt, even when they're meant as a joke."] },
      ],
      he: [
        { category: "self_harm", severity: "low", explanations: ["הטקסט מדבר על פגיעה עצמית או על מצוקה.", "הטקסט אומר שהאדם מרגיש שהוא נטל."] },
        { category: "threats", severity: "high", explanations: ["ההודעה כוללת איום לפגוע במישהו. אם זה מפחיד, כדאי לספר למבוגר שסומכים עליו."] },
        { category: "harassment", severity: "medium", explanations: ["התגובה כוללת עלבון ישיר שמכוון לאדם. מילים כאלה יכולות לפגוע, גם כשהן נכתבות \"בצחוק\"."] },
      ],
    },
  },
};

/** A fresh MatchResult for the given scenario and language (a new object every call). */
export function fixtureFor(id: FixtureId, language: Language): MatchResult {
  if (id === "noMatch") {
    return {
      matched: false,
      severity: null,
      category: null,
      language,
      hasSelfHarm: false,
      displayCategories: [],
      matchedRuleIds: [],
      explanations: [],
      alternatives: [],
    };
  }
  if (id === "official") {
    // Single matching rule: its own category and severity, explanation and alternatives.
    return {
      matched: true,
      severity: OFFICIAL_RULE.severity,
      category: OFFICIAL_RULE.category,
      language,
      hasSelfHarm: OFFICIAL_RULE.category === "self_harm",
      displayCategories: [
        {
          category: OFFICIAL_RULE.category,
          severity: OFFICIAL_RULE.severity,
          explanations: [OFFICIAL_RULE.explanationsByLanguage[language]],
        },
      ],
      matchedRuleIds: [OFFICIAL_RULE.ruleId],
      explanations: [OFFICIAL_RULE.explanationsByLanguage[language]],
      alternatives: [...OFFICIAL_RULE.alternativesByLanguage[language]],
    };
  }
  const source = SOURCES[id];
  return {
    matched: true,
    severity: source.severity,
    category: source.category,
    language,
    hasSelfHarm: source.hasSelfHarm ?? false,
    displayCategories: (source.displayCategories?.[language] ?? [
      { category: source.category, severity: source.severity, explanations: source.explanations[language] },
    ]).map((group) => ({ ...group, explanations: [...group.explanations] })),
    matchedRuleIds: [...source.matchedRuleIds],
    explanations: [...source.explanations[language]],
    alternatives: [...source.alternatives[language]],
  };
}
