/**
 * TEMPORARY hand-written `MatchResult` fixtures for the Playground and the tests.
 *
 * TODO(T01/T06): replace or complement with the official mock JSON when `docs/mocks` exists.
 * These follow the contract draft (docs/api-contract.md section 6) plus `language`.
 *
 * Wording comes from the approved designs where the design has it (medium, high and the
 * explanations of the multi-rule example). Texts marked "invented" are only placeholders
 * for the Playground and are not product copy.
 */
import type { Language, MatchResult } from "../src/ui/contract/types";

export const FIXTURE_IDS = ["low", "medium", "high", "multi", "selfHarm", "noMatch"] as const;
export type FixtureId = (typeof FIXTURE_IDS)[number];

type Localized<T> = Record<Language, T>;

interface FixtureSource {
  severity: MatchResult["severity"];
  category: MatchResult["category"];
  matchedRuleIds: string[];
  explanations: Localized<string[]>;
  alternatives: Localized<string[]>;
}

const SOURCES: Record<Exclude<FixtureId, "noMatch">, FixtureSource> = {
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
  },
  selfHarm: {
    severity: "high",
    category: "self_harm",
    matchedRuleIds: ["fx_self_harm_1"],
    explanations: {
      en: ["This text talks about self-harm or distress."], // invented
      he: ["הטקסט מדבר על פגיעה עצמית או על מצוקה."], // invented
    },
    // On purpose NOT empty: the matcher may return alternatives, and the UI must suppress them.
    alternatives: {
      en: ["Maybe say it another way."], // invented
      he: ["אולי כדאי לנסח אחרת."], // invented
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
      matchedRuleIds: [],
      explanations: [],
      alternatives: [],
    };
  }
  const source = SOURCES[id];
  return {
    matched: true,
    severity: source.severity,
    category: source.category,
    language,
    matchedRuleIds: [...source.matchedRuleIds],
    explanations: [...source.explanations[language]],
    alternatives: [...source.alternatives[language]],
  };
}
