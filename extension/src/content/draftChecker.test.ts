import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import type { EventRequest, Rule } from "@besafe/shared";
import type { AnalyzeResponse as AiVerdict } from "@besafe/shared";
import { createDraftChecker, newWords, TYPING_PAUSE_MS } from "./draftChecker";
import { findCommentRow, findEmojiButton } from "./selectors";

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

describe("a comment on a post", () => {
  const fixture = (name: string) => readFileSync(path.join("test", "fixtures", name), "utf8");
  const commentBox = () => document.querySelector<HTMLTextAreaElement>("form textarea")!;

  /** Typing in a textarea changes its value, not the page, and fires an input event. */
  const typeComment = (text: string) =>
    act(async () => {
      const textarea = commentBox();
      textarea.focus();
      textarea.value = text;
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });

  async function startOnPost(name = "post-popup.html") {
    document.body.innerHTML = fixture(name);
    await act(async () => checker.setRules(RULES));
  }

  it("warns half a second after typing stops, and never writes in the box", async () => {
    await startOnPost();
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS - 1);
    expect(warnings()).toHaveLength(0);
    await wait(1);
    expect(warnings()).toHaveLength(1);
    expect(warningText()).toContain("I disagree with you.");
    expect(commentBox().value).toBe("you idiot");
  });

  it("counts it as written by the user (dm_draft), so it can never be reported with its text", async () => {
    await startOnPost();
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    expect(events).toEqual([
      { eventId: expect.any(String), source: "dm_draft", language: "en", matchedRuleIds: ["insult"] },
    ]);
  });

  it("works in a full post page too", async () => {
    await startOnPost("post-full-page.html");
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
  });

  it("leaves out the @username of a reply, so a Hebrew reply is checked as Hebrew", async () => {
    await startOnPost();
    await typeComment("@demo_friend אתה מטומטם");
    await wait(TYPING_PAUSE_MS);
    expect(events[0]).toMatchObject({ language: "he", matchedRuleIds: ["insult"] });
  });

  it("removes the warning at once when the comment is fixed", async () => {
    await startOnPost();
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    await typeComment("you i");
    expect(warnings()).toHaveLength(0);
  });

  it("counts the comment once while it is written, and the next comment again", async () => {
    await startOnPost();
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    await typeComment("you idiot, really");
    await wait(TYPING_PAUSE_MS);
    expect(events).toHaveLength(1);

    // Posted: Instagram empties the box.
    await typeComment("");
    await wait(TYPING_PAUSE_MS);
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    expect(events).toHaveLength(2);
  });

  // Amit's notes on the DM warning hold here too: the logic is the same for both boxes.
  it("closing with X removes the whole bubble, and it stays closed until the text changes", async () => {
    await startOnPost();
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    const close = warnings()[0]!.querySelector("warnly-ui")!.shadowRoot!.querySelector<HTMLButtonElement>(".composer__close")!;
    await act(async () => close.click());
    expect(document.querySelectorAll("[data-warnly-draft]")).toHaveLength(0);
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(0);
    await typeComment("you idiot, really");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
  });

  it("an undo brings the warning back without a second event, also after emptying the box", async () => {
    await startOnPost();
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    await typeComment("you idio");
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    await typeComment("");
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
    expect(events).toHaveLength(1);
  });

  it("finds the profile picture next to the box, and only that one", () => {
    // Full page: the picture is next to the form. Popup fixture: there is none, so the row is the form.
    document.body.innerHTML = fixture("post-full-page.html");
    const full = findCommentRow(commentBox());
    expect(full.picture?.tagName).toBe("IMG");
    expect(full.row.contains(commentBox())).toBe(true);
    expect(full.row.querySelectorAll("img")).toHaveLength(1);

    document.body.innerHTML = fixture("post-popup.html");
    const popup = findCommentRow(commentBox());
    expect(popup.picture).toBeNull();
    expect(popup.row.tagName).toBe("FORM");
  });

  it("follows the box she writes in when a DM box is on the page too", async () => {
    // A small chat window over a post: a DM box and a comment box on one page.
    document.body.innerHTML = fixture("dm-thread.html") + fixture("post-popup.html");
    await act(async () => checker.setRules(RULES));
    await typeComment("you idiot");
    await wait(TYPING_PAUSE_MS);
    // The DM box has a draft with no bad word: the warning is for the comment.
    expect(warnings()).toHaveLength(1);
    expect(events).toHaveLength(1);
    expect(box().textContent).toBe("First draft lineSecond draft line 😀");
  });
});

describe("the caption editor of a post", () => {
  /** The caption editor: the same textbox as a DM box, inside the "Edit info" dialog. */
  function openCaptionEditor() {
    document.body.innerHTML = `
      <div role="dialog" aria-label="Edit info"><img alt="post">
        <div class="caption"><div class="user"><img alt=""><span>demo_me</span></div>
          <div class="row"><div role="textbox" contenteditable="true"></div><div role="button" aria-label="Emoji"><svg></svg></div></div>
        </div>
      </div>`;
  }
  const caption = () => document.querySelector('[role="dialog"] [role="textbox"]')!;
  const typeCaption = (text: string) =>
    act(async () => {
      caption().innerHTML = text ? `<p><span>${text}</span></p>` : "";
    });

  it("does not warn on the published caption it opens with, only after she changes it", async () => {
    openCaptionEditor();
    caption().innerHTML = "<p><span>you idiot</span></p>";
    await act(async () => checker.setRules(RULES));
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(0);
    expect(events).toHaveLength(0);

    await typeCaption("you idiot, really");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
    expect(events).toHaveLength(1);
  });

  it("writes a bad word and deletes it: the warning goes, though the old caption has one too", async () => {
    // What Eden did on 22 December 2026: the old caption has "idiot", she added another bad word
    // and deleted it.
    openCaptionEditor();
    caption().innerHTML = "<p><span>you idiot</span></p>";
    await act(async () => checker.setRules(RULES));
    await typeCaption("you idiot watch out");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
    await typeCaption("you idiot");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(0);
    // Writing something harmless after it does not bring the old word back.
    await typeCaption("you idiot hello");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(0);
    expect(events).toHaveLength(1);
  });

  // Amit's notes on the DM warning (PR #22) hold for the caption too.
  it("Amit: X removes the whole bubble, and it stays closed until the text changes", async () => {
    openCaptionEditor();
    caption().innerHTML = "<p><span>hello</span></p>";
    await act(async () => checker.setRules(RULES));
    await typeCaption("hello idiot");
    await wait(TYPING_PAUSE_MS);
    const close = warnings()[0]!.querySelector("warnly-ui")!.shadowRoot!.querySelector<HTMLButtonElement>(".composer__close")!;
    await act(async () => close.click());
    expect(document.querySelectorAll("[data-warnly-draft]")).toHaveLength(0);
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(0);
    await typeCaption("hello idiot really");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
  });

  it("Amit: a quick undo brings the warning back, without a second event", async () => {
    openCaptionEditor();
    caption().innerHTML = "<p><span>hello</span></p>";
    await act(async () => checker.setRules(RULES));
    await typeCaption("hello idiot");
    await wait(TYPING_PAUSE_MS);
    await typeCaption("hello idio");
    expect(warnings()).toHaveLength(0);
    await typeCaption("hello idiot");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
    expect(events).toHaveLength(1);
  });

  it("Amit: emptying and undoing at once counts once; emptied for a whole pause, the next one counts again", async () => {
    openCaptionEditor();
    caption().innerHTML = "<p><span>hello</span></p>";
    await act(async () => checker.setRules(RULES));
    await typeCaption("hello idiot");
    await wait(TYPING_PAUSE_MS);
    await typeCaption("");
    await typeCaption("hello idiot");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
    expect(events).toHaveLength(1);
    await typeCaption("");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(0);
    await typeCaption("idiot");
    await wait(TYPING_PAUSE_MS);
    expect(events).toHaveLength(2);
  });

  it("the same bad word written again is new", async () => {
    openCaptionEditor();
    caption().innerHTML = "<p><span>you idiot</span></p>";
    await act(async () => checker.setRules(RULES));
    await typeCaption("you idiot idiot");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
  });

  it("newWords keeps only what was added", () => {
    expect(newWords("a b c b", "b a")).toBe("c b");
    expect(newWords("same text", "same text")).toBe("");
    expect(newWords("", "x")).toBe("");
  });

  it("also when the editor opens after the rules came", async () => {
    await act(async () => checker.setRules(RULES));
    await act(async () => {
      openCaptionEditor();
      caption().innerHTML = "<p><span>you idiot</span></p>";
    });
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(0);
    expect(events).toHaveLength(0);
  });

  it("finds the emoji button under the box", () => {
    openCaptionEditor();
    const row = caption().closest(".row")!;
    expect(findEmojiButton(row, caption())?.getAttribute("aria-label")).toBe("Emoji");
  });

  it("warns on the caption, placed like a comment and not like a DM", async () => {
    openCaptionEditor();
    await act(async () => checker.setRules(RULES));
    await typeCaption("you idiot");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
    expect(events).toMatchObject([{ source: "dm_draft", matchedRuleIds: ["insult"] }]);
    // A DM bubble may come out of a narrow row as the small chat window; a caption bubble never.
    expect(warnings()[0]!.hasAttribute("data-warnly-draft-outside")).toBe(false);
    expect(caption().textContent).toBe("you idiot");
  });
});

describe("AI mode (T22)", () => {
  const AI_RULES = { ...RULES, ai: true };
  const verdictFor = (text: string): AiVerdict => ({
    confidence: 0.9,
    detection: text.includes("loser")
      ? { category: "harassment", severity: "medium", matchedRuleIds: ["insult"], explanation: "It puts someone down." }
      : null,
    guidance: text.includes("loser") ? { whatToDo: "Say it another way.", resourceIds: ["eran"] } : null,
    suggestedResponse: text.includes("loser") ? "I see it differently." : null,
    severeSexualOffense: false,
  });
  let analyze: ReturnType<typeof vi.fn<(text: string) => Promise<AiVerdict | null>>>;

  async function startAi(answer: (text: string) => Promise<AiVerdict | null>) {
    await act(async () => checker.setRules(null));
    analyze = vi.fn(answer);
    checker = createDraftChecker({ doc: document, sendEvent: (event) => events.push(event), analyze });
    await type("");
    await act(async () => checker.setRules(AI_RULES));
  }

  it("the AI decides after the pause, and its safer reply comes first", async () => {
    await startAi(async (text) => verdictFor(text));
    await type("you loser");
    await wait(TYPING_PAUSE_MS);
    expect(analyze).toHaveBeenCalledWith("you loser");
    expect(warnings()).toHaveLength(1);
    expect(warningText()).toContain("I see it differently.");
    expect(warningText()).toContain("It puts someone down. Say it another way.");
    expect(events).toEqual([expect.objectContaining({ source: "dm_draft", matchedRuleIds: ["insult"] })]);
  });

  it("the AI says it is fine: no warning, even where a rule matches", async () => {
    await startAi(async (text) => verdictFor(text));
    await type("you idiot");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(0);
  });

  it("no verdict: the rules decide", async () => {
    await startAi(async () => null);
    await type("you idiot");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
  });

  it("an answer for a text she already changed is thrown away", async () => {
    let answerOld!: (verdict: AiVerdict) => void;
    await startAi((text) =>
      text === "you loser" ? new Promise((resolve) => (answerOld = resolve)) : Promise.resolve(verdictFor(text)));
    await type("you loser");
    await wait(TYPING_PAUSE_MS);
    await type("you are nice");
    await act(async () => answerOld(verdictFor("you loser")));
    expect(warnings()).toHaveLength(0);
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(0);
  });

  it("typing a key and deleting it while the answer is on its way still warns", async () => {
    let answerFirst!: (verdict: AiVerdict) => void;
    let calls = 0;
    await startAi((text) =>
      ++calls === 1 ? new Promise((resolve) => (answerFirst = resolve)) : Promise.resolve(verdictFor(text)));
    await type("you loser");
    await wait(TYPING_PAUSE_MS);
    await type("you loser!");
    await type("you loser");
    await act(async () => answerFirst(verdictFor("you loser")));
    await wait(TYPING_PAUSE_MS);
    expect(calls).toBe(2); // Asked again for the same text.
    expect(warnings()).toHaveLength(1);
  });

  it("typing a new text removes the warning at once", async () => {
    await startAi(async (text) => verdictFor(text));
    await type("you loser");
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
    await type("you loser!");
    expect(warnings()).toHaveLength(0);
    await wait(TYPING_PAUSE_MS);
    expect(warnings()).toHaveLength(1);
  });
});
