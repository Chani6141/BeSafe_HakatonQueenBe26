/**
 * The draft warning as a floating bubble that rises out of the typing row of a DM or of a comment
 * on a post (T11, step 9).
 *
 * Why it floats: on real Instagram the box around the typing row cuts off anything that goes
 * out of it (overflow hidden, contain). So the bubble is not put inside Instagram's elements.
 * It is our own element at the end of the page, with a fixed position that we work out from
 * the typing row. It may cover the last messages: that is on purpose, it is the moment the
 * person decides about her message (Eden, 21 December 2026).
 *
 * Looks: the warning card, and under it a tail of two small circles, like a thought bubble.
 * The tail starts at the typing row. The bubble sits at the end side of the row (left in
 * Hebrew, right in English), next to the send button, and covers no text in the row.
 *
 * In Instagram's small chat window the row is narrow, and a bubble inside the window looked out
 * of proportion. There the bubble comes out of the emoji button, at the start side of the row,
 * and goes out of the window: it overlaps the window a little, so it still looks attached, and
 * sits a little higher, over the typing row (Eden, 21 December 2026). With no room on that side
 * of the screen it stays inside, as on the full chat page. The full chat page does not change.
 *
 * On a comment the bubble is at the start side (right in Hebrew), and its tail rises out
 * of the user's profile picture at the start of the comment row. At the end side it was long and
 * narrow, and covered the Post button (Eden, 22 December 2026). The caption editor of a post is
 * placed the same way. When there is no room above the row (the caption editor is near the top of
 * its window), the bubble opens below it, with the tail pointing up to the row.
 */
import { BADGE_ATTRIBUTE } from "./scanner";
import { NARROW_CHAT_PX } from "./selectors";

/** Space between the typing row and the bottom of the card, where the tail goes. */
export const TAIL_HEIGHT = 30;
const SIDE_GAP = 12;
const MAX_WIDTH = 360;
/**
 * The caption editor bubble is a little smaller, and keeps a gap from the bottom of the screen
 * (Eden, 22 December 2026). Scaled and not narrower: a narrower card wraps its text and gets taller.
 */
const CAPTION_SCALE = 0.88;
const CAPTION_BOTTOM_GAP = 24;
/**
 * Out of the small chat window the bubble is not bound by the window: a little wider, so its
 * header fits on one line. 420px was too wide (Eden, 22 December 2026). Only as wide as the screen has room for.
 */
const OUTSIDE_MAX_WIDTH = 390;
/** Without a profile picture, the comment tail starts this far from the start side of the row. */
const COMMENT_TAIL_START = 24;
/** Small chat window: how much of the bubble stays over the window, and how much higher it sits. */
export const WINDOW_OVERLAP = 24;
/** Out of the small window the circles sit by the card's corner, next to the emoji button. */
const OUTSIDE_TAIL = { big: "6px", small: "-10px" };
export const NARROW_LIFT = 14;
/** Same colors as the card (tokens.css: --w-surface and --w-border), so the tail matches it. */
const TAIL_FILL = "#ffffff";
const TAIL_BORDER = "#e6ddee";

export interface DraftBubble {
  /** Where the warning card is drawn. */
  card: HTMLElement;
  /** The whole bubble: card and tail. */
  element: HTMLElement;
  /** Moves the bubble back on top of the typing row. Call it when the row may have moved. */
  place(): void;
  remove(): void;
}

export interface DraftBubbleOptions {
  /**
   * A comment row, and the user's profile picture in it (null when there is none, as in the feed
   * or in the caption editor of a post). Without this, the row is a DM row.
   */
  comment?: {
    picture: Element | null;
    /**
     * The caption editor: always open downward from the bottom of the row, the tail coming out of
     * `picture`, which here is the emoji button (Eden, 22 December 2026). A little smaller, and
     * away from the bottom of the screen.
     */
    caption?: boolean;
  };
}

export function createDraftBubble(doc: Document, row: Element, { comment }: DraftBubbleOptions = {}): DraftBubble {
  const view = doc.defaultView;
  const element = doc.createElement("div");
  element.setAttribute(BADGE_ATTRIBUTE, "");
  element.setAttribute("data-warnly-draft", "");
  Object.assign(element.style, { position: "fixed", zIndex: "999", margin: "0", display: "flex", flexDirection: "column" });

  const card = doc.createElement("div");
  const tail = doc.createElement("div");
  Object.assign(tail.style, { position: "relative", height: `${TAIL_HEIGHT}px` });
  const big = circle(doc, 14, 2);
  const small = circle(doc, 8, 18);
  tail.append(big, small);
  element.append(card, tail);
  doc.body.append(element);

  const rtl = (view?.getComputedStyle(row).direction ?? doc.documentElement.dir) === "rtl";
  /**
   * The tail leans toward where it starts: on the full page toward the send button side, out of
   * the small window toward the emoji button, so there the two circles swap places.
   */
  const pointTail = (outside: boolean) => {
    const side = rtl ? "left" : "right";
    big.style[side] = outside ? OUTSIDE_TAIL.big : big.dataset.offset!;
    small.style[side] = outside ? OUTSIDE_TAIL.small : small.dataset.offset!;
  };

  /** The comment bubble: at the start side, the tail over the profile picture. */
  function placeOnComment(
    rect: DOMRect,
    picture: Element | null,
    viewportWidth: number,
    viewportHeight: number,
    caption: boolean,
  ): void {
    const startSide = rtl ? "right" : "left";
    const endSide = rtl ? "left" : "right";
    const room = rtl ? rect.right - SIDE_GAP : viewportWidth - rect.left - SIDE_GAP;
    // As wide as the DM bubble, so both look the same. 440px looked too big (Eden, 22 December 2026).
    element.style.width = `${Math.max(0, Math.min(MAX_WIDTH, room))}px`;
    element.style[startSide] = `${rtl ? viewportWidth - rect.right : rect.left}px`;
    element.style[endSide] = "";

    const pic = picture?.isConnected ? picture.getBoundingClientRect() : null;
    const hasPicture = !!pic && pic.width > 0;
    // How far the middle of the picture is from the start side of the row.
    const middle = hasPicture
      ? rtl ? rect.right - (pic.left + pic.width / 2) : pic.left + pic.width / 2 - rect.left
      : COMMENT_TAIL_START;
    // The small circle sits over the picture, the big one leans a little toward the card.
    const anchorTop = hasPicture ? pic.top : rect.top;
    // No room above, and more room below: open below the row, the tail pointing up to it.
    const scale = caption ? CAPTION_SCALE : 1;
    const bottomGap = caption ? CAPTION_BOTTOM_GAP : SIDE_GAP;
    const height = element.offsetHeight * scale;
    element.style.transform = caption ? `scale(${CAPTION_SCALE})` : "";
    const below = caption || (height > 0 && anchorTop - height < SIDE_GAP && viewportHeight - rect.bottom > anchorTop);
    // Below a comment row the picture is far: the tail starts near the start side. Under the
    // caption it starts under the emoji button. The scale shrinks toward the start side, so the
    // tail is moved to stay under it.
    const tailX = below && !caption ? COMMENT_TAIL_START : caption ? middle / scale : middle;
    const belowFrom = rect.bottom;
    small.style[startSide] = `${tailX - 4}px`;
    big.style[startSide] = `${tailX - 7 + 6}px`;
    small.style[endSide] = "";
    big.style[endSide] = "";
    // The big circle is always the one near the card, the small one near the row.
    big.style.top = below ? `${TAIL_HEIGHT - 14 - 2}px` : "2px";
    small.style.top = below ? "2px" : `${TAIL_HEIGHT - 8 - 2}px`;
    element.style.flexDirection = below ? "column-reverse" : "column";
    // No room on either side: the whole bubble stays on the screen, even if it covers the row.
    element.style.top = below ? `${Math.max(SIDE_GAP, Math.min(belowFrom, viewportHeight - height - bottomGap))}px` : "";
    element.style.bottom = below ? "" : `${Math.max(0, viewportHeight - Math.max(anchorTop, height + SIDE_GAP))}px`;
    element.toggleAttribute("data-warnly-draft-below", below);
    element.style.transformOrigin = `${below ? "top" : "bottom"} ${startSide}`;
    element.style.visibility = rect.width > 0 ? "visible" : "hidden";
  }

  function place(): void {
    const rect = row.getBoundingClientRect();
    const viewportHeight = view?.innerHeight ?? 0;
    const viewportWidth = view?.innerWidth ?? 0;
    if (comment) return placeOnComment(rect, comment.picture, viewportWidth, viewportHeight, !!comment.caption);
    const inside = Math.max(0, Math.min(MAX_WIDTH, rect.width - 2 * SIDE_GAP));
    // The small chat window: out of the window at the emoji button's side, if the screen has room.
    const narrow = rect.width > 0 && rect.width < NARROW_CHAT_PX;
    const room = rtl ? viewportWidth - (rect.right - WINDOW_OVERLAP) - SIDE_GAP : rect.left + WINDOW_OVERLAP - SIDE_GAP;
    const outside = narrow && room + SIDE_GAP >= inside;
    const width = outside ? Math.max(inside, Math.min(OUTSIDE_MAX_WIDTH, room)) : inside;
    element.style.width = `${width}px`;
    element.toggleAttribute("data-warnly-draft-outside", outside);
    pointTail(outside);
    element.style.bottom = `${viewportHeight - rect.top + (outside ? NARROW_LIFT : 0)}px`;
    if (outside && rtl) {
      element.style.left = `${rect.right - WINDOW_OVERLAP}px`;
      element.style.right = "";
    } else if (outside) {
      element.style.right = `${viewportWidth - rect.left - WINDOW_OVERLAP}px`;
      element.style.left = "";
    } else if (rtl) {
      element.style.left = `${rect.left + SIDE_GAP}px`;
      element.style.right = "";
    } else {
      element.style.right = `${(view?.innerWidth ?? 0) - rect.right + SIDE_GAP}px`;
      element.style.left = "";
    }
    // No room (the chat is hidden or closed): do not leave a bubble in a strange place.
    element.style.visibility = rect.width > 0 ? "visible" : "hidden";
  }

  // The row grows when the text has more lines, and moves when the window changes.
  const resize = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
  resize?.observe(row);
  // The card's height is known only once it is drawn: placing again may open it below the row.
  if (comment) resize?.observe(element);
  view?.addEventListener("resize", place);
  view?.addEventListener("scroll", place, true);
  place();
  growOut(element, rtl, view, comment?.caption ? CAPTION_SCALE : 1);

  return {
    card,
    element,
    place,
    remove() {
      resize?.disconnect();
      view?.removeEventListener("resize", place);
      view?.removeEventListener("scroll", place, true);
      element.remove();
    },
  };
}

/** One circle of the tail. Its distance from the end side is used once the direction is known. */
function circle(doc: Document, size: number, offset: number): HTMLElement {
  const dot = doc.createElement("div");
  dot.dataset.offset = `${SIDE_GAP + offset}px`;
  Object.assign(dot.style, {
    position: "absolute",
    // The big circle is near the card, the small one near the typing row.
    top: size > 10 ? "2px" : `${TAIL_HEIGHT - size - 2}px`,
    width: `${size}px`,
    height: `${size}px`,
    borderRadius: "50%",
    background: TAIL_FILL,
    border: `1.5px solid ${TAIL_BORDER}`,
    boxSizing: "border-box",
  });
  return dot;
}

/** The bubble grows out of the typing row. Not for people who asked for less motion. */
function growOut(element: HTMLElement, rtl: boolean, view: Window | null, scale = 1): void {
  if (typeof element.animate !== "function") return;
  if (view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  element.style.transformOrigin ||= rtl ? "bottom left" : "bottom right";
  element.animate(
    [
      { opacity: 0, transform: `scale(${0.6 * scale})` },
      { opacity: 1, transform: `scale(${scale})` },
    ],
    { duration: 180, easing: "ease-out" },
  );
}
