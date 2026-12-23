/**
 * Reads the Instagram page and returns every text the scanner has to check right now (T11).
 *
 * It only reads: it does not check, change the page or send anything.
 * All the HTML details are in selectors.ts. This file decides what to take and how to name it.
 */
import type { Source } from "@besafe/shared";
import {
  findCaption,
  findCaptionBadgeSpot,
  findCommentBadgeSpot,
  findComments,
  findDmBadgeSpot,
  findDmMessages,
  findDmUser,
  isNarrowChat,
  findFeedCaptions,
  findPostRoot,
  SELECTORS,
} from "./selectors.ts";

export interface PageText {
  /** The element that holds the text. */
  element: Element;
  text: string;
  source: Exclude<Source, "dm_draft">;
  /** A name that stays the same when Instagram builds the element again. Null when there is none. */
  key: string | null;
  /** The badge goes next to this element, at `badgePosition` ("beforeend": inside it, at the end). */
  badgeSpot: Element;
  badgePosition: "beforebegin" | "afterend" | "beforeend";
  /** Space around the badge, in px. */
  badgeSpace?: BadgeSpace;
}

export interface BadgeSpace {
  inlineStart?: number;
  top?: number;
  bottom?: number;
}

/** A DM badge next to the bubble (Eden, 21 December 2026: the badge touched the bubble). */
export const DM_BADGE_BESIDE: BadgeSpace = { inlineStart: 8 };
/** A DM badge under the bubble, in a narrow chat (Eden asked for room from the messages around it). */
export const DM_BADGE_BELOW: BadgeSpace = { top: 6, bottom: 10 };

/**
 * All the texts to check on the page now. `path` is the address without the domain, like "/p/CODE/".
 * The DM draft is not here: it is checked after typing stops, not when the page changes.
 */
export function readPage(doc: Document, path: string): PageText[] {
  // The Reels tab is not part of this version.
  if (path.startsWith("/reels/")) return [];

  const texts: PageText[] = [];
  const before = (element: Element, badgeSpot: Element) => ({
    element,
    badgeSpot,
    badgePosition: "beforebegin" as const,
  });

  // A post that is open, in a popup or in a full page. Before the feed: a popup opened from the
  // feed has the same key as its caption in the feed behind it, and only the first one is kept.
  // The visible caption must win (Amit's review).
  const root = findPostRoot(doc);
  const isOpenPost = root.matches(SELECTORS.popupPost) || readPostCode(path) !== null;
  const caption = isOpenPost ? findCaption(root) : null;
  if (caption) {
    texts.push({
      ...before(caption.element, findCaptionBadgeSpot(caption.element)),
      text: withoutMentions(caption.text),
      source: "post",
      key: captionKey(readPostCode(path), caption.text),
    });
  }

  for (const caption of findFeedCaptions(doc)) {
    texts.push({
      ...before(caption.element, findCaptionBadgeSpot(caption.element)),
      text: withoutMentions(caption.text),
      source: "post",
      key: captionKey(caption.postCode, caption.text),
    });
  }

  for (const comment of findComments(root)) {
    texts.push({
      ...before(comment.element, findCommentBadgeSpot(comment.element)),
      text: withoutMentions(comment.text),
      source: "comment",
      key: `comment:${comment.id}`,
    });
  }

  // Messages can be in the small chat window too, on any page.
  const chatUser = findDmUser(doc);
  // In a narrow chat the badge goes under the message, so the bubble keeps its width.
  const narrow = isNarrowChat(doc);
  for (const message of findDmMessages(doc)) {
    // Only received messages. A sent one is not checked, and when we cannot tell, we do nothing.
    if (message.incoming !== true) continue;
    texts.push({
      element: message.element,
      text: withoutMentions(message.text),
      source: "dm_incoming",
      // In a group there is no username, so there is no key.
      key: chatUser ? `dm:${chatUser}:${message.text}` : null,
      badgeSpot: findDmBadgeSpot(message.element),
      badgePosition: narrow ? "beforeend" : "afterend",
      badgeSpace: narrow ? DM_BADGE_BELOW : DM_BADGE_BESIDE,
    });
  }

  return withoutRepeats(texts);
}

/** "/p/CODE/", "/reel/CODE/" and "/user/p/CODE/" give "CODE". Other pages give null. */
export function readPostCode(path: string): string | null {
  return /\/(?:p|reel)\/([\w-]+)/.exec(path)?.[1] ?? null;
}

/** A post has the same key in the feed, in a popup and in a full page. An ad has no code. */
/**
 * The text without @usernames. Instagram puts one at the start of every reply, and it is not
 * part of what was said: with it, a Hebrew reply was taken as English (more Latin letters), and
 * mentions could be mistaken for the author. Reports read the author from a separate profile link.
 * Only a word that starts with @: an email address stays. Line breaks stay too.
 */
export function withoutMentions(text: string): string {
  return text.replace(/(^|\s)@[\w.]+/gu, "$1").replace(/[ \t]{2,}/g, " ").trim();
}

function captionKey(postCode: string | null, text: string): string {
  return postCode ? `caption:${postCode}` : `caption-text:${text}`;
}

/** The same key twice, for example the same comment found in two places: keep the first. */
function withoutRepeats(texts: PageText[]): PageText[] {
  const seen = new Set<string>();
  return texts.filter(({ key }) => {
    if (key === null) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
