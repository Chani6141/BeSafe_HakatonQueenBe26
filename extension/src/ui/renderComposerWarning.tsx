import composerCss from "./components/ComposerWarning.css?inline";
import supportCss from "./components/SelfHarmCard.css?inline";
import { ComposerWarning } from "./components/ComposerWarning";
import { toComposerViewModel } from "./contract/adapters";
import type { Language, MatchResult } from "./contract/types";
import { mountInShadow, type ShadowMount } from "./shadow/mountInShadow";

/** Handlers of the contract (docs/api-contract.md section 6). */
export interface ComposerHandlers {
  /** A rewrite was copied to the clipboard (called only when the copy really succeeded). */
  onCopy: (value: string) => void;
  /**
   * PROPOSAL, not decided: the person pressed X. The warning is already hidden when this is
   * called, and focus has already been given back to the element that had it before the person
   * moved into the card (see `restoreFocus`), so T11 does not need to do that. Optional.
   */
  onDismiss?: () => void;
}

/**
 * PROPOSAL, not a decided interface (open question: update/removal interfaces).
 * The contract's `renderComposerWarning` returns void; a handle lets the content script (T11)
 * update the warning after each typing pause and remove it, without leaking DOM or React roots.
 */
export interface ComposerWarningHandle {
  /**
   * Re-render for a new check of the draft. A result without a match removes the warning; a
   * self_harm result replaces it with the support card. Calling it also brings back a warning the
   * person dismissed: "X dismisses until the text changes", and T11 only checks after the
   * text changed.
   */
  update(result: MatchResult): void;
  /** Remove the warning and forget the element. Safe to call more than once. */
  unmount(): void;
}

/** True when `el` can still receive focus: in the page, not disabled, not hidden. */
function canFocus(el: HTMLElement | null): el is HTMLElement {
  if (!el || !el.isConnected) return false;
  if (el.matches(":disabled") || el.hidden || el.getAttribute("aria-hidden") === "true") return false;
  return typeof el.focus === "function";
}

// One warning per element: rendering twice into the same element updates instead of duplicating.
// `setHandlers` lets a repeated call hand over its own handlers (see renderComposerWarning).
const handles = new WeakMap<
  HTMLElement,
  { handle: ComposerWarningHandle; setHandlers(next: ComposerHandlers): void }
>();

/**
 * Renders the DM composer warning as the LAST child of `anchor`, inside its own Shadow DOM
 * host. `anchor` is the container just above Instagram's message box; choosing it is T11's job.
 * Exactly one `<warnly-ui>` is added; nothing of Instagram is modified, and the warning never
 * writes into the message box, sends, or blocks sending.
 *
 * Nothing is rendered for `matched: false`. A self_harm draft gets the support card instead of the
 * warning (`variant: "support"`, never any rewrites). Detecting self_harm when it is not the
 * primary category is an UNRESOLVED contract question (see adapters.ts).
 */
export function renderComposerWarning(
  anchor: HTMLElement,
  result: MatchResult,
  handlers: ComposerHandlers,
): ComposerWarningHandle {
  const existing = handles.get(anchor);
  if (existing) {
    // A repeated call may bring new closures: refresh them before updating, so onCopy /
    // onDismiss never stay bound to the first call.
    existing.setHandlers(handlers);
    existing.handle.update(result);
    return existing.handle;
  }

  let currentHandlers = handlers;

  let mount: ShadowMount | null = null;
  let mountedLanguage: Language | null = null;
  let disposed = false;
  let dismissed = false;
  // The element that had focus just before the person moved into the card (keyboard or click).
  // Remembered only; the card never takes focus by itself when it appears.
  let returnFocusTo: HTMLElement | null = null;

  const rememberFocusOrigin = (event: FocusEvent) => {
    const from = event.relatedTarget;
    // Moving between controls inside the card gives the host itself as relatedTarget: ignore it.
    if (from instanceof HTMLElement && from !== mount?.host && !mount?.host.contains(from)) {
      returnFocusTo = from;
    }
  };

  /** After dismissing, give focus back where it was, unless it already went somewhere else. */
  const restoreFocus = () => {
    const target = returnFocusTo;
    returnFocusTo = null;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    if (canFocus(target)) target.focus({ preventScroll: true });
  };

  const teardown = () => {
    mount?.unmount();
    mount = null;
    mountedLanguage = null;
  };

  const dismiss = () => {
    dismissed = true;
    teardown();
    restoreFocus();
    currentHandlers.onDismiss?.();
  };

  const apply = (next: MatchResult) => {
    if (disposed) return;
    const view = toComposerViewModel(next);
    if (!view || dismissed) {
      teardown();
      return;
    }
    // The key makes React start fresh (collapsed low, no "Copied") only when the content really
    // changed, so an identical re-check does not reset what the person is doing.
    const key = JSON.stringify([view.severity, view.reason, view.alternatives]);
    const node = (
      <ComposerWarning
        key={key}
        view={view}
        onCopy={currentHandlers.onCopy}
        onDismiss={dismiss}
      />
    );
    if (mount && mountedLanguage === view.language) {
      mount.update(node);
      return;
    }
    // lang/dir are set when a host is created, so a language change needs a fresh host.
    teardown();
    mount = mountInShadow(anchor, node, { language: view.language, extraCss: [composerCss, supportCss] });
    mount.host.style.display = "block"; // the card fills the width of its container
    mount.host.addEventListener("focusin", rememberFocusOrigin);
    mountedLanguage = view.language;
  };

  const handle: ComposerWarningHandle = {
    update(next) {
      dismissed = false; // the text changed: a dismissed warning may come back
      apply(next);
    },
    unmount() {
      if (disposed) return;
      teardown();
      disposed = true;
      handles.delete(anchor);
    },
  };

  handles.set(anchor, {
    handle,
    setHandlers(next) {
      currentHandlers = next;
    },
  });
  apply(result);
  return handle;
}
