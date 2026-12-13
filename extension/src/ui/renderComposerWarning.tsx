import composerCss from "./components/ComposerWarning.css?inline";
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
   * called. Warnly never moves focus into Instagram's message box by itself; if the content
   * script wants focus back in the box after dismissing, it does it here. Open question for
   * Stage 9 / T11.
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
   * Re-render for a new check of the draft. A result without a match, or a self_harm result
   * (no warning, see below), removes the warning. Calling it also brings back a warning the
   * person dismissed: "X dismisses until the text changes", and T11 only checks after the
   * text changed.
   */
  update(result: MatchResult): void;
  /** Remove the warning and forget the element. Safe to call more than once. */
  unmount(): void;
}

// One warning per element: rendering twice into the same element updates instead of duplicating.
const handles = new WeakMap<HTMLElement, ComposerWarningHandle>();

/**
 * Renders the DM composer warning as the LAST child of `anchor`, inside its own Shadow DOM
 * host. `anchor` is the container just above Instagram's message box; choosing it is T11's job.
 * Exactly one `<warnly-ui>` is added; nothing of Instagram is modified, and the warning never
 * writes into the message box, sends, or blocks sending.
 *
 * Nothing is rendered for `matched: false`, and none for a self_harm draft: that case gets the
 * support card in Stage 8 (`variant: "support"`, never any rewrites).
 */
export function renderComposerWarning(
  anchor: HTMLElement,
  result: MatchResult,
  handlers: ComposerHandlers,
): ComposerWarningHandle {
  const existing = handles.get(anchor);
  if (existing) {
    existing.update(result);
    return existing;
  }

  let mount: ShadowMount | null = null;
  let mountedLanguage: Language | null = null;
  let disposed = false;
  let dismissed = false;

  const teardown = () => {
    mount?.unmount();
    mount = null;
    mountedLanguage = null;
  };

  const dismiss = () => {
    dismissed = true;
    teardown();
    handlers.onDismiss?.();
  };

  const apply = (next: MatchResult) => {
    if (disposed) return;
    const view = toComposerViewModel(next);
    // TODO(Stage 8): render the self_harm support card for variant "support".
    if (!view || view.variant === "support" || dismissed) {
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
        onCopy={handlers.onCopy}
        onDismiss={dismiss}
      />
    );
    if (mount && mountedLanguage === view.language) {
      mount.update(node);
      return;
    }
    // lang/dir are set when a host is created, so a language change needs a fresh host.
    teardown();
    mount = mountInShadow(anchor, node, { language: view.language, extraCss: [composerCss] });
    mount.host.style.display = "block"; // the card fills the width of its container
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

  handles.set(anchor, handle);
  apply(result);
  return handle;
}
