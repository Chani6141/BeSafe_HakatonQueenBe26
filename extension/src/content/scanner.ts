/**
 * The scan loop (T11): after every change in the Instagram page, check the texts, show or remove
 * badges, and count each new detection once.
 *
 *   page changed -> readPage -> resultMemory -> badge on the page -> MATCH_EVENT (only new ones)
 *
 * Privacy: the texts stay in the page. Only the event (ids, source and language) leaves it.
 *
 * AI mode (T22): each new text goes to the service worker (ANALYZE_TEXT), and its badge waits
 * for the AI. The AI's verdict replaces the rules. No verdict (the server did not answer): the
 * rules decide, as without AI. A severe sexual offense also sends an incident with the author.
 */
import type { EventRequest, Rule, WatchlistIncidentRequest } from "@besafe/shared";
import { compileRules, detectLanguage, normalize } from "../../../packages/rule-engine/src/rule-engine";
import type { AiVerdict } from "../ai/verdict";
import { renderBadge, type BadgeHandle } from "../ui/renderBadge";
import { resultOfVerdict, type AiResult } from "./aiResult";
import { readPage, type PageText } from "./pageTexts";
import { forReader } from "./readerExplanations";
import type { Reporter } from "./reports";
import { createResultMemory, type ActiveRules, type CheckedText } from "./resultMemory";
import { findAuthor, findDmUser } from "./selectors";

/** Our own element around each badge. selectors.ts knows it and skips it. */
export const BADGE_ATTRIBUTE = "data-warnly-badge";

/** Wait this long after the last change, so a burst of changes gives one scan. */
export const SCAN_DELAY_MS = 300;

export interface ScannerOptions {
  doc: Document;
  /** The address without the domain, like "/p/CODE/". */
  getPath: () => string;
  /** Counts a new detection. It is never called twice for the same one. */
  sendEvent: (event: EventRequest) => void;
  /** Sends the report when the user presses Report, and knows what was already reported. */
  reports: Reporter;
  /** AI mode (T22): the AI's verdict, or null when there is none. */
  analyze?: (text: string, source: PageText["source"]) => Promise<AiVerdict | null>;
  /** AI mode (T22): a severe sexual offense, with the author, for the watchlist. */
  sendIncident?: (incident: WatchlistIncidentRequest) => void;
}

/** The AI's answer for one text: waiting, none (use the rules), or a result. */
type AiAnswer = "waiting" | "none" | { verdict: AiVerdict; ai: AiResult };

interface ShownBadge {
  container: HTMLElement;
  handle: BadgeHandle;
  /** The latest of both, so Report always sends what the badge shows now. */
  item: PageText;
  checked: CheckedText;
  ai: AiResult | null;
}

export function createScanner({ doc, getPath, sendEvent, reports, analyze, sendIncident }: ScannerOptions) {
  const memory = createResultMemory();
  /** AI mode only: the AI's answers by source and text. Page memory only, like resultMemory. */
  let aiAnswers: Map<string, AiAnswer> | null = null;
  let compiledRules: ReturnType<typeof compileRules> = [];
  /** By the element of the text: when Instagram deletes it, its badge goes too. */
  const shown = new Map<Element, ShownBadge>();
  let rules: ActiveRules | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const observer = new MutationObserver((changes) => {
    if (changes.some((change) => !isOurs(change))) scheduleScan();
  });

  function scheduleScan(): void {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      scan();
    }, SCAN_DELAY_MS);
  }

  function scan(): void {
    if (!rules) return;
    const texts = readPage(doc, getPath());
    const onPage = new Set<Element>();

    for (const item of texts) {
      const answer = aiAnswers ? askAi(item) : "none";
      if (answer === "waiting") {
        // Keep what is shown until the AI answers. A new item shows nothing yet.
        if (shown.has(item.element)) onPage.add(item.element);
        continue;
      }
      const ai = answer === "none" ? null : answer.ai;
      const checked = memory.check(item, rules, ai?.result);
      if (checked.newEvent) {
        sendEvent(checked.newEvent);
        if (answer !== "none" && answer.verdict.severeSexualOffense) reportIncident(item, checked.newEvent.eventId);
      }
      if (checked.result.matched) {
        onPage.add(item.element);
        showBadge(item, checked, ai);
      }
    }
    // A text that is gone, or is fine now: remove its badge.
    for (const element of [...shown.keys()]) {
      if (!onPage.has(element)) removeBadge(element);
    }
  }

  /** The AI's answer for this text. The first time, it asks, and scans again when the answer comes. */
  function askAi(item: PageText): AiAnswer {
    const answers = aiAnswers!;
    const key = `${item.source}\u0000${item.text}`;
    const known = answers.get(key);
    if (known) return known;
    answers.set(key, "waiting");
    const done = (answer: AiAnswer) => {
      // AI mode was turned off, or the rules changed, while it waited: this answer is old.
      if (aiAnswers !== answers) return;
      answers.set(key, answer);
      scheduleScan();
    };
    const ask = analyze ?? (async () => null);
    ask(item.text, item.source).then(
      (verdict) =>
        done(verdict ? { verdict, ai: resultOfVerdict(verdict, item.text, compiledRules, item.source) } : "none"),
      () => done("none"),
    );
    return "waiting";
  }

  /** Sent once, with the eventId of the detection. Without an author there is nothing to send. */
  function reportIncident(item: PageText, eventId: string): void {
    const username = authorOf(item);
    if (!username || !sendIncident) return;
    sendIncident({
      source: item.source,
      text: item.text,
      languageHint: detectLanguage(normalize(item.text)),
      eventId,
      username,
    });
  }

  function authorOf(item: PageText): string | null {
    return item.source === "dm_incoming" ? findDmUser(doc) : findAuthor(item.element);
  }

  function showBadge(item: PageText, checked: CheckedText, ai: AiResult | null): void {
    const old = shown.get(item.element);
    if (old && old.container.isConnected) {
      if (old.checked.result !== checked.result || old.ai?.insight !== ai?.insight) {
        old.handle.update(checked.result, handlersFor(old));
      }
      old.ai = ai;
      // The chat became narrow or wide: the same badge moves, it is not built again.
      if (old.item.badgeSpot !== item.badgeSpot || old.item.badgePosition !== item.badgePosition) {
        place(old.container, item);
      }
      old.item = item;
      old.checked = checked;
      return;
    }
    // Instagram removed our container but kept the text: start again.
    if (old) removeBadge(item.element);

    const container = doc.createElement("div");
    container.setAttribute(BADGE_ATTRIBUTE, "");
    place(container, item);
    const badge: ShownBadge = { container, item, checked, ai, handle: null! };
    badge.handle = renderBadge(container, checked.result, handlersFor(badge));
    shown.set(item.element, badge);
  }

  function handlersFor(badge: ShownBadge) {
    const { checked, ai } = badge;
    return {
      // No eventId: the AI found something no rule names, so there is nothing to report with.
      onReport: checked.eventId
        ? () => reports.send(badge.item, badge.checked, badge.ai?.insight.stronglyRecommendReport ? authorOf(badge.item) : null)
        : undefined,
      // Instagram built a reported item again: its new badge starts as "already reported".
      alreadyReported: checked.eventId !== null && reports.isReported(checked.eventId),
      ai: ai?.insight,
    };
  }
  function place(container: HTMLElement, item: PageText): void {
    const space = item.badgeSpace ?? {};
    // inlineStart is the side where the text is: right of the badge in Hebrew, left of it in English.
    container.style.marginInlineStart = space.inlineStart ? `${space.inlineStart}px` : "";
    container.style.marginTop = space.top ? `${space.top}px` : "";
    container.style.marginBottom = space.bottom ? `${space.bottom}px` : "";
    item.badgeSpot.insertAdjacentElement(item.badgePosition, container);
  }

  // Remove the badge and its container from the page, and forget it.
  function removeBadge(element: Element): void {
    const badge = shown.get(element);
    if (!badge) return;
    badge.handle.unmount();
    badge.container.remove();
    shown.delete(element);
  }

  function stop(): void {
    observer.disconnect();
    doc.defaultView?.removeEventListener("resize", scheduleScan);
    if (timer !== null) clearTimeout(timer);
    timer = null;
    for (const element of [...shown.keys()]) removeBadge(element);
  }

  return {
    /**
     * Scan with these rules from now on. Null stops the scan and removes every badge.
     * What was already counted is remembered, so turning on again does not count it twice.
     */
    setRules(next: { version: number; items: Rule[]; ai?: boolean } | null): void {
      if (!next) {
        rules = null;
        aiAnswers = null;
        stop();
        return;
      }
      const changed = rules?.version !== next.version;
      if (changed) {
        compiledRules = compileRules(next.items.map(forReader));
        rules = { version: next.version, compiled: compiledRules };
      }
      // A new map makes answers that are still on their way old (see askAi).
      if (!next.ai) aiAnswers = null;
      else if (!aiAnswers || changed) aiAnswers = new Map();
      observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
      // A narrower window can make the chat narrow, with no change in the page.
      doc.defaultView?.addEventListener("resize", scheduleScan);
      scan();
    },
    /** Scans now, without waiting for a change. */
    scan,
    /** The badges on the page now, for tests. */
    badgeCount: () => shown.size,
  };
}

/** A change that only we made: our badges, or the report message in the page. */
function isOurs(change: MutationRecord): boolean {
  if (isOurElement(change.target)) return true;
  const nodes = [...change.addedNodes, ...change.removedNodes];
  return change.type === "childList" && nodes.length > 0 && nodes.every(isOurElement);
}

function isOurElement(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  return !!element?.closest(`[${BADGE_ATTRIBUTE}], warnly-ui`);
}
