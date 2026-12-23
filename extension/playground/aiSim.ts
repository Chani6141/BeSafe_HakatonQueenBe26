import type { AiOutcome } from "../src/messages";

/**
 * Simulated Warnly AI answers for the Playground. Pick one with `?ai=` in the address:
 * ok, slow (loading for 4 s, then ok), unavailable, flaky (unavailable first, ok after Try again), clean, selfharm, off.
 * Without `?ai=` the popover has no AI block, as when the AI switch is off.
 */
const mode = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("ai");
let calls = 0;

const ok: AiOutcome = {
  status: "ok",
  analysis: {
    detection: {
      category: "harassment",
      severity: "medium",
      explanation: "This doesn't sound like friends joking: it tries to isolate someone.",
      matchedRuleIds: ["harassment_001"],
    },
    guidance: { whatToDo: "If it keeps happening, save a screenshot and tell an adult you trust.", resourceIds: [] },
    suggestedResponse: null,
    severeSexualOffense: false,
    confidence: 0.92,
  },
};
const okHe: AiOutcome = {
  status: "ok",
  analysis: {
    ...ok.analysis,
    detection: { ...ok.analysis.detection!, explanation: "זה לא נשמע כמו חברים שמתלוצצים: זה מנסה לבודד מישהי." },
    guidance: { whatToDo: "אם זה ממשיך, כדאי לשמור צילום מסך ולספר למבוגר שאפשר לסמוך עליו.", resourceIds: [] },
  },
};

/** Undefined when the Playground was opened without `?ai=`: then there is no AI handler at all. */
export function aiHandler(getLanguage: () => "he" | "en"): (() => Promise<AiOutcome>) | undefined {
  if (!mode) return undefined;
  return async () => {
    calls += 1;
    const language = getLanguage();
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    switch (mode) {
      case "slow":
        await wait(4000);
        return language === "he" ? okHe : ok;
      case "unavailable":
        await wait(600);
        return { status: "unavailable" };
      case "flaky":
        await wait(600);
        return calls % 2 === 1 ? { status: "unavailable" } : language === "he" ? okHe : ok;
      case "clean":
        return { status: "ok", analysis: { detection: null, guidance: null, suggestedResponse: null, severeSexualOffense: false, confidence: 0.98 } };
      case "selfharm":
        // Synthetic: the model prose and the draft below must never appear; the popover shows the local support card.
        await wait(600);
        return {
          status: "ok",
          analysis: {
            detection: { category: "self_harm", severity: "high", explanation: "MODEL PROSE call 03-1234567", matchedRuleIds: ["selfharm_001"] },
            guidance: { whatToDo: "MODEL ADVICE", resourceIds: ["eran", "sahar"] },
            suggestedResponse: null,
            severeSexualOffense: false,
            confidence: 0.95,
          },
        };
      case "off":
        return { status: "off" };
      default:
        await wait(600);
        return language === "he" ? okHe : ok;
    }
  };
}
