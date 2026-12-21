/**
 * The draft warning as a floating bubble that rises out of the DM typing row (T11, step 9).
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
 */
import { BADGE_ATTRIBUTE } from "./scanner";
import { NARROW_CHAT_PX } from "./selectors";

/** Space between the typing row and the bottom of the card, where the tail goes. */
export const TAIL_HEIGHT = 30;
const SIDE_GAP = 12;
const MAX_WIDTH = 360;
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

export function createDraftBubble(doc: Document, row: Element): DraftBubble {
  const view = doc.defaultView;
  const element = doc.createElement("div");
  element.setAttribute(BADGE_ATTRIBUTE, "");
  element.setAttribute("data-warnly-draft", "");
  Object.assign(element.style, { position: "fixed", zIndex: "999", margin: "0" });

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

  function place(): void {
    const rect = row.getBoundingClientRect();
    const viewportHeight = view?.innerHeight ?? 0;
    const viewportWidth = view?.innerWidth ?? 0;
    const width = Math.max(0, Math.min(MAX_WIDTH, rect.width - 2 * SIDE_GAP));
    element.style.width = `${width}px`;
    // The small chat window: out of the window at the emoji button's side, if the screen has room.
    const narrow = rect.width > 0 && rect.width < NARROW_CHAT_PX;
    const outside =
      narrow && (rtl ? rect.right - WINDOW_OVERLAP + width <= viewportWidth : rect.left + WINDOW_OVERLAP - width >= 0);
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
  view?.addEventListener("resize", place);
  view?.addEventListener("scroll", place, true);
  place();
  growOut(element, rtl, view);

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
function growOut(element: HTMLElement, rtl: boolean, view: Window | null): void {
  if (typeof element.animate !== "function") return;
  if (view?.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  element.style.transformOrigin = rtl ? "bottom left" : "bottom right";
  element.animate(
    [
      { opacity: 0, transform: "scale(0.6)" },
      { opacity: 1, transform: "scale(1)" },
    ],
    { duration: 180, easing: "ease-out" },
  );
}
