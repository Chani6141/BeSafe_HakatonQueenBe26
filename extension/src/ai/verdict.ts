/**
 * The AI's verdict on one text (T22), as the service worker gives it to the page.
 *
 * It comes from the model in the browser, or from the server when the model was not sure.
 * The page turns it into the same MatchResult as the rules (see content/aiResult.ts), so every
 * badge, popover and report works the same way in both modes.
 */
import type { Category, ResourceId, Severity } from "@besafe/shared";

/** Above this the browser's answer is used. At or below it, the text goes to the server (Eden). */
export const LOCAL_CONFIDENCE_THRESHOLD = 0.7;

export interface AiVerdict {
  origin: "browser" | "server";
  /** 0 to 1. */
  confidence: number;
  /** Null: nothing harmful. */
  detection: {
    category: Category;
    severity: Severity;
    /** The rules the AI connected to the text. Empty: no rule fits, so there is no report. */
    matchedRuleIds: string[];
    /** The server's own explanation. The browser's model has none: the rule explains. */
    explanation: string | null;
  } | null;
  /** From the server only. */
  guidance: { whatToDo: string; resourceIds: ResourceId[] } | null;
  /** From the server only, and only for a draft. */
  suggestedResponse: string | null;
  /** From the server only: a severe sexual offense, with high confidence. */
  severeSexualOffense: boolean;
}
