import type { TextDirection } from "../viewModels";

/** A rectangle in viewport coordinates (what getBoundingClientRect returns). */
export interface Box {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

export interface PositionInput {
  /** The badge the popover is anchored to. */
  anchor: Box;
  /** Natural popover size. Height is measured with max-height already capped to the viewport. */
  popover: { width: number; height: number };
  viewport: { width: number; height: number };
  /** rtl: the popover's right edge lines up with the badge's right edge, else the left edges. */
  dir: TextDirection;
  /** Minimum distance to every viewport edge. */
  margin?: number;
  /** Distance between the badge and the popover. */
  gap?: number;
  /**
   * A region the popover must stay clear of (the report snackbar). Only its top edge and its
   * horizontal extent matter: the popover is kept ABOVE it, flipped above the badge or
   * shortened (it scrolls inside) as needed.
   */
  avoid?: Box;
}

export interface Position {
  top: number;
  left: number;
  placement: "bottom" | "top";
  /** The popover must not be taller than this (it scrolls inside if it is). */
  maxHeight: number;
  /**
   * Extra room to add under the popover's content (px). Only set when the snackbar cannot be
   * avoided (a very short window): the popover then overlaps it, and this lets the user scroll
   * the last controls up above the snackbar.
   */
  bottomInset?: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));

/** Below this height the popover is not squeezed any further to avoid the snackbar. */
const MIN_HEIGHT_WHEN_AVOIDING = 160;

/**
 * Where to put the popover, in viewport coordinates (it is `position: fixed`, so the host
 * page's layout is never involved).
 *
 *  - Below the badge by default; above it when it does not fit below and fits above.
 *  - Aligned with the badge's START edge: left edge in English, right edge in Hebrew.
 *  - Never closer than `margin` to a viewport edge; if it is still too tall it gets a
 *    max-height and scrolls inside.
 *  - With `avoid` (the snackbar) it is placed as if the viewport ended just above that region,
 *    but only when the two would actually overlap horizontally and vertically.
 */
export function computePopoverPosition(input: PositionInput): Position {
  const base = place(input);
  const { avoid, popover, viewport, margin = 8, gap = 8 } = input;
  if (!avoid) return base;

  const overlapsHorizontally = base.left < avoid.right + gap && base.left + popover.width > avoid.left - gap;
  const limit = avoid.top - gap; // the popover has to end above this line
  const bottom = base.top + Math.min(popover.height, base.maxHeight);
  const clear = !overlapsHorizontally || bottom <= limit || base.top >= avoid.bottom;
  if (clear) return base;

  const shrunk = { width: viewport.width, height: limit + margin };
  if (shrunk.height - margin * 2 < MIN_HEIGHT_WHEN_AVOIDING) {
    // Nowhere to go: the window is too short to keep both usable. The snackbar is on top of the
    // popover's lower part, so make the popover scroll far enough to clear it.
    return { ...base, bottomInset: Math.max(0, Math.ceil(bottom - limit)) };
  }
  const result = place({ ...input, viewport: shrunk });

  // If it fits neither above nor below, `place` slides the popover up over its own badge. Prefer
  // staying under the badge and scrolling inside, as long as that leaves a usable height.
  const belowTop = input.anchor.bottom + gap;
  if (result.placement === "bottom" && result.top < belowTop) {
    const room = limit - belowTop;
    if (room >= MIN_HEIGHT_WHEN_AVOIDING) return { ...result, top: belowTop, maxHeight: room };
  }
  return result;
}

function place({
  anchor,
  popover,
  viewport,
  dir,
  margin = 8,
  gap = 8,
}: PositionInput): Position {
  const maxHeight = Math.max(0, viewport.height - margin * 2);
  const height = Math.min(popover.height, maxHeight);

  const wantedLeft = dir === "rtl" ? anchor.right - popover.width : anchor.left;
  const left = clamp(wantedLeft, margin, viewport.width - popover.width - margin);

  const belowTop = anchor.bottom + gap;
  const fitsBelow = belowTop + height <= viewport.height - margin;
  const aboveTop = anchor.top - gap - height;
  const fitsAbove = aboveTop >= margin;

  if (fitsBelow || !fitsAbove) {
    // Below if it fits. If it fits nowhere, below is still the natural reading position, but
    // it is shifted just enough to stay inside the viewport. The clamp also covers a badge that
    // is partly scrolled out of view (its bottom edge can be above the viewport's top).
    return {
      top: clamp(belowTop, margin, viewport.height - height - margin),
      left,
      placement: "bottom",
      maxHeight,
    };
  }
  return { top: aboveTop, left, placement: "top", maxHeight };
}

/** True when the badge is completely outside the viewport (scrolled away). */
export function isOutsideViewport(anchor: Box, viewport: { width: number; height: number }): boolean {
  return anchor.bottom < 0 || anchor.top > viewport.height || anchor.right < 0 || anchor.left > viewport.width;
}
