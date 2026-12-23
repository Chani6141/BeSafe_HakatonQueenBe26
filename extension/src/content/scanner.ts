/**
 * The scan loop (T11): after every change in the Instagram page, check the texts, show or remove
 * badges, and count each new detection once.
 *
 *   page changed -> readPage -> resultMemory -> badge on the page -> MATCH_EVENT (only new ones)
 *
 * Privacy: the texts stay in the page. Only the event (ids, source and language) leaves it.
 */
import type { EventRequest, Rule } from "@besafe/shared";
import { compileRules } from "../../../packages/rule-engine/src/rule-engine";
import { renderBadge, type BadgeHandle, type BadgeHandlers } from "../ui/renderBadge";
import { readPage, type PageText } from "./pageTexts";
import type { createAnalyzer } from "./analysis";
import { forReader } from "./readerExplanations";
import type { Reporter } from "./reports";
import { createResultMemory, type ActiveRules, type CheckedText } from "./resultMemory";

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
  /** Asks Warnly AI about one item, only when the user opens it in the badge. */
  analyzer?: ReturnType<typeof createAnalyzer>;
}

interface ShownBadge {
  container: HTMLElement;
  handle: BadgeHandle;
  /** The latest of both, so Report always sends what the badge shows now. */
  item: PageText;
  checked: CheckedText;
  handlers: BadgeHandlers;
}

export function createScanner({ doc, getPath, sendEvent, reports, analyzer }: ScannerOptions) {
  const memory = createResultMemory();
  /** By the element of the text: when Instagram deletes it, its badge goes too. */
  const shown = new Map<Element, ShownBadge>();
  let rules: ActiveRules | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  /** The page address of the last scan. A new address is a new page: old AI answers are dropped. */
  let lastPath: string | null = null;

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
    const path = getPath();
    if (lastPath !== null && lastPath !== path) analyzer?.reset();
    lastPath = path;
    const texts = readPage(doc, path);
    const onPage = new Set<Element>();

    for (const item of texts) {
      const checked = memory.check(item, rules);
      if (checked.newEvent) sendEvent(checked.newEvent);
      if (checked.result.matched) {
        onPage.add(item.element);
        showBadge(item, checked);
      }
    }
    // A text that is gone, or is fine now: remove its badge.
    for (const element of [...shown.keys()]) {
      if (!onPage.has(element)) removeBadge(element);
    }
  }

  function showBadge(item: PageText, checked: CheckedText): void {
    const old = shown.get(item.element);
    if (old && old.container.isConnected) {
      const changed = old.checked.result !== checked.result || old.item.text !== item.text;
      if (changed) {
        // The text or its result changed in the same element: the AI answer of the old text must not
        // stay. A NEW onAnalyze (bound to this text) is the identity the UI uses to drop its AI state.
        old.handlers = {
          ...old.handlers,
          ...analyzeFor(old, item, checked),
          alreadyReported: checked.eventId !== null && reports.isReported(checked.eventId),
        };
        old.handle = renderBadge(old.container, checked.result, old.handlers);
      }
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
    const badge: ShownBadge = { container, item, checked, handle: null!, handlers: null! };
    badge.handlers = {
      onReport: () => reports.send(badge.item, badge.checked),
      ...analyzeFor(badge, item, checked),
      // Instagram built a reported item again: its new badge starts as "already reported".
      alreadyReported: checked.eventId !== null && reports.isReported(checked.eventId),
    };
    badge.handle = renderBadge(container, checked.result, badge.handlers);
    shown.set(item.element, badge);
  }
  /** A new function for every distinct text; it asks about exactly this text and result. */
  function analyzeFor(_badge: ShownBadge, item: PageText, checked: CheckedText): Pick<BadgeHandlers, "onAnalyze"> {
    return analyzer ? { onAnalyze: () => analyzer.analyze(item, checked) } : {};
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
    setRules(next: { version: number; items: Rule[] } | null): void {
      if (!next) {
        rules = null;
        stop();
        return;
      }
      if (rules?.version !== next.version) {
        rules = { version: next.version, compiled: compileRules(next.items.map(forReader)) };
      }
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
