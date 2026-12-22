import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import type { EventRequest, Rule } from "@besafe/shared";
import { createDraftChecker, TYPING_PAUSE_MS } from "./draftChecker";

const rule = (ruleId: string, category: Rule["category"], he: string, en: string, alternative: string[]): Rule => ({
  ruleId,
  category,
  severity: "medium",
  patternsByLanguage: { he: [he], en: [en] },
  explanationsByLanguage: { he: "הסבר", en: "An explanation" },
  alternativesByLanguage: { he: alternative, en: alternative },
});
const RULES = {
  items: [
    rule("insult", "harassment", "מטומטם", "idiot", ["I disagree with you."]),
    rule("threat", "threats", "תיזהר", "watch out", []),
  ],
};

let events: EventRequest[];
let checker: ReturnType<typeof createDraftChecker>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  document.body.innerHTML = readFileSync(path.join("test", "fixtures", "dm-thread.html"), "utf8");
  events = [];
  checker = createDraftChecker({ doc: document, sendEvent: (event) => events.push(event) });
});

afterEach(async () => {
  await act(async () => checker.setRules(null));
  vi.useRealTimers();
  document.body.innerHTML = "";
});

const box = () => document.querySelector('[role="textbox"]')!;
const warnings = () => document.querySelectorAll("[data-warnly-badge]");
const warningText = () => warnings()[0]?.querySelector("warnly-ui")?.shadowRoot?.textContent ?? "";

/** Types a whole new text into the box, like one keystroke that changes it. */
const type = (text: string) =>
  act(async () => {
    box().innerHTML = text ? `<p><span>${text}</span></p>` : "";
  });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function startEmpty() {
  await type("");
  await act(async () => checker.setRules(RULES));
}

it("checks half a second after typing stops, not before", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS - 1);
  expect(warnings()).toHaveLength(0);
  expect(events).toHaveLength(0);

  await wait(1);
  expect(warnings()).toHaveLength(1);
  expect(events).toEqual([
    { eventId: expect.any(String), source: "dm_draft", language: "en", matchedRuleIds: ["insult"] },
  ]);
});

it("does not check while the user keeps typing", async () => {
  await startEmpty();
  for (const text of ["y", "yo", "you", "you i", "you idiot"]) {
    await type(text);
    await wait(TYPING_PAUSE_MS / 2);
  }
  expect(events).toHaveLength(0);
  await wait(TYPING_PAUSE_MS / 2);
  expect(events).toHaveLength(1);
});

it("shows the warning in a bubble over the page, with a safer text, and never writes in the box", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  // Not inside Instagram's elements, which cut it off: our own floating element.
  expect(warnings()[0]!.parentElement).toBe(document.body);
  expect((warnings()[0] as HTMLElement).style.position).toBe("fixed");
  expect(document.querySelector(".composer-row")!.querySelector("[data-warnly-badge]")).toBeNull();
  expect(warningText()).toContain("I disagree with you.");
  expect(box().textContent).toBe("you idiot");
});

it("removes the warning at once when the bad word is deleted, without waiting for a pause", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(1);
  await type("you i");
  expect(warnings()).toHaveLength(0);
  await type("you i hope you are ok");
  expect(warnings()).toHaveLength(0);
});

it("closing the warning with X removes the whole bubble, and it stays closed until the text changes", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  const close = warnings()[0]!.querySelector("warnly-ui")!.shadowRoot!.querySelector<HTMLButtonElement>(".composer__close")!;
  await act(async () => close.click());
  expect(warnings()).toHaveLength(0);
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(0);
  await type("you idiot, really");
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(1);
});

it("an undo within the pause brings the warning back, without a second event", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  await type("you idio");
  expect(warnings()).toHaveLength(0);
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(1);
  expect(events).toHaveLength(1);
});

it("emptying the box and an undo within the pause count the draft once", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  await type("");
  expect(warnings()).toHaveLength(0);
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(1);
  expect(events).toHaveLength(1);
});

it("a new warning still waits for the pause, so it does not flash while typing", async () => {
  await startEmpty();
  await type("you idiot");
  expect(warnings()).toHaveLength(0);
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(1);
});

it("removes the warning when the text is fixed, and when the box is empty", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  await type("you are nice");
  await wait(TYPING_PAUSE_MS);
  expect(warningText()).toBe("");

  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  expect(warningText()).not.toBe("");
  await type("");
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(0);
});

it("counts a draft once while it is written, and the next message again", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  await type("you idiot, really");
  await wait(TYPING_PAUSE_MS);
  expect(events).toHaveLength(1);

  await type("you idiot, watch out");
  await wait(TYPING_PAUSE_MS);
  expect(events.map((event) => event.matchedRuleIds)).toEqual([["insult"], ["insult", "threat"]]);

  // Sent: the box is empty. The same words in the next message are a new detection.
  await type("");
  await wait(TYPING_PAUSE_MS);
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  expect(events).toHaveLength(3);
  expect(new Set(events.map((event) => event.eventId)).size).toBe(3);
});

it("checks a Hebrew draft and warns in Hebrew", async () => {
  await startEmpty();
  await type("אתה מטומטם");
  await wait(TYPING_PAUSE_MS);
  expect(events[0]).toMatchObject({ language: "he" });
  expect(warnings()[0]!.querySelector("warnly-ui")!.shadowRoot!.querySelector("[dir]")!.getAttribute("dir")).toBe("rtl");
});

it("forgets the draft when another chat opens", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);

  await act(async () => {
    const composer = box();
    const fresh = composer.cloneNode(false) as Element;
    composer.replaceWith(fresh);
    document.querySelector("h2")!.closest("a")!.setAttribute("href", "/demo_other/");
  });
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(0);
});

it("does nothing when it is off, and removes the warning", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  await act(async () => checker.setRules(null));
  expect(warnings()).toHaveLength(0);

  await type("you idiot again");
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(0);
  expect(events).toHaveLength(1);
});

it("does not wake up for changes outside the box, or for its own warning", async () => {
  await startEmpty();
  await type("you idiot");
  await wait(TYPING_PAUSE_MS);
  expect(warnings()).toHaveLength(1);
  await act(async () => {
    document.body.append(document.createElement("div"));
  });
  expect(vi.getTimerCount()).toBe(0);
});
