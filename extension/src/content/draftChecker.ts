/**
 * The DM draft (T11): checks what the user is typing, about half a second after typing stops, and
 * shows the warning as a bubble that rises out of the typing row (see draftBubble.ts).
 *
 * - It only reads the box. It never writes in it, sends, or blocks sending.
 * - Copying a safer text is the only help it gives, through the warning (T13).
 * - Counted like everything else: metadata only, once per draft and group of rules.
 */
import type { EventRequest, Rule } from "@besafe/shared";
import { compileRules, matchText } from "../../../packages/rule-engine/src/rule-engine";
import { renderComposerWarning, type ComposerWarningHandle } from "../ui/renderComposerWarning";
import { createDraftBubble, type DraftBubble } from "./draftBubble";
import { findDmDraft, findDmUser, findDraftWarningSpot, SELECTORS } from "./selectors";

/**
 * How long typing has to stop before we check. It was 1 second (the plan in
 * instagram-findings.md); on real Instagram the warning felt too slow, because every key starts
 * the wait again (Eden, 22 December 2026). Checking is fast, and half a second is still longer
 * than the gap between keys, so the warning does not flash while typing.
 */
export const TYPING_PAUSE_MS = 500;

export interface DraftCheckerOptions {
  doc: Document;
  sendEvent: (event: EventRequest) => void;
}

interface Draft {
  composer: Element;
  chatUser: string | null;
  /**
   * The text we checked last, so the same text is not checked twice. Null: check the next text in
   * any case, even an empty box. "" would not do: an empty box is a text too, and check() must
   * see it to start a new draft after a message was sent.
   */
  checkedText: string | null;
  /** The eventId of each group of rules that matched in this draft. */
  eventIds: Map<string, string>;
  warning: { bubble: DraftBubble; handle: ComposerWarningHandle } | null;
}

export function createDraftChecker({ doc, sendEvent }: DraftCheckerOptions) {
  let compiled: ReturnType<typeof compileRules> | null = null;
  let draft: Draft | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const observer = new MutationObserver((changes) => {
    if (changes.some(touchesComposer)) waitForPause();
  });

  function waitForPause(): void {
    removeWarningIfFixed();
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      check();
    }, TYPING_PAUSE_MS);
  }

  function check(): void {
    if (!compiled) return;
    const found = findDmDraft(doc);
    const chatUser = findDmUser(doc);
    // Another chat, or no chat: what we knew about the last draft does not count anymore.
    if (draft && (found?.element !== draft.composer || chatUser !== draft.chatUser)) forget();
    if (!found) return;

    draft ??= { composer: found.element, chatUser, checkedText: null, eventIds: new Map(), warning: null };
    if (found.text === draft.checkedText) return;
    draft.checkedText = found.text;

    // An empty box: the message was sent or deleted. The next one is a new draft.
    if (!found.text) {
      removeWarning();
      draft.eventIds.clear();
      return;
    }

    const result = matchText(found.text, compiled, "dm_draft");
    if (result.matched) {
      const ruleGroup = result.matchedRuleIds.join(" ");
      if (!draft.eventIds.has(ruleGroup)) {
        const eventId = crypto.randomUUID();
        draft.eventIds.set(ruleGroup, eventId);
        sendEvent({ eventId, source: "dm_draft", language: result.language, matchedRuleIds: result.matchedRuleIds });
      }
    }

    if (draft.warning?.bubble.element.isConnected) {
      // A result without a match removes the warning.
      draft.warning.handle.update(result);
      if (!result.matched) removeWarning();
      else draft.warning.bubble.place();
    } else if (result.matched) {
      removeWarning();
      const bubble = createDraftBubble(doc, findDraftWarningSpot(found.element));
      // X removes the whole bubble, tail and listeners too, not only the card inside it (Amit's
      // review). It stays closed until the text changes, because checkedText still matches.
      draft.warning = {
        bubble,
        handle: renderComposerWarning(bubble.card, result, { onCopy: () => {}, onDismiss: removeWarning }),
      };
    }
  }

  /**
   * A warning goes away at once when the text no longer matches, while the person still types:
   * waiting for a pause left it on screen after she had already fixed her message (Eden, 21
   * December 2026). A new warning still waits for a pause, so it never flashes while typing.
   */
  function removeWarningIfFixed(): void {
    if (!draft?.warning || !compiled) return;
    const found = findDmDraft(doc);
    if (found?.text && matchText(found.text, compiled, "dm_draft").matched) return;
    removeWarning();
    // Check the next text again, even if it is the one checked before: an undo within the pause
    // brings the bad word back, and the warning must come back too (Amit's review).
    // eventIds stays, so the same draft is not counted twice. Only check() forgets it, when the
    // box stayed empty for a whole pause: then the message was really sent or deleted.
    draft.checkedText = null;
  }

  function removeWarning(): void {
    if (!draft?.warning) return;
    draft.warning.handle.unmount();
    draft.warning.bubble.remove();
    draft.warning = null;
  }

  function forget(): void {
    removeWarning();
    draft = null;
  }

  return {
    /** Check drafts with these rules from now on. Null stops and removes the warning. */
    setRules(next: { items: Rule[] } | null): void {
      if (!next) {
        compiled = null;
        observer.disconnect();
        if (timer !== null) clearTimeout(timer);
        timer = null;
        forget();
        return;
      }
      compiled = compileRules(next.items);
      observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
      // New rules: check the text that is in the box now again.
      if (draft) draft.checkedText = null;
      check();
    },
    /** Checks now, without waiting for a pause. */
    check,
  };
}

/** Typing in the box, or a box that appeared or went away (another chat). */
function touchesComposer(change: MutationRecord): boolean {
  const target = change.target instanceof Element ? change.target : change.target.parentElement;
  if (target?.closest(SELECTORS.dmComposer)) return true;
  return [...change.addedNodes, ...change.removedNodes].some(
    (node) => node instanceof Element && (node.matches(SELECTORS.dmComposer) || !!node.querySelector(SELECTORS.dmComposer)),
  );
}
