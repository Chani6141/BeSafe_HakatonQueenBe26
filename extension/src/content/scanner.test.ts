import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import userEvent from "@testing-library/user-event";
import { getMessages } from "../ui/i18n/messages";
import type { EventRequest, Rule } from "@besafe/shared";
import type { Mock } from "vitest";
import type { ReportRequest } from "@besafe/shared";
import type { ReportResult } from "../messages";
import { createReporter } from "./reports";
import { DM_BADGE_BELOW, DM_BADGE_BESIDE } from "./pageTexts";
import { findDraftWarningSpot, NARROW_CHAT_PX } from "./selectors";
import { createScanner, SCAN_DELAY_MS } from "./scanner";

const INSULT: Rule = {
  ruleId: "insult",
  category: "harassment",
  severity: "medium",
  patternsByLanguage: { he: ["מטומטם"], en: ["idiot"] },
  explanationsByLanguage: { he: "עלבון", en: "An insult" },
  alternativesByLanguage: { he: [], en: [] },
};
const RULES = { version: 1, items: [INSULT] };

// The tests run in the extension folder. import.meta.url is not a file address in jsdom.
const fixture = (name: string): string => readFileSync(path.join("test", "fixtures", `${name}.html`), "utf8");

let address: string;
let events: EventRequest[];
let sendReport: Mock<(report: ReportRequest) => Promise<ReportResult>>;
let scanner: ReturnType<typeof createScanner>;

function open(name: string, at: string) {
  document.body.innerHTML = fixture(name);
  address = at;
  events = [];
  sendReport = vi.fn(async () => ({ ok: true }));
  scanner = createScanner({
    doc: document,
    getPath: () => address,
    sendEvent: (event) => events.push(event),
    reports: createReporter(sendReport),
  });
}

const start = (rules: typeof RULES | null = RULES) => act(async () => scanner.setRules(rules));
const scan = () => act(async () => scanner.scan());
const badges = () => document.querySelectorAll("[data-warnly-badge]");
const commentText = (id: string) =>
  document.querySelector(`a[href*="/c/${id}/"]`)!.closest("li")!.querySelector('span[dir="auto"]')!;

afterEach(async () => {
  vi.useRealTimers();
  await act(async () => scanner?.setRules(null));
  document.body.innerHTML = "";
});

describe("comments", () => {
  beforeEach(() => {
    open("post-popup", "/p/DEMOPOST/");
    commentText("1004").textContent = "you idiot";
  });

  it("shows one badge and counts the comment once", async () => {
    await start();
    expect(badges()).toHaveLength(1);
    expect(events).toEqual([
      { eventId: expect.any(String), source: "comment", language: "en", matchedRuleIds: ["insult"] },
    ]);

    await scan();
    await scan();
    expect(badges()).toHaveLength(1);
    expect(events).toHaveLength(1);
  });

  it("puts the badge between the username and the text", async () => {
    await start();
    const badge = badges()[0]!;
    expect(badge.previousElementSibling?.tagName).toBe("H3");
    expect(badge.nextElementSibling?.textContent).toBe("you idiot");
    expect(badge.querySelector("warnly-ui")).not.toBeNull();
  });

  it("shows the badge again, without counting, when Instagram builds the comment again", async () => {
    await start();
    const block = commentText("1004").closest("ul")!;
    const rebuilt = block.cloneNode(true) as Element;
    rebuilt.querySelector("[data-warnly-badge]")!.remove();
    block.replaceWith(rebuilt);

    await scan();
    expect(badges()).toHaveLength(1);
    expect(rebuilt.querySelector("[data-warnly-badge]")).not.toBeNull();
    expect(events).toHaveLength(1);
  });

  it("removes the badge when the text is fine now", async () => {
    await start();
    commentText("1004").textContent = "what a nice photo";
    await scan();
    expect(badges()).toHaveLength(0);
  });

  it("leaves no badge from the last post when another one opens", async () => {
    await start();
    document.body.innerHTML = fixture("post-full-page");
    address = "/p/OTHERPOST/";
    await scan();
    expect(badges()).toHaveLength(0);
    expect(scanner.badgeCount()).toBe(0);
  });

  it("checks 200 comments once each", async () => {
    const list = commentText("1004").closest("ul")!;
    for (let id = 5000; id < 5200; id += 1) {
      const copy = list.cloneNode(true) as Element;
      copy.querySelector('a[href*="/c/"]')!.setAttribute("href", `/p/DEMOPOST/c/${id}/`);
      list.parentElement!.append(copy);
    }
    await start();
    expect(events).toHaveLength(201);
    expect(new Set(events.map((event) => event.eventId)).size).toBe(201);

    await scan();
    expect(events).toHaveLength(201);
    expect(badges()).toHaveLength(201);
  });

  it("reports the comment with its eventId when the user presses Report", async () => {
    await start();
    expect(sendReport).not.toHaveBeenCalled();
    await pressReport();
    expect(sendReport).toHaveBeenCalledWith(
      expect.objectContaining({ eventId: events[0]!.eventId, source: "comment", username: "demo_user_3", text: "you idiot" }),
    );
  });

  it("keeps a reported comment reported when Instagram builds it again", async () => {
    await start();
    await pressReport();
    const block = commentText("1004").closest("ul")!;
    const rebuilt = block.cloneNode(true) as Element;
    rebuilt.querySelector("[data-warnly-badge]")!.remove();
    block.replaceWith(rebuilt);
    await scan();

    const shadow = badges()[0]!.querySelector("warnly-ui")!.shadowRoot!;
    await act(async () => userEvent.click(shadow.querySelector("button")!));
    const texts = [...shadow.querySelectorAll("button")].map((button) => button.textContent);
    expect(texts).toContain(getMessages("en").report.alreadyReported);
    expect(sendReport).toHaveBeenCalledTimes(1);
  });
});

/** Opens the badge's popover and presses Report, like a user. */
async function pressReport() {
  const shadow = badges()[0]!.querySelector("warnly-ui")!.shadowRoot!;
  const buttons = () => [...shadow.querySelectorAll("button")];
  await act(async () => userEvent.click(buttons()[0]!));
  const reportButton = buttons().find((button) => button.textContent === getMessages("en").report.default);
  await act(async () => userEvent.click(reportButton!));
  expect(sendReport).toHaveBeenCalledTimes(1);
}

describe("dm", () => {
  beforeEach(() => open("dm-thread", "/direct/t/1/"));

  const message = (text: string) =>
    [...document.querySelectorAll('[role="article"]')].find((article) => article.textContent?.includes(text))!;
  /** jsdom has no layout: gives the typing row a width, like the small chat window or the full page. */
  const chatWidth = (width: number) => {
    const row = findDraftWarningSpot(document.querySelector('[role="textbox"][contenteditable="true"]')!);
    row.getBoundingClientRect = () => ({ width }) as DOMRect;
  };

  it("shows a badge next to a received message, and nothing for a sent one", async () => {
    const received = message("Hi, how are you?");
    const sent = message("This is my reply");
    received.querySelector('div[dir="auto"]')!.textContent = "אתה מטומטם";
    sent.querySelector('div[dir="auto"]')!.textContent = "you idiot";

    await start();
    expect(badges()).toHaveLength(1);
    expect(received.nextElementSibling?.matches("[data-warnly-badge]")).toBe(true);
    // A little space between the bubble and the badge.
    expect((received.nextElementSibling as HTMLElement).style.marginInlineStart).toBe(`${DM_BADGE_BESIDE.inlineStart}px`);
    expect(events).toEqual([expect.objectContaining({ source: "dm_incoming", language: "he" })]);
  });

  it("in a narrow chat, puts the badge under the message, with room around it", async () => {
    chatWidth(NARROW_CHAT_PX - 80);
    const received = message("Hi, how are you?");
    received.querySelector('div[dir="auto"]')!.textContent = "you idiot";
    await start();
    const badge = received.lastElementChild as HTMLElement;
    expect(badge.matches("[data-warnly-badge]")).toBe(true);
    expect(badge.style.marginTop).toBe(`${DM_BADGE_BELOW.top}px`);
    expect(badge.style.marginBottom).toBe(`${DM_BADGE_BELOW.bottom}px`);
    expect(badge.style.marginInlineStart).toBe("");
  });

  it("moves the same badge when the window changes the chat width, without counting again", async () => {
    chatWidth(NARROW_CHAT_PX - 80);
    const received = message("Hi, how are you?");
    received.querySelector('div[dir="auto"]')!.textContent = "you idiot";
    await start();
    const badge = badges()[0];

    chatWidth(NARROW_CHAT_PX + 300);
    vi.useFakeTimers();
    window.dispatchEvent(new Event("resize"));
    await act(async () => vi.advanceTimersByTime(SCAN_DELAY_MS));
    vi.useRealTimers();
    expect(badges()).toHaveLength(1);
    expect(received.nextElementSibling).toBe(badge);
    expect((badge as HTMLElement).style.marginTop).toBe("");
    expect(events).toHaveLength(1);
  });
});

describe("on and off", () => {
  beforeEach(() => {
    open("post-popup", "/p/DEMOPOST/");
    commentText("1004").textContent = "you idiot";
  });

  it("removes every badge when turned off, and does not count again when turned on", async () => {
    await start();
    await start(null);
    expect(badges()).toHaveLength(0);

    await start();
    expect(badges()).toHaveLength(1);
    expect(events).toHaveLength(1);
  });

  it("does not scan without rules", async () => {
    await scan();
    expect(badges()).toHaveLength(0);
    expect(events).toHaveLength(0);
  });

  it("checks again with new rules", async () => {
    await start();
    await start({ version: 2, items: [] });
    expect(badges()).toHaveLength(0);
  });
});

describe("page changes", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    open("post-popup", "/p/DEMOPOST/");
  });

  it("checks a comment that loads while scrolling", async () => {
    await start();
    expect(events).toHaveLength(0);

    await act(async () => {
      commentText("1006").textContent = "you idiot";
    });
    await act(() => vi.advanceTimersByTimeAsync(SCAN_DELAY_MS));
    expect(events).toHaveLength(1);
    expect(badges()).toHaveLength(1);
  });

  it("does not wake up for its own badges", async () => {
    commentText("1004").textContent = "you idiot";
    await start();
    expect(badges()).toHaveLength(1);
    await act(async () => {});
    expect(vi.getTimerCount()).toBe(0);
  });
});
