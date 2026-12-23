/**
 * Warnly AI analysis from the page (W4). The badge calls it only after the user turned Warnly AI on
 * and opened the explanation of one flagged item; nothing is sent while scanning.
 *
 *   onAnalyze -> analyze(item, checked) -> mask personal details -> limit -> ANALYZE -> AiOutcome
 *
 * Drafts are never analyzed. Failures never throw: the badge gets { status: "unavailable" }.
 * Personal details (email, phone, @username) are masked here, before anything leaves the page.
 * Only the masked text is used for the request and for the cache key; the raw text is never kept.
 */
import type { AnalyzeRequest } from "@besafe/shared";
import type { AiOutcome } from "../messages";
import { redactPersonalInfo } from "../redaction";
import type { PageText } from "./pageTexts";
import { limitText } from "./reports";
import type { CheckedText } from "./resultMemory";

const OFF: AiOutcome = { status: "off" };
const UNAVAILABLE: AiOutcome = { status: "unavailable" };

/** Most answers kept in memory. The oldest goes first. */
export const MAX_CACHED_ANALYSES = 50;
/** An answer is reused for this long, then asked again (also bounds a stale answer after AI is turned off). */
export const ANALYSIS_TTL_MS = 5 * 60 * 1000;

export function createAnalyzer(sendAnalyze: (request: AnalyzeRequest) => Promise<AiOutcome>) {
  /** The same request asked twice at once (a double click) shares one message. In memory only. */
  const inFlight = new Map<string, Promise<AiOutcome>>();
  /** Only successful answers. Keys hold masked text only. Map keeps insertion order: oldest first. */
  const cache = new Map<string, { outcome: AiOutcome; at: number }>();
  /** Raised by reset(): an answer that was asked in an older generation is not cached. */
  let generation = 0;

  async function run(key: string, request: AnalyzeRequest, startedIn: number): Promise<AiOutcome> {
    const outcome = await ask(sendAnalyze, request);
    if (outcome.status === "ok" && startedIn === generation) {
      cache.delete(key);
      cache.set(key, { outcome, at: Date.now() });
      while (cache.size > MAX_CACHED_ANALYSES) cache.delete(cache.keys().next().value as string);
    }
    return outcome;
  }

  return {
    async analyze(item: PageText, checked: CheckedText): Promise<AiOutcome> {
      if ((item.source as string) === "dm_draft") return OFF;
      // Mask first, then cut: a personal detail must not be cut in half and slip through.
      const text = limitText(redactPersonalInfo(item.text.trim())).trim();
      if (!text) return OFF;

      const request: AnalyzeRequest = { source: item.source, text, languageHint: checked.result.language };
      const key = `${request.source}\n${request.languageHint}\n${text}`;

      const cached = cache.get(key);
      if (cached) {
        if (Date.now() - cached.at < ANALYSIS_TTL_MS) return cached.outcome;
        cache.delete(key);
      }

      let pending = inFlight.get(key);
      if (!pending) {
        const created: Promise<AiOutcome> = run(key, request, generation).finally(() => {
          if (inFlight.get(key) === created) inFlight.delete(key);
        });
        pending = created;
        inFlight.set(key, pending);
      }
      return pending;
    },
    /** Forget every answer and stop sharing requests in flight (page changed, rules or settings changed). */
    reset(): void {
      generation += 1;
      cache.clear();
      inFlight.clear();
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
