import { describe, expect, it } from "vitest";
import { computePopoverPosition, isOutsideViewport, type Box } from "./position";

const viewport = { width: 1000, height: 700 };
const popover = { width: 360, height: 240 };
const badge = (left: number, top: number, width = 100, height = 28): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe("computePopoverPosition", () => {
  it("opens below the badge, aligned to its left edge in English", () => {
    const pos = computePopoverPosition({ anchor: badge(200, 100), popover, viewport, dir: "ltr" });
    expect(pos).toMatchObject({ placement: "bottom", left: 200, top: 100 + 28 + 8 });
  });

  it("aligns to the badge's right edge in Hebrew", () => {
    const pos = computePopoverPosition({ anchor: badge(500, 100), popover, viewport, dir: "rtl" });
    expect(pos.left).toBe(600 - 360);
    expect(pos.placement).toBe("bottom");
  });

  it("keeps 8px from the left and right viewport edges", () => {
    expect(computePopoverPosition({ anchor: badge(2, 100), popover, viewport, dir: "ltr" }).left).toBe(8);
    expect(computePopoverPosition({ anchor: badge(950, 100), popover, viewport, dir: "ltr" }).left).toBe(
      1000 - 360 - 8,
    );
    // Hebrew badge near the left edge: the popover would start left of the viewport.
    expect(computePopoverPosition({ anchor: badge(10, 100, 80), popover, viewport, dir: "rtl" }).left).toBe(8);
  });

  it("flips above the badge when there is no room below but room above", () => {
    const pos = computePopoverPosition({ anchor: badge(200, 600), popover, viewport, dir: "ltr" });
    expect(pos.placement).toBe("top");
    expect(pos.top).toBe(600 - 8 - 240);
  });

  it("stays below, shifted up into the viewport, when it fits neither below nor above", () => {
    const small = { width: 1000, height: 300 };
    const pos = computePopoverPosition({
      anchor: badge(10, 150),
      popover: { width: 360, height: 280 },
      viewport: small,
      dir: "ltr",
    });
    expect(pos.placement).toBe("bottom");
    expect(pos.top).toBe(300 - 280 - 8);
  });

  it("caps the height to the viewport so a tall popover scrolls inside", () => {
    const pos = computePopoverPosition({
      anchor: badge(10, 10),
      popover: { width: 360, height: 5000 },
      viewport,
      dir: "ltr",
    });
    expect(pos.maxHeight).toBe(700 - 16);
    expect(pos.top).toBeGreaterThanOrEqual(8);
  });

  it("never returns coordinates outside the margins, whatever the anchor", () => {
    for (let x = -50; x <= 1050; x += 125) {
      for (let y = -50; y <= 750; y += 125) {
        for (const dir of ["ltr", "rtl"] as const) {
          const pos = computePopoverPosition({ anchor: badge(x, y), popover, viewport, dir });
          expect(pos.left).toBeGreaterThanOrEqual(8);
          expect(pos.left + popover.width).toBeLessThanOrEqual(1000 - 8);
          expect(pos.top).toBeGreaterThanOrEqual(8 - 1e-9);
        }
      }
    }
  });

  it("survives a viewport narrower than the popover (it never goes negative)", () => {
    const pos = computePopoverPosition({
      anchor: badge(10, 10),
      popover: { width: 360, height: 100 },
      viewport: { width: 300, height: 700 },
      dir: "ltr",
    });
    expect(pos.left).toBe(8);
  });
});

describe("isOutsideViewport", () => {
  it("is false while any part of the badge is visible", () => {
    expect(isOutsideViewport(badge(10, 10), viewport)).toBe(false);
    expect(isOutsideViewport(badge(10, -20), viewport)).toBe(false);
  });
  it("is true once the badge is completely scrolled away", () => {
    expect(isOutsideViewport(badge(10, -40), viewport)).toBe(true);
    expect(isOutsideViewport(badge(10, 720), viewport)).toBe(true);
    expect(isOutsideViewport(badge(-200, 10), viewport)).toBe(true);
  });
});

describe("computePopoverPosition keeping clear of the snackbar (avoid)", () => {
  // Design: 24px above the bottom edge, centered. In a 1000x700 window: ~46px high, 300px wide.
  const snackbar: Box = { left: 350, right: 650, top: 630, bottom: 676 };

  it("changes nothing when there is no snackbar, or it is far away", () => {
    const anchor = badge(400, 100);
    const plain = computePopoverPosition({ anchor, popover, viewport, dir: "ltr" });
    expect(computePopoverPosition({ anchor, popover, viewport, dir: "ltr", avoid: snackbar })).toEqual(plain);
  });

  it("changes nothing when the popover is beside the snackbar, not above it", () => {
    const anchor = badge(20, 450); // popover would end at 726 > 692 but sits left of the snackbar
    const plain = computePopoverPosition({ anchor, popover, viewport, dir: "ltr" });
    expect(computePopoverPosition({ anchor, popover, viewport, dir: "ltr", avoid: snackbar })).toEqual(plain);
  });

  it("flips above the badge when below would run into the snackbar", () => {
    const anchor = badge(400, 520); // below: 556..796 would hide behind the snackbar
    const pos = computePopoverPosition({ anchor, popover, viewport, dir: "ltr", avoid: snackbar });
    expect(pos.placement).toBe("top");
    expect(pos.top + popover.height).toBeLessThanOrEqual(anchor.top - 8);
  });

  it("ends at least 8px above the snackbar when it has to shrink", () => {
    const tall = { width: 360, height: 600 };
    const anchor = badge(400, 100);
    const pos = computePopoverPosition({ anchor, popover: tall, viewport, dir: "ltr", avoid: snackbar });
    const bottom = pos.top + Math.min(tall.height, pos.maxHeight);
    expect(bottom).toBeLessThanOrEqual(snackbar.top - 8);
    expect(pos.top).toBeGreaterThanOrEqual(8);
  });

  it("also works in Hebrew (right-aligned popover)", () => {
    const tall = { width: 360, height: 600 };
    const pos = computePopoverPosition({
      anchor: badge(560, 100),
      popover: tall,
      viewport,
      dir: "rtl",
      avoid: snackbar,
    });
    expect(pos.top + Math.min(tall.height, pos.maxHeight)).toBeLessThanOrEqual(snackbar.top - 8);
  });

  it("works in a narrow window where the snackbar spans most of the width", () => {
    const narrow = { width: 360, height: 560 };
    const bar: Box = { left: 22, right: 338, top: 490, bottom: 536 };
    const tall = { width: 329, height: 520 };
    const pos = computePopoverPosition({ anchor: badge(20, 20), popover: tall, viewport: narrow, dir: "ltr", avoid: bar });
    expect(pos.top + Math.min(tall.height, pos.maxHeight)).toBeLessThanOrEqual(bar.top - 8);
  });

  it("does not squeeze the popover into a sliver: with no room it stays and scrolls past the snackbar", () => {
    const tiny = { width: 1000, height: 200 };
    const bar: Box = { left: 350, right: 650, top: 120, bottom: 166 };
    const anchor = badge(400, 20);
    const plain = computePopoverPosition({ anchor, popover, viewport: tiny, dir: "ltr" });
    const pos = computePopoverPosition({ anchor, popover, viewport: tiny, dir: "ltr", avoid: bar });
    expect({ ...pos, bottomInset: undefined }).toEqual({ ...plain, bottomInset: undefined });
    // Content scrolled to its end must finish above the snackbar (minus the 8px gap).
    const bottom = pos.top + Math.min(popover.height, pos.maxHeight);
    expect(bottom - (pos.bottomInset ?? 0)).toBeLessThanOrEqual(bar.top - 8);
  });

  it("adds no inset when the popover and the snackbar do not collide", () => {
    const tiny = { width: 1000, height: 200 };
    const bar: Box = { left: 700, right: 900, top: 120, bottom: 166 };
    const pos = computePopoverPosition({ anchor: badge(100, 20), popover, viewport: tiny, dir: "ltr", avoid: bar });
    expect(pos.bottomInset).toBeUndefined();
  });

  it("stays under its badge and shortens (scrolls inside) instead of sliding over the badge", () => {
    // Fits neither above (no room) nor below (the snackbar is in the way), but 200px are free.
    const tall = { width: 360, height: 330 };
    const anchor = badge(724, 280);
    const bar: Box = { left: 500, right: 870, top: 560, bottom: 610 };
    const pos = computePopoverPosition({ anchor, popover: tall, viewport: { width: 1400, height: 640 }, dir: "ltr", avoid: bar });
    expect(pos.top).toBe(anchor.bottom + 8);
    expect(pos.top + pos.maxHeight).toBeLessThanOrEqual(bar.top - 8);
    expect(pos.maxHeight).toBeGreaterThanOrEqual(160);
  });
});
