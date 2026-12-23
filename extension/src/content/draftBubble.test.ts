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

    it("out of the window it is a little wider (390px), toward the right in Hebrew", () => {
      const bubble = createDraftBubble(document, makeRow("rtl", narrow(20)));
      expect(bubble.element.style.width).toBe("390px");
      expect(bubble.element.style.left).toBe(`${340 - WINDOW_OVERLAP}px`);
    });

    it("only as wide as the screen has room for", () => {
      // 350px from the window's edge to the screen's edge: 350 + 24 overlap - 12 gap.
      const left = window.innerWidth - 320 - 350;
      const bubble = createDraftBubble(document, makeRow("rtl", narrow(left)));
      expect(bubble.element.hasAttribute("data-warnly-draft-outside")).toBe(true);
      expect(bubble.element.style.width).toBe(`${350 + WINDOW_OVERLAP - 12}px`);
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

describe("comment bubble", () => {
  /** The profile picture at the start of a comment row: 32px wide, 8px from the row's start side. */
  function makePicture(rect: { left: number; top: number }) {
    const picture = document.createElement("img");
    picture.getBoundingClientRect = () =>
      ({ ...rect, right: rect.left + 32, bottom: rect.top + 32, width: 32, height: 32, x: rect.left, y: rect.top }) as DOMRect;
    document.body.append(picture);
    return picture;
  }

  it("sits at the start side in Hebrew, as wide as a DM bubble, with the tail on the profile picture", () => {
    const row = makeRow("rtl", { left: 300, right: 760, top: 700, width: 460 });
    const picture = makePicture({ left: 720, top: 706 });
    const { element } = createDraftBubble(document, row, { comment: { picture } });
    expect(element.style.right).toBe(`${window.innerWidth - 760}px`);
    expect(element.style.left).toBe("");
    expect(element.style.width).toBe("360px");
    // The bottom of the tail is on the top of the picture.
    expect(element.style.bottom).toBe(`${window.innerHeight - 706}px`);
    // The middle of the picture is 24px from the row's right side; the small circle (8px) is over it.
    const [big, small] = [...element.lastElementChild!.children] as HTMLElement[];
    expect(small!.style.right).toBe("20px");
    expect(small!.style.left).toBe("");
    expect(big!.style.right).toBe("23px");
  });

  it("sits at the start side in English too", () => {
    const row = makeRow("ltr", { left: 40, right: 500, top: 700, width: 460 });
    const picture = makePicture({ left: 48, top: 706 });
    const { element } = createDraftBubble(document, row, { comment: { picture } });
    expect(element.style.left).toBe("40px");
    expect(element.style.right).toBe("");
    const [, small] = [...element.lastElementChild!.children] as HTMLElement[];
    expect(small!.style.left).toBe("20px");
  });

  it("is never pushed out of the screen, and does not leave the row as the small chat window does", () => {
    // Narrow like the small chat window, but a comment row: no coming out of it.
    const row = makeRow("rtl", { left: 0, right: 300, top: 700, width: 300 });
    const { element } = createDraftBubble(document, row, { comment: { picture: null } });
    expect(element.style.width).toBe("288px");
    expect(element.hasAttribute("data-warnly-draft-outside")).toBe(false);
    // No picture: the tail starts near the start side of the row, and the bubble on the row.
    expect(element.style.bottom).toBe(`${window.innerHeight - 700}px`);
  });
});

describe("comment bubble with no room above", () => {
  it("opens below the row, with the tail pointing up to it, when there is no room above", () => {
    // A caption editor near the top of its window: the card does not fit above it.
    const row = makeRow("rtl", { left: 300, right: 760, top: 100, width: 460 });
    const bubble = createDraftBubble(document, row, { comment: { picture: null } });
    Object.defineProperty(bubble.element, "offsetHeight", { value: 400, configurable: true });
    bubble.place();
    expect(bubble.element.style.top).toBe("144px");
    expect(bubble.element.style.bottom).toBe("");
    expect(bubble.element.style.flexDirection).toBe("column-reverse");
    expect(bubble.element.hasAttribute("data-warnly-draft-below")).toBe(true);
  });

  it("caption editor: opens downward from the bottom of the row, the tail under the emoji button", () => {
    const row = makeRow("rtl", { left: 300, right: 760, top: 80, width: 460 });
    const emoji = document.createElement("div");
    emoji.getBoundingClientRect = () =>
      ({ left: 708, right: 752, top: 90, bottom: 122, width: 44, height: 32, x: 708, y: 90 }) as DOMRect;
    document.body.append(emoji);
    const bubble = createDraftBubble(document, row, { comment: { picture: emoji, caption: true } });
    Object.defineProperty(bubble.element, "offsetHeight", { value: 100, configurable: true });
    bubble.place();
    expect(bubble.element.style.top).toBe(`${row.getBoundingClientRect().bottom}px`);
    expect(bubble.element.style.right).toBe(`${window.innerWidth - 760}px`);
    expect(bubble.element.style.flexDirection).toBe("column-reverse");
    const [, small] = [...bubble.element.lastElementChild!.children] as HTMLElement[];
    // The emoji's middle is 30px from the row's right side; scaled to 88%, the tail is placed at
    // 30 / 0.88 so it shows under the emoji.
    expect(parseFloat(small!.style.right)).toBeCloseTo(30 / 0.88 - 4);
  });

  it("caption editor: a little smaller, and keeps 24px from the bottom of the screen", () => {
    const row = makeRow("rtl", { left: 300, right: 760, top: window.innerHeight - 340, width: 460 });
    const bubble = createDraftBubble(document, row, { comment: { picture: null, caption: true } });
    Object.defineProperty(bubble.element, "offsetHeight", { value: 500, configurable: true });
    bubble.place();
    expect(bubble.element.style.transform).toBe("scale(0.88)");
    expect(bubble.element.style.transformOrigin.split(" ").sort()).toEqual(["right", "top"]);
    // 500px scaled is 440px: it moves up so its bottom is 24px above the bottom of the screen.
    expect(parseFloat(bubble.element.style.top)).toBeCloseTo(window.innerHeight - 440 - 24);
  });

  it("a comment bubble is not scaled", () => {
    const row = makeRow("rtl", { left: 300, right: 760, top: 700, width: 460 });
    const bubble = createDraftBubble(document, row, { comment: { picture: null } });
    bubble.place();
    expect(bubble.element.style.transform).toBe("");
  });

  it("stays whole on the screen when there is no room above or below", () => {
    // A tall card and a row in the middle of a short screen.
    const row = makeRow("rtl", { left: 300, right: 760, top: 300, width: 460 });
    const bubble = createDraftBubble(document, row, { comment: { picture: null } });
    Object.defineProperty(bubble.element, "offsetHeight", { value: 600, configurable: true });
    bubble.place();
    const top = parseFloat(bubble.element.style.top || "NaN");
    const fromBottom = parseFloat(bubble.element.style.bottom || "NaN");
    const cardTop = Number.isNaN(top) ? window.innerHeight - fromBottom - 600 : top;
    expect(cardTop).toBeGreaterThanOrEqual(12);
    expect(cardTop + 600).toBeLessThanOrEqual(window.innerHeight - 12 + 0.5);
  });

  it("stays above the row when the card fits there", () => {
    const row = makeRow("rtl", { left: 300, right: 760, top: 700, width: 460 });
    const bubble = createDraftBubble(document, row, { comment: { picture: null } });
    Object.defineProperty(bubble.element, "offsetHeight", { value: 400, configurable: true });
    bubble.place();
    expect(bubble.element.style.top).toBe("");
    expect(bubble.element.style.flexDirection).toBe("column");
    expect(bubble.element.hasAttribute("data-warnly-draft-below")).toBe(false);
  });
});
