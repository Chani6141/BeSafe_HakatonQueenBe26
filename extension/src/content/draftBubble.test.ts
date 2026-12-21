// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { createDraftBubble, NARROW_LIFT, TAIL_HEIGHT, WINDOW_OVERLAP } from "./draftBubble";

/** A typing row at a known place: jsdom has no layout, so we give it one. */
function makeRow(dir: "rtl" | "ltr", rect = { left: 20, right: 760, top: 700, width: 740 }) {
  document.documentElement.dir = dir;
  const row = document.createElement("div");
  row.style.direction = dir;
  row.getBoundingClientRect = () => ({ ...rect, bottom: rect.top + 44, height: 44, x: rect.left, y: rect.top }) as DOMRect;
  document.body.append(row);
  return row;
}

afterEach(() => {
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("dir");
});

describe("draft bubble", () => {
  it("floats over the page, outside Instagram's elements, with the bottom on the typing row", () => {
    const row = makeRow("rtl");
    const bubble = createDraftBubble(document, row);
    expect(bubble.element.parentElement).toBe(document.body);
    expect(bubble.element.style.position).toBe("fixed");
    expect(bubble.element.style.bottom).toBe(`${window.innerHeight - 700}px`);
    expect(bubble.element.hasAttribute("data-warnly-badge")).toBe(true);
    expect(row.contains(bubble.element)).toBe(false);
  });

  it("sits on the left in Hebrew and on the right in English, at most 360px wide", () => {
    const he = createDraftBubble(document, makeRow("rtl"));
    expect(he.element.style.left).toBe("32px");
    expect(he.element.style.right).toBe("");
    expect(he.element.style.width).toBe("360px");
    he.remove();

    const en = createDraftBubble(document, makeRow("ltr"));
    expect(en.element.style.right).toBe(`${window.innerWidth - 760 + 12}px`);
    expect(en.element.style.left).toBe("");
  });

  it("has the card, and under it a tail of two circles that ends at the row", () => {
    const bubble = createDraftBubble(document, makeRow("rtl"));
    const [card, tail] = bubble.element.children;
    expect(card).toBe(bubble.card);
    expect((tail as HTMLElement).style.height).toBe(`${TAIL_HEIGHT}px`);
    const circles = [...tail!.children] as HTMLElement[];
    expect(circles.map((circle) => circle.style.width)).toEqual(["14px", "8px"]);
    expect(circles.every((circle) => circle.style.left !== "")).toBe(true);
  });

  it("follows the row when it moves", () => {
    const rect = { left: 20, right: 760, top: 700, width: 740 };
    const row = makeRow("rtl", rect);
    const bubble = createDraftBubble(document, row);
    rect.top = 640; // the text got a second line
    window.dispatchEvent(new Event("resize"));
    expect(bubble.element.style.bottom).toBe(`${window.innerHeight - 640}px`);
  });

  describe("Instagram's small chat window", () => {
    const narrow = (left: number) => ({ left, right: left + 320, top: 700, width: 320 });

    it("Hebrew: comes out of the emoji side (right), over the edge of the window, a little higher", () => {
      const bubble = createDraftBubble(document, makeRow("rtl", narrow(20)));
      expect(bubble.element.hasAttribute("data-warnly-draft-outside")).toBe(true);
      expect(bubble.element.style.left).toBe(`${340 - WINDOW_OVERLAP}px`);
      expect(bubble.element.style.right).toBe("");
      expect(bubble.element.style.bottom).toBe(`${window.innerHeight - 700 + NARROW_LIFT}px`);
    });

    it("the tail leans the other way, toward the emoji button", () => {
      const inside = createDraftBubble(document, makeRow("rtl"));
      const [bigIn, smallIn] = [...inside.element.lastElementChild!.children] as HTMLElement[];
      const outside = createDraftBubble(document, makeRow("rtl", narrow(20)));
      const [bigOut, smallOut] = [...outside.element.lastElementChild!.children] as HTMLElement[];
      expect(parseFloat(bigIn!.style.left)).toBeLessThan(parseFloat(smallIn!.style.left));
      expect(parseFloat(bigOut!.style.left)).toBeGreaterThan(parseFloat(smallOut!.style.left));
    });

    it("English: comes out of the emoji side (left)", () => {
      const bubble = createDraftBubble(document, makeRow("ltr", narrow(600)));
      expect(bubble.element.style.right).toBe(`${window.innerWidth - 600 - WINDOW_OVERLAP}px`);
      expect(bubble.element.style.left).toBe("");
    });

    it("no room on that side of the screen: stays inside the window, as on the full page", () => {
      const bubble = createDraftBubble(document, makeRow("rtl", narrow(window.innerWidth - 330)));
      expect(bubble.element.hasAttribute("data-warnly-draft-outside")).toBe(false);
      expect(bubble.element.style.left).toBe(`${window.innerWidth - 330 + 12}px`);
      expect(bubble.element.style.bottom).toBe(`${window.innerHeight - 700}px`);
    });

    it("the full chat page does not change", () => {
      const bubble = createDraftBubble(document, makeRow("rtl"));
      expect(bubble.element.hasAttribute("data-warnly-draft-outside")).toBe(false);
    });
  });

  it("hides when the chat has no room, and remove() takes it away", () => {
    const bubble = createDraftBubble(document, makeRow("rtl", { left: 0, right: 0, top: 0, width: 0 }));
    expect(bubble.element.style.visibility).toBe("hidden");
    bubble.remove();
    expect(bubble.element.isConnected).toBe(false);
  });
});
