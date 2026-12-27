import type { EventRequest, MatchResult, Source } from "@besafe/shared";
import { compileRules, matchText } from "../../../packages/rule-engine/src/rule-engine";

/** The rules, ready for checking. Make a new one when rulesVersion changes. */
export interface ActiveRules {
  version: number;
  compiled: ReturnType<typeof compileRules>;
}

export interface TextToCheck {
  element: Element;
  text: string;
  source: Source;
  /** A name that stays the same when Instagram builds the element again, or null if there is none. */
  key: string | null;
}

export interface CheckedText {
  result: MatchResult;
  /** The id of this detection, also for reports. Null when nothing matched. */
  eventId: string | null;
  /** The event to send, only the first time. Null when there is nothing new to count. */
  newEvent: EventRequest | null;
}

interface SavedResult {
  text: string;
  rulesVersion: number;
  /** The AI's result (T22), or undefined when the rules decided. */
  given: MatchResult | undefined;
  result: MatchResult;
  /**
   * The eventId of every group of rules that matched here. One post has a short text in the feed
   * and a long one in the popup, so the result can go back and forth without being a new detection.
   */
  eventIds: Map<string, string>;
}

/**
 * Remembers what was already checked, so each text is checked and counted once.
 * It lives only in the page's memory: it holds texts, so it is never saved or sent.
 */
export function createResultMemory() {
  const byKey = new Map<string, SavedResult>();
  // For texts without a key. An element that Instagram deletes is forgotten with it.
  const byElement = new WeakMap<Element, SavedResult>();

  return {
    /** `given`: the AI's result (T22). Without it, the rules check the text. */
    check({ element, text, source, key }: TextToCheck, rules: ActiveRules, given?: MatchResult): CheckedText {
      const saved = key === null ? byElement.get(element) : byKey.get(key);
      const isSame = saved?.text === text && saved.rulesVersion === rules.version && saved.given === given;
      const result = isSame ? saved.result : (given ?? matchText(text, rules.compiled, source));
      const eventIds = saved?.eventIds ?? new Map<string, string>();

      if (!isSame) {
        const next = { text, rulesVersion: rules.version, given, result, eventIds };
        if (key === null) byElement.set(element, next);
        else byKey.set(key, next);
      }
      // The AI found something no rule names: shown, but not counted and not reportable.
      if (!result.matched || result.matchedRuleIds.length === 0) return { result, eventId: null, newEvent: null };

      // The order is part of the name: the server refuses an eventId that comes back with another order.
      const { language, matchedRuleIds } = result;
      const ruleGroup = matchedRuleIds.join(" ");
      const knownId = eventIds.get(ruleGroup);
      if (knownId) return { result, eventId: knownId, newEvent: null };

      const eventId = crypto.randomUUID();
      eventIds.set(ruleGroup, eventId);
      return { result, eventId, newEvent: { eventId, source, language, matchedRuleIds } };
    },
  };
}
