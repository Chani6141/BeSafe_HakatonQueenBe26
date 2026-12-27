import type { AiOutcome } from "../messages";
import aiCss from "./components/AiInsight.css?inline";
import popoverCss from "./components/ExplanationPopover.css?inline";
import reportCss from "./components/ReportButton.css?inline";
import supportCss from "./components/SelfHarmCard.css?inline";
import badgeCss from "./components/SeverityBadge.css?inline";
import { WarnlyBadge } from "./components/WarnlyBadge";
import { toBadgeViewModel } from "./contract/adapters";
import type { Language, MatchResult } from "./contract/types";
import { mountInShadow, type ShadowMount } from "./shadow/mountInShadow";

/**
 * Handlers of the contract (docs/api-contract.md section 6).
 * `onReport` drives the Report button: resolving means "sent" (success snackbar, button becomes
 * "You already reported this"), rejecting means "failed" (error snackbar with "Try again").
 */
export interface BadgeHandlers {
  /** Omitted: no Report button (T22: an AI finding that names no known rule has nothing to report with). */
  onReport?: () => Promise<void>;
  /**
   * PROPOSAL, not decided (open question with Noa: "already reported" and who holds it): the
   * item was reported before, so the button starts as "You already reported this".
   */
  alreadyReported?: boolean;
  /**
   * Warnly AI: called once each time the (regular, non-support) popover opens, and again on
   * "Try again". Resolves with the outcome and never rejects in practice; a rejection is treated
   * as unavailable. Omitted = no AI block and no request.
   */
  onAnalyze?: () => Promise<AiOutcome>;
  /**
   * T22: the AI found grooming signals or unwanted sexual content. The popover strongly recommends reporting, and the
   * privacy note says the report carries the sender's username (Eden, 23 Dec 2026).
   */
  stronglyRecommendReport?: boolean;
  /** T22: the report will carry the sender's username, so the privacy note says so. */
  reportWithUsername?: boolean;
}

/**
 * PROPOSAL, not a decided interface (open question: update/removal interfaces).
 * The contract's `renderBadge` returns void; a handle lets the content script (T11)
 * update a badge when the text changes, and remove it, without leaking DOM or React roots.
 */
export interface BadgeHandle {
  /** Re-render for a new result. A result without a match removes the badge. */
  update(result: MatchResult): void;
  /** Remove the badge and forget the element. Safe to call more than once. */
  unmount(): void;
}

// One badge per element: rendering twice into the same element updates instead of duplicating.
// `setHandlers` lets a repeated call hand over its own handlers (see renderBadge).
const handles = new WeakMap<HTMLElement, { handle: BadgeHandle; setHandlers(next: BadgeHandlers): void }>();

/**
 * Renders the severity badge (with its explanation popover) as the LAST child of `el`, inside its own Shadow DOM host.
 * `el` is the row the badge joins (for example a comment's meta row); choosing it is T11's
 * job. Nothing of Instagram is modified: exactly one `<warnly-ui>` child is added to `el`.
 * The only other thing Warnly ever adds is the window-level report snackbar (one zero-size
 * `<warnly-ui>` in `document.body`, present only while a message is shown; see snackbarHost).
 * With no match (`matched: false`) nothing is rendered, and any stale badge is removed.
 */
export function renderBadge(
  el: HTMLElement,
  result: MatchResult,
  handlers: BadgeHandlers,
): BadgeHandle {
  const existing = handles.get(el);
  if (existing) {
    // A repeated call may bring new closures (a reused row, an updated comment): refresh them
    // before updating, so onReport / alreadyReported never stay bound to the first call.
    existing.setHandlers(handlers);
    existing.handle.update(result);
    return existing.handle;
  }

  let currentHandlers = handlers;

  let mount: ShadowMount | null = null;
  let mountedLanguage: Language | null = null;
  let disposed = false;

  const teardown = () => {
    mount?.unmount();
    mount = null;
    mountedLanguage = null;
  };

  const apply = (next: MatchResult) => {
    if (disposed) return;
    const baseView = toBadgeViewModel(next);
    if (!baseView) {
      teardown();
      return;
    }
    const view = { ...baseView, alreadyReported: currentHandlers.alreadyReported ?? baseView.alreadyReported };
    const node = <WarnlyBadge view={view} onReport={currentHandlers.onReport} onAnalyze={currentHandlers.onAnalyze} stronglyRecommendReport={currentHandlers.stronglyRecommendReport} reportWithUsername={currentHandlers.reportWithUsername} />;
    if (mount && mountedLanguage === view.language) {
      mount.update(node);
      return;
    }
    // lang/dir are set when a host is created, so a language change needs a fresh host.
    teardown();
    mount = mountInShadow(el, node, { language: view.language, extraCss: [badgeCss, popoverCss, aiCss, reportCss, supportCss] });
    mountedLanguage = view.language;
  };

  const handle: BadgeHandle = {
    update: apply,
    unmount() {
      if (disposed) return;
      teardown();
      disposed = true;
      handles.delete(el);
    },
  };

  handles.set(el, {
    handle,
    setHandlers(next) {
      currentHandlers = next;
    },
  });
  apply(result);
  return handle;
}
