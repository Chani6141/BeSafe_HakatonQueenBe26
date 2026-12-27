/**
 * Finds the texts on the Instagram page that BeSafe needs to check (T10).
 *
 * Purpose: keep everything that depends on Instagram's HTML in one file.
 * If Instagram changes its layout, this is the only file to fix.
 *
 * What is in this file:
 * 1. SELECTORS: the patterns that find each part of the page.
 * 2. Find functions: return the captions, comments, DM messages and DM draft
 *    that are on the page right now, with the text and its element.
 *    Comments also have their id, and feed captions have their post code.
 *    DM messages also say if the user received or sent them.
 * 3. Badge functions: return the place for the warning badge of a caption or a comment.
 *
 * What this file does not do: it does not check if a text is harmful, change the page,
 * save anything or send anything. The scanner (T11) uses these functions for that.
 *
 * Rules we follow:
 * - No CSS class names. Instagram generates them and they change often.
 * - No words from button labels. The same button can have different labels.
 *   From the labels next to a DM message we read only the username.
 *
 * How each selector was found: docs/instagram/instagram-findings.md
 */

export const SELECTORS = {
  /** A post opened as a popup on top of a profile or feed. */
  popupPost: '[role="dialog"] article',

  /** Popup only: the caption is the only h1 in the post. */
  popupCaption: 'h1[dir="auto"]',

  /** Main feed: one post. */
  feedPost: 'main article',

  /** Main feed: the visible part of the caption. */
  feedCaption: 'span[dir="auto"] > div > span[dir="auto"]',

  /** Reels tab: the caption on top of the video. */
  reelCaption: '[role="presentation"] > [role="button"] div[dir="auto"]',

  /** The date link of a comment. It works in both layouts and holds the comment id. */
  commentLink: 'a[href*="/c/"]',

  /** The text of a comment sits in a span like this (so does the username, see findCommentText). */
  textSpan: 'span[dir="auto"]',

  /** One DM message. Posts use the <article> tag, not this role. */
  dmMessage: '[role="article"]',

  /** The text inside a DM message. */
  dmText: 'span[dir="auto"] div[dir="auto"]',

  /** One DM message together with the buttons next to it. */
  dmMessageGroup: '[role="group"]',

  /** An icon with a label. The label of a DM button has the sender's username. */
  labeledIcon: 'svg[aria-label]',

  /** A link in Instagram's side menu that is always there. The user's own profile link is next to it. */
  menuLink: 'a[href="/explore/"]',

  /** The element that holds one of our own badges. The scanner adds it, so it is not Instagram's. */
  ownBadge: '[data-warnly-badge]',

  /** A button. Used to find the row of the DM box, which also holds the emoji and send buttons. */
  button: 'button, [role="button"]',

  /** The box where the user types a DM. */
  dmComposer: '[role="textbox"][contenteditable="true"]',

  /**
   * The box where the user types a comment on a post: a textarea in a form, under every post in
   * the feed, in a popup and in a full post page (post-popup.html, post-full-page.html).
   */
  commentComposer: 'form textarea',

  /**
   * A window over the page. The caption editor of a post ("Edit info") is in one, and is built like
   * the DM box; the DM box is never in one, also not in the small chat window.
   */
  dialog: '[role="dialog"]',
} as const;

export interface FoundText {
  /** The element that holds the text. */
  element: Element;
  text: string;
}

export interface FoundComment extends FoundText {
  /** Instagram's permanent comment id. It survives when the element is rebuilt. */
  id: string;
}

export interface FoundDmMessage extends FoundText {
  /** True: the user received it. False: the user sent it. Null: we could not tell. */
  incoming: boolean | null;
}

export interface FoundFeedCaption extends FoundText {
  /** The post code from the post's link. Ads have no link, so it is null for them. */
  postCode: string | null;
}

/**
 * Reads text the way a person sees it.
 * textContent is not enough: it drops line breaks (<br>) and emoji that are images.
 */
export function readText(element: Element): string {
  let out = '';
  const visit = (node: Node): void => {
    if (node.nodeType === 3) {
      out += node.nodeValue ?? '';
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (tag === 'br') {
      out += '\n';
      return;
    }
    if (tag === 'img') {
      out += el.getAttribute('alt') ?? '';
      return;
    }
    // The composer may hold more than one paragraph.
    if (tag === 'p' && el.previousElementSibling) out += '\n';
    el.childNodes.forEach(visit);
  };
  visit(element);
  return out.replace(/\u00a0/g, ' ').trim();
}

/** If a post popup or the Reels comments panel is open, read it and not the page behind it. */
export function findPostRoot(doc: Document): Element {
  return (
    doc.querySelector(SELECTORS.popupPost) ??
    doc.querySelector(`[role="dialog"] ${SELECTORS.commentLink}`)?.closest('[role="dialog"]') ??
    doc.querySelector('main') ??
    doc.body
  );
}

/** The caption of the open post, or null when there is none. */
export function findCaption(root: Element): FoundText | null {
  const popupCaption = root.querySelector(SELECTORS.popupCaption);
  if (popupCaption) return withText(popupCaption);

  // Full page: the caption has no tag of its own. It comes right after the row
  // with the caption's date, which is the only date that is not a link.
  const date = [...root.querySelectorAll('time')].find((time) => !time.closest('a'));
  let caption = date?.parentElement?.parentElement?.nextElementSibling;
  if (caption?.matches(SELECTORS.ownBadge)) caption = caption.nextElementSibling;
  return caption ? withText(caption) : null;
}

/**
 * The captions of the posts in the main feed.
 * A long caption ends with "... more". The rest is not on the page until the user
 * opens it, and then the same element gets the full text.
 */
export function findFeedCaptions(root: ParentNode): FoundFeedCaption[] {
  const captions: FoundFeedCaption[] = [];
  for (const post of root.querySelectorAll(SELECTORS.feedPost)) {
    const element = post.querySelector(SELECTORS.feedCaption);
    const found = element && withText(element);
    if (found) captions.push({ ...found, postCode: readPostCode(post) });
  }
  return captions;
}

/** The captions on the Reels tab. Each one belongs to a different video. */
export function findReelCaptions(root: ParentNode): FoundText[] {
  return [...root.querySelectorAll(SELECTORS.reelCaption)]
    .map(withText)
    .filter((found) => found !== null);
}

function readPostCode(post: Element): string | null {
  for (const link of post.querySelectorAll('a[href]')) {
    const match = /\/(?:p|reel)\/([\w-]+)\/(?:\?.*)?$/.exec(link.getAttribute('href') ?? '');
    if (match) return match[1] ?? null;
  }
  return null;
}

/** All comments and open replies that are on the page right now. */
export function findComments(root: Element): FoundComment[] {
  const comments: FoundComment[] = [];
  for (const link of root.querySelectorAll(SELECTORS.commentLink)) {
    const id = readCommentId(link);
    const element = link.querySelector('time') && findCommentText(link);
    const found = element && withText(element);
    if (id && found) comments.push({ ...found, id });
  }
  return comments;
}

/** "/p/CODE/c/111/" gives "111". A reply, "/p/CODE/c/111/r/222/", gives "222". */
export function readCommentId(link: Element): string | null {
  const match = /\/c\/(\d+)(?:\/r\/(\d+))?/.exec(link.getAttribute('href') ?? '');
  return match ? (match[2] ?? match[1] ?? null) : null;
}

function findCommentText(link: Element): Element | null {
  // Popup: each comment is one <li> and the text is its only span[dir=auto].
  const item = link.closest('li');
  if (item) return item.querySelector(SELECTORS.textSpan);

  // Full page: the date is in the username row and the text is in the next row.
  let row = link.closest(SELECTORS.textSpan)?.parentElement?.nextElementSibling;
  while (row) {
    const text = row.matches(SELECTORS.textSpan) ? row : row.querySelector(SELECTORS.textSpan);
    if (text && !text.closest('[role="button"]')) return text;
    row = row.nextElementSibling;
  }
  return null;
}

/**
 * DM messages that are on the page right now.
 * The quote above a reply is outside the message element, so it is never included.
 * Pass the whole document: the user's own username is in the side menu.
 */
export function findDmMessages(root: ParentNode): FoundDmMessage[] {
  const messages: FoundDmMessage[] = [];
  const myUsername = findMyUsername(root);
  const chatUsername = findDmUser(root);
  for (const message of root.querySelectorAll(SELECTORS.dmMessage)) {
    // A single big emoji has no bubble, so it does not match dmText.
    const element = message.querySelector(SELECTORS.dmText) ?? message.querySelector('span');
    const found = element && withText(element);
    if (found) messages.push({ ...found, incoming: isIncoming(message, myUsername, chatUsername) });
  }
  return messages;
}

/** The username of the person who uses Instagram now, or null when the side menu is not there. */
export function findMyUsername(root: ParentNode): string | null {
  let menu = root.querySelector(SELECTORS.menuLink);
  while (menu) {
    for (const image of menu.querySelectorAll('a[href] img')) {
      const username = readUsername(image.closest('a'));
      if (username) return username;
    }
    menu = menu.parentElement;
  }
  return null;
}

/**
 * The buttons next to a message have labels like "Reply to message from demo_friend".
 * We look only for a username in the labels, so this does not depend on the language.
 * In English every word looks like a username. So a message is incoming only if we find the
 * name of the person in the chat, or (in a group) if two labels end with the same name.
 */
function isIncoming(
  message: Element,
  myUsername: string | null,
  chatUsername: string | null,
): boolean | null {
  if (!myUsername) return null;
  const icons = message.closest(SELECTORS.dmMessageGroup)?.querySelectorAll(SELECTORS.labeledIcon);
  const labels = [...(icons ?? [])].map((icon) => icon.getAttribute('aria-label') ?? '');
  const words = labels.flatMap((label) => label.match(/[\w.]+/g) ?? []);
  if (words.includes(myUsername)) return false;
  if (chatUsername && words.includes(chatUsername)) return true;

  const lastWords = labels.flatMap((label) => label.match(/[\w.]+$/) ?? []);
  return new Set(lastWords).size < lastWords.length ? true : null;
}

/**
 * The username of whoever wrote a caption or a comment (T22: only for grooming signals or unwanted sexual content).
 * It climbs from the text while the block holds no other comment, and takes the first link to a
 * profile in it: Instagram puts the author's name before the text. Null when there is none.
 */
export function findAuthor(text: Element): string | null {
  const comments = (element: Element) => element.querySelectorAll(SELECTORS.commentLink).length;
  let block = text;
  while (block.parentElement && block.parentElement !== text.ownerDocument.body && comments(block.parentElement) <= 1) {
    block = block.parentElement;
    if (block.matches('article, [role="dialog"]')) break;
  }
  for (const link of block.querySelectorAll('a[href]')) {
    const username = readUsername(link);
    if (username && !NOT_PROFILES.has(username)) return username;
  }
  return null;
}

/** Links that look like "/name/" but are pages of Instagram. */
const NOT_PROFILES = new Set(['explore', 'reels', 'direct', 'accounts', 'stories', 'p', 'reel']);

/** "/demo_friend/" gives "demo_friend". */
function readUsername(link: Element | null | undefined): string | null {
  return /^\/([\w.]+)\/?$/.exec(link?.getAttribute('href') ?? '')?.[1] ?? null;
}

/** Only for a user-initiated report. Never treat a mention in the message as its author. */
export function findReportUsername(element: Element, badgeSpot: Element, source: 'comment' | 'post' | 'dm_incoming') {
  if (!element.isConnected || !badgeSpot.contains(element)) return;
  const doc = element.ownerDocument;
  let author: string | null;
  if (source === 'dm_incoming') {
    author = findDmUser(doc);
    const group = element.closest(SELECTORS.dmMessageGroup);
    if (!author || !group) return;
    // Require the chat header and this bubble's sender labels to agree.
    const labels = [...group.querySelectorAll(SELECTORS.labeledIcon)];
    if (labels.filter(icon => icon.getAttribute('aria-label')?.match(/[\w.]+$/)?.[0] === author).length < 2) return;
  } else {
    let row = badgeSpot.previousElementSibling;
    if (row?.matches(SELECTORS.ownBadge)) row = row.previousElementSibling;
    if (!row) return;
    if (source === 'comment' && !row.matches('h3') && !row.querySelector(SELECTORS.commentLink)) return;
    const links = [...row.querySelectorAll('a[href]')].filter(link => {
      const handle = readUsername(link);
      return handle && readText(link).toLowerCase() === handle.toLowerCase();
    });
    if (links.length !== 1) return;
    author = readUsername(links[0]);
  }
  if (!author || author.length > 30 || !/^\w+(?:\.\w+)*$/.test(author)) return;
  if (author.toLowerCase() === findMyUsername(doc)?.toLowerCase()) return;
  return author;
}

/** The DM box and the current draft. We only read it and never write in it. */
export function findDmDraft(root: ParentNode): FoundText | null {
  const element = root.querySelector(SELECTORS.dmComposer);
  return element ? { element, text: readText(element) } : null;
}

/** A box where the user writes something to send: a DM or a comment on a post. */
export function isDraftBox(element: Element): boolean {
  return element.matches(SELECTORS.dmComposer) || element.matches(SELECTORS.commentComposer);
}

/**
 * The text in a box where the user writes. A textarea keeps its text in `value`, not in the
 * page, so readText() does not see it. We only read it and never write in it.
 */
export function readDraftText(box: Element): string {
  if (box.tagName === 'TEXTAREA') return (box as HTMLTextAreaElement).value.replace(/\u00a0/g, ' ').trim();
  return readText(box);
}

/**
 * The username of the person in the open chat, or null when there is no such link.
 * It works in the full chat page and in the small chat window, where the address
 * does not have the chat id. Use it in the key of a DM message.
 */
export function findDmUser(root: ParentNode): string | null {
  // The full chat page has the name twice: in the top bar (a link) and above the first message
  // (not a link). So we look at every h2 and take the first one that links to a profile.
  let chat = root.querySelector(SELECTORS.dmComposer);
  while (chat) {
    for (const heading of chat.querySelectorAll('h2')) {
      const username = readUsername(heading.closest('a'));
      if (username) return username;
    }
    chat = chat.parentElement;
  }
  return null;
}

/**
 * Badge place for a caption or a comment: on its own line, between the username and the text.
 * Both functions return the element that comes right after the badge. Add the badge like this:
 * spot.insertAdjacentElement('beforebegin', badge)
 */
export function findCaptionBadgeSpot(caption: Element): Element {
  // Popup: the h1 is wrapped, and the wrapper is what sits next to the username (h2).
  if (caption.tagName === 'H1') return climbToSiblingOf('h2', caption);

  // Feed: the text is inside two wrappers, and the outer one sits next to the username.
  const feedWrapper = caption.matches(SELECTORS.feedCaption) && caption.parentElement?.parentElement;
  if (feedWrapper && caption.closest('article')) return feedWrapper;

  // Reels tab: the whole caption button moves down, and the username stays above the badge.
  if (caption.matches(SELECTORS.reelCaption)) {
    return caption.closest('[role="presentation"]') ?? caption;
  }
  return caption;
}

export function findCommentBadgeSpot(commentText: Element): Element {
  // Popup: the username is an h3. Full page and Reels: the date link is in the username row.
  const usernameRow = commentText.closest('li') ? 'h3' : SELECTORS.commentLink;
  return climbToSiblingOf(usernameRow, commentText);
}

/**
 * Badge place for a DM message: on its own line, under the message.
 * Unlike the functions above, the badge goes right AFTER the returned element:
 * spot.insertAdjacentElement('afterend', badge)
 */
export function findDmBadgeSpot(messageText: Element): Element {
  return messageText.closest(SELECTORS.dmMessage) ?? messageText;
}

/**
 * Below this width the chat is narrow, like Instagram's small chat window (about 300px): a badge
 * next to a message took the bubble's room, and the text broke into a letter per line (seen on
 * real Instagram, 21 Dec 2026). The full chat page is much wider.
 */
export const NARROW_CHAT_PX = 400;

/** Is the open chat narrow? Measured on the typing row. Unknown (no box, or no layout): no. */
export function isNarrowChat(root: ParentNode): boolean {
  const composer = root.querySelector(SELECTORS.dmComposer);
  if (!composer) return false;
  const width = findDraftWarningSpot(composer).getBoundingClientRect().width;
  return width > 0 && width < NARROW_CHAT_PX;
}

/**
 * The row where the user types: the box with the emoji and send buttons next to it.
 * The draft warning is a bubble that rises out of this row (draftBubble.ts). It is not put
 * inside the row: put there, it pushed the text aside (seen on real Instagram, 21 Dec 2026).
 */
export function findDraftWarningSpot(composer: Element): Element {
  let row = composer.parentElement;
  // Stop before the messages: there are buttons next to every message too.
  while (row && !row.querySelector(SELECTORS.dmMessage)) {
    if (row.querySelector(SELECTORS.button)) return row;
    row = row.parentElement;
  }
  return composer.parentElement ?? composer;
}

/**
 * The comment row: the user's profile picture and the form with the box, side by side
 * (section > div > img + form, seen on real Instagram on 22 December 2026). The warning on a
 * comment rises out of the picture. Only a picture right next to the form counts: higher up there
 * are the pictures of the comments and the post. Without one (the feed), the row is the form.
 */
export function findCommentRow(box: Element): { row: Element; picture: Element | null } {
  const form = box.closest('form');
  if (!form) return { row: findDraftWarningSpot(box), picture: null };
  for (let row = form.parentElement, steps = 0; row && steps < 2; row = row.parentElement, steps++) {
    const pictures = [...row.querySelectorAll('img')].filter((img) => !form.contains(img));
    if (pictures.length === 1) return { row, picture: pictures[0]! };
    if (pictures.length > 1) break;
  }
  return { row: form, picture: null };
}

/**
 * The emoji button under the caption box of a post: the first button in the row with an icon,
 * outside the box. Null when there is none.
 */
export function findEmojiButton(row: Element, box: Element): Element | null {
  for (const icon of row.querySelectorAll('svg')) {
    if (box.contains(icon)) continue;
    return icon.closest('button, [role="button"]') ?? icon;
  }
  return null;
}

/** Goes up from the text until the next step up also holds the username. */
function climbToSiblingOf(username: string, text: Element): Element {
  let element = text;
  while (element.parentElement && !element.parentElement.querySelector(username)) {
    element = element.parentElement;
  }
  return element;
}

function withText(element: Element): FoundText | null {
  const text = readText(element);
  return text ? { element, text } : null;
}
