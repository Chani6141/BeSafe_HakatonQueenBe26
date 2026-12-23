/**
 * The draft (T11): checks what the user is writing, about half a second after typing stops, and
 * shows the warning as a bubble that rises out of the typing row (see draftBubble.ts).
 * It checks three boxes: a DM, a comment on a post, and the caption when she edits her own post.
 *
 * - It only reads the box. It never writes in it, sends, or blocks sending.
 * - Copying a safer text is the only help it gives, through the warning (T13).
 * - Counted like everything else: metadata only, once per draft and group of rules.
 * - Both boxes are counted as "dm_draft", which means "written by the user": text she wrote and
 *   did not send yet. So a comment draft gets the same privacy as a DM draft (it can never be
 *   reported, so its text never reaches the server) and the same safer texts (Eden, 22
 *   December 2026). The dashboard keeps the label "DM draft" (טיוטת הודעה) and explains next to
 *   the "Source" column that it is text she wrote in a DM or a comment.
 */
import type { EventRequest, MatchResult, Rule } from "@besafe/shared";
import { compileRules, matchText } from "../../../packages/rule-engine/src/rule-engine";
import type { AnalyzeResponse as AiVerdict } from "@besafe/shared";
import { resultOfVerdict } from "./aiResult";
import { renderComposerWarning, type ComposerWarningHandle } from "../ui/renderComposerWarning";
import { createDraftBubble, type DraftBubble } from "./draftBubble";
import { withoutMentions } from "./pageTexts";
import { findCommentRow, findDmUser, findEmojiButton, findDraftWarningSpot, isDraftBox, readDraftText, SELECTORS } from "./selectors";

/**
 * How long typing has to stop before we check. It was 1 second (the plan in
 * instagram-findings.md); on real Instagram the warning felt too slow, because every key starts
 * the wait again (Eden, 22 December 2026). Checking is fast, and half a second is still longer
 * than the gap between keys, so the warning does not flash while typing.
 */
export const TYPING_PAUSE_MS = 500;

/** Any box where the user writes: a DM or a comment. */
const DRAFT_BOXES = `${SELECTORS.dmComposer}, ${SELECTORS.commentComposer}`;

export interface DraftCheckerOptions {
  doc: Document;
  sendEvent: (event: EventRequest) => void;
  /**
   * AI mode (T22): the AI's verdict on a draft, or null when there is none (then the rules
   * decide). Its safer reply comes first among the texts to copy.
   */
  analyze?: (text: string) => Promise<AiVerdict | null>;
}

interface FoundDraft {
  element: Element;
  text: string;
  /**
   * Not a DM: a comment, or the caption editor of a post. The caption editor is built like the DM
   * box (a contenteditable textbox), but it is inside a dialog ("Edit info"), and the DM box never
   * is, also not in the small chat window (seen on real Instagram, 22 December 2026).
   */
  isComment: boolean;
  /** The caption editor of a post (a comment-like box that is not a textarea). */
  isCaption: boolean;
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
  /**
   * The caption editor only: the caption that is already published, as it opened. Its words are
   * not checked, only what she adds (Eden, 22 December 2026).
   */
  published: string | null;
}

/**
 * The words of `text` that are not in `published`. A word that appears there twice is skipped
 * twice, so writing the same bad word again is still new.
 */
export function newWords(text: string, published: string): string {
  const left = new Map<string, number>();
  for (const word of published.split(/\s+/)) if (word) left.set(word, (left.get(word) ?? 0) + 1);
  const added: string[] = [];
  for (const word of text.split(/\s+/)) {
    if (!word) continue;
    const count = left.get(word) ?? 0;
    if (count > 0) left.set(word, count - 1);
    else added.push(word);
  }
  return added.join(" ");
}

export function createDraftChecker({ doc, sendEvent, analyze }: DraftCheckerOptions) {
  let compiled: ReturnType<typeof compileRules> | null = null;
  let aiMode = false;
  /** Grows with every check, so an AI answer for an older text is thrown away. */
  let checks = 0;
  let draft: Draft | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const observer = new MutationObserver((changes) => {
    if (changes.some(touchesComposer)) waitForPause();
  });

  /**
   * Typing in a comment box changes its value and not the page, so the observer does not see it.
   * The input event does. A DM box changes the page, so the observer sees it as before.
   */
  const onInput = (event: Event) => {
    if (event.target instanceof Element && event.target.matches(SELECTORS.commentComposer)) waitForPause();
  };

  function waitForPause(): void {
    // AI mode: the text changed, so an answer still on its way is for an old text.
    // Forget the checked text too: typing back to it must ask again, not wait for the dropped answer.
    if (aiMode && draft && findDraft()?.text !== draft.checkedText) {
      checks += 1;
      draft.checkedText = null;
    }
    removeWarningIfFixed();
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      check();
    }, TYPING_PAUSE_MS);
  }

  /**
   * The box the user writes in. There can be many: a comment box under every post in the feed,
   * and a DM box in the small chat window on the same page. The box she is in comes first, then
   * the box of the draft we follow (she may have clicked elsewhere for a moment), then the DM box.
   */
  function findDraft(): FoundDraft | null {
    const active = doc.activeElement;
    const element =
      (active && isDraftBox(active) ? active : null) ??
      (draft?.composer.isConnected && isDraftBox(draft.composer) ? draft.composer : null) ??
      doc.querySelector(SELECTORS.dmComposer);
    if (!element) return null;
    const isCaption = element.matches(SELECTORS.dmComposer) && !!element.closest(SELECTORS.dialog);
    const isComment = isCaption || element.matches(SELECTORS.commentComposer);
    const text = readDraftText(element);
    // A reply starts with @username, which Instagram writes in the box. It is not part of what
    // she wrote, and it would make a Hebrew reply look English (see withoutMentions).
    return { element, text: isComment ? withoutMentions(text) : text, isComment, isCaption };
  }

  function check(): void {
    if (!compiled) return;
    const found = findDraft();
    const chatUser = found && !found.isComment ? findDmUser(doc) : null;
    // Another box or chat, or no box: what we knew about the last draft does not count anymore.
    if (draft && (found?.element !== draft.composer || chatUser !== draft.chatUser)) forget();
    if (!found) return;

    if (!draft) {
      draft = { composer: found.element, chatUser, checkedText: null, eventIds: new Map(), warning: null, published: null };
      // The caption editor opens with the caption that is already published. It is not something
      // she is about to send, and it was counted as a post when she saw it: only the words she
      // adds are checked. Deleting a bad word she added removes the warning, even if the old
      // caption has one too (Eden, 22 December 2026). A DM box is checked at once: its text is a
      // draft she did not send, which Instagram keeps.
      if (found.isCaption) {
        draft.published = found.text;
        draft.checkedText = found.text;
        return;
      }
    }
    if (found.text === draft.checkedText) return;
    draft.checkedText = found.text;

    // An empty box: the message was sent or deleted. The next one is a new draft.
    if (!found.text) {
      removeWarning();
      draft.eventIds.clear();
      return;
    }

    const text = textToCheck(found.text);
    const check = (checks += 1);
    if (!aiMode) {
      show(found, matchText(text, compiled, "dm_draft"));
      return;
    }
    // The warning waits for the AI. A newer check, or the end of AI mode, makes this answer old.
    const rules = compiled;
    const ask = analyze ?? (async () => null);
    ask(text).then(
      (verdict) => {
        if (check !== checks || !aiMode || compiled !== rules || !draft) return;
        show(found, verdict ? resultOfVerdict(verdict, text, rules, "dm_draft").result : matchText(text, rules, "dm_draft"));
      },
      () => {
        if (check === checks && aiMode && compiled === rules && draft) show(found, matchText(text, rules, "dm_draft"));
      },
    );
  }

  function show(found: FoundDraft, result: MatchResult): void {
    if (!draft) return;
    if (result.matched && result.matchedRuleIds.length > 0) {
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
      // A comment bubble rises out of the profile picture. A comment row is never a small chat
      // window, even when it is narrow.
      const bubble = found.isComment ? createCommentBubble(found.element) : createDraftBubble(doc, findDraftWarningSpot(found.element));
      // X removes the whole bubble, tail and listeners too, not only the card inside it (Amit's
      // review). It stays closed until the text changes, because checkedText still matches.
      draft.warning = {
        bubble,
        handle: renderComposerWarning(bubble.card, result, { onCopy: () => {}, onDismiss: removeWarning }),
      };
    }
  }

  /** What is checked: the whole text, or in the caption editor only the words she added. */
  function textToCheck(text: string): string {
    return draft?.published != null ? newWords(text, draft.published) : text;
  }

  function createCommentBubble(box: Element): DraftBubble {
    // The caption editor: the bubble opens downward out of the emoji button under the caption
    // (Eden, 22 December 2026).
    if (!box.matches(SELECTORS.commentComposer)) {
      const row = findDraftWarningSpot(box);
      return createDraftBubble(doc, row, { comment: { picture: findEmojiButton(row, box), caption: true } });
    }
    const { row, picture } = findCommentRow(box);
    return createDraftBubble(doc, row, { comment: { picture } });
  }

  /**
   * A warning goes away at once when the text no longer matches, while the person still types:
   * waiting for a pause left it on screen after she had already fixed her message (Eden, 21
   * December 2026). A new warning still waits for a pause, so it never flashes while typing.
   */
  function removeWarningIfFixed(): void {
    if (!draft?.warning || !compiled) return;
    const found = findDraft();
    if (aiMode) {
      // AI mode: a changed text is a new text for the AI, so the old warning goes, and the
      // pause brings the AI's answer for the new one.
      if (found?.text === draft.checkedText) return;
    } else if (found?.text && matchText(textToCheck(found.text), compiled, "dm_draft").matched) return;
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
    setRules(next: { items: Rule[]; ai?: boolean } | null): void {
      if (!next) {
        compiled = null;
        aiMode = false;
        observer.disconnect();
        doc.removeEventListener("input", onInput, true);
        if (timer !== null) clearTimeout(timer);
        timer = null;
        forget();
        return;
      }
      compiled = compileRules(next.items);
      aiMode = next.ai === true;
      observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
      doc.addEventListener("input", onInput, true);
      // New rules: check the text that is in the box now again.
      if (draft) draft.checkedText = null;
      check();
    },
    /** Checks now, without waiting for a pause. */
    check,
  };
}

/** Typing in the DM box, or a box that appeared or went away (another chat or post). */
function touchesComposer(change: MutationRecord): boolean {
  const target = change.target instanceof Element ? change.target : change.target.parentElement;
  if (target?.closest(SELECTORS.dmComposer)) return true;
  return [...change.addedNodes, ...change.removedNodes].some(
    (node) => node instanceof Element && (node.matches(DRAFT_BOXES) || !!node.querySelector(DRAFT_BOXES)),
  );
}
