/**
 * Warnly AI analysis from the page (W4). The badge calls it only after the user turned Warnly AI on
 * and opened the explanation of one flagged item; nothing is sent while scanning.
 *
 *   onAnalyze -> analyze(item, checked) -> ANALYZE { source, text, languageHint } -> AiOutcome
 *
 * Drafts are never analyzed. Failures never throw: the badge gets { status: "unavailable" }.
 */
import type { AnalyzeRequest } from "@besafe/shared";
import type { AiOutcome } from "../messages";
import type { PageText } from "./pageTexts";
import { limitText } from "./reports";
import type { CheckedText } from "./resultMemory";

const OFF: AiOutcome = { status: "off" };
const UNAVAILABLE: AiOutcome = { status: "unavailable" };

export function createAnalyzer(sendAnalyze: (request: AnalyzeRequest) => Promise<AiOutcome>) {
  /** The same text asked twice at once (a double click) shares one message. In memory only. */
  const inFlight = new Map<string, Promise<AiOutcome>>();

  return {
    async analyze(item: PageText, checked: CheckedText): Promise<AiOutcome> {
      if ((item.source as string) === "dm_draft") return OFF;
      const text = limitText(item.text.trim());
      if (!text) return OFF;

      const request: AnalyzeRequest = { source: item.source, text, languageHint: checked.result.language };
      const key = `${request.source}\n${text}`;
      let pending = inFlight.get(key);
      if (!pending) {
        pending = ask(sendAnalyze, request).finally(() => inFlight.delete(key));
        inFlight.set(key, pending);
      }
      return pending;
    },
  };
}

async function ask(send: (request: AnalyzeRequest) => Promise<AiOutcome>, request: AnalyzeRequest): Promise<AiOutcome> {
  try {
    const outcome = await send(request);
    const valid =
      outcome?.status === "off" ||
      outcome?.status === "unavailable" ||
      (outcome?.status === "ok" && typeof outcome.analysis === "object" && outcome.analysis !== null);
    return valid ? outcome : UNAVAILABLE;
  } catch {
    return UNAVAILABLE;
  }
}
