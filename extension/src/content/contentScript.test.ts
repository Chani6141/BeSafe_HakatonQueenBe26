import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import type { Rule } from "@besafe/shared";
import type { BackgroundMessage, RulesState } from "../messages";
import { OFF_REMINDER_DELAY_MS, startContentScript, type Runtime } from "./contentScript";
import { NOTICE_TEXTS, OFF_REMINDER_TEXTS } from "./noticeTexts";

const resets = vi.hoisted(() => ({ count: 0 }));
vi.mock("./analysis", async (original) => {
  const real = await original<typeof import("./analysis")>();
  return {
    ...real,
    createAnalyzer: (...args: Parameters<typeof real.createAnalyzer>) => {
      const analyzer = real.createAnalyzer(...args);
      return { ...analyzer, reset: () => (resets.count++, analyzer.reset()) };
    },
  };
});

const INSULT: Rule = {
  ruleId: "insult",
  category: "harassment",
  severity: "medium",
  patternsByLanguage: { he: ["מטומטם"], en: ["idiot"] },
  explanationsByLanguage: { he: "עלבון", en: "An insult" },
  alternativesByLanguage: { he: [], en: [] },
};
const READY: RulesState = { status: "ready", rulesVersion: 1, rules: [INSULT] };

/**
 * A service worker in memory: answers GET_RULES with `state`, OFF_REMINDER with `remind`, and
 * records every message.
 */
function fakeRuntime(initial: RulesState, remind = false) {
  let state = initial;
  let listener: (state: RulesState) => void = () => {};
  const sent: BackgroundMessage[] = [];
  const runtime: Runtime = {
    send: (async (message: BackgroundMessage) => {
      sent.push(message);
      switch (message.type) {
        case "GET_RULES":
          return state;
        case "SEND_REPORT":
          return { ok: true };
        case "OFF_REMINDER":
          return remind;
        default:
          return null;
      }
    }) as Runtime["send"],
    onRulesChanged: (next) => {
      listener = next;
    },
  };
  return {
    runtime,
    sent,
    of: (type: BackgroundMessage["type"]) => sent.filter((message) => message.type === type),
    setState: (next: RulesState) => {
      state = next;
    },
    /** The service worker tells the tab, like tellInstagramTabs. */
    tell: (next: RulesState) => act(async () => listener(next)),
  };
}

async function open(state: RulesState, remind = false) {
  document.body.innerHTML = readFileSync(path.join("test", "fixtures", "post-popup.html"), "utf8");
  document.querySelector('a[href*="/c/1004/"]')!.closest("li")!.querySelector('span[dir="auto"]')!.textContent =
    "you idiot";
  const worker = fakeRuntime(state, remind);
  const script = startContentScript({ doc: document, getPath: () => "/p/DEMOPOST/", runtime: worker.runtime });
  await act(() => script.ready);
  return worker;
}

const badges = () => document.querySelectorAll("[data-warnly-badge]");
const notice = () => document.querySelector("[data-warnly-notice]")?.shadowRoot ?? null;
const reminder = () => document.querySelector("[data-warnly-off-reminder]")?.shadowRoot ?? null;
/** Waits like Instagram's page does before the reminder, then lets the answer arrive. */
const afterTheWait = () => act(async () => void (await vi.advanceTimersByTimeAsync(OFF_REMINDER_DELAY_MS)));

afterEach(async () => {
  // Turn everything off, so no observer or badge stays for the next test.
  await act(async () => {
    document.body.innerHTML = "";
  });
  document.documentElement.lang = "";
});

it("asks for the rules, scans with them, and counts what it found", async () => {
  const worker = await open(READY);
  expect(worker.of("GET_RULES")).toHaveLength(1);
  expect(badges()).toHaveLength(1);
  expect(worker.of("MATCH_EVENT")).toEqual([
    { type: "MATCH_EVENT", event: expect.objectContaining({ source: "comment", matchedRuleIds: ["insult"] }) },
  ]);
  await worker.tell({ status: "off" });
});

it("sends no text, except in a report", async () => {
  const worker = await open(READY);
  const withText = worker.sent.filter((message) => JSON.stringify(message).includes("idiot"));
  expect(withText).toEqual([]);
  await worker.tell({ status: "off" });
});

it("forgets Warnly AI answers every time the rules or the on/off state change", async () => {
  const worker = await open(READY);
  const before = resets.count;
  await worker.tell({ status: "off" });
  await worker.tell(READY);
  expect(resets.count).toBe(before + 2);
  await worker.tell({ status: "off" });
});

it("sends no ANALYZE while scanning", async () => {
  const worker = await open(READY);
  expect(worker.of("ANALYZE")).toHaveLength(0);
  await worker.tell({ status: "off" });
});

it("does nothing while the extension is off", async () => {
  const worker = await open({ status: "off" });
  expect(badges()).toHaveLength(0);
  expect(notice()).toBeNull();
  expect(worker.of("MATCH_EVENT")).toHaveLength(0);
});

it("starts and stops when the user turns it on and off, without a page refresh", async () => {
  const worker = await open({ status: "off" });
  await worker.tell(READY);
  expect(badges()).toHaveLength(1);

  await worker.tell({ status: "off" });
  expect(badges()).toHaveLength(0);

  await worker.tell(READY);
  expect(badges()).toHaveLength(1);
  // Already counted before it was turned off.
  expect(worker.of("MATCH_EVENT")).toHaveLength(1);
  await worker.tell({ status: "off" });
});

it("checks again when new rules arrive", async () => {
  const worker = await open(READY);
  await worker.tell({ status: "ready", rulesVersion: 2, rules: [] });
  expect(badges()).toHaveLength(0);
  await worker.tell({ status: "off" });
});

it("does not let a late first answer undo a newer state", async () => {
  document.body.innerHTML = "";
  let answer: (state: RulesState) => void = () => {};
  let listener: (state: RulesState) => void = () => {};
  const script = startContentScript({
    doc: document,
    getPath: () => "/",
    runtime: {
      send: (() => new Promise((resolve) => (answer = resolve))) as Runtime["send"],
      onRulesChanged: (next) => (listener = next),
    },
  });
  listener({ status: "unavailable" });
  answer({ status: "off" });
  await script.ready;
  expect(notice()).not.toBeNull();
});

describe("no rules", () => {
  it("shows a notice in the language of Instagram, and scans nothing", async () => {
    document.documentElement.lang = "he";
    const worker = await open({ status: "unavailable" });
    expect(badges()).toHaveLength(0);
    expect(notice()!.querySelector(".notice")!.getAttribute("dir")).toBe("rtl");
    expect(notice()!.textContent).toContain(NOTICE_TEXTS.he.title);
    expect(notice()!.textContent).toContain(NOTICE_TEXTS.he.action);
    expect(worker.of("MATCH_EVENT")).toHaveLength(0);
  });

  it("speaks English on an English Instagram", async () => {
    document.documentElement.lang = "en";
    await open({ status: "unavailable" });
    expect(notice()!.querySelector(".notice")!.getAttribute("dir")).toBe("ltr");
    expect(notice()!.textContent).toContain(NOTICE_TEXTS.en.title);
  });

  it("starts scanning after a retry that worked, and the notice goes away", async () => {
    const worker = await open({ status: "unavailable" });
    worker.setState(READY);
    await act(async () => notice()!.querySelector<HTMLButtonElement>("[data-action]")!.click());
    await act(async () => {});
    expect(worker.of("REFRESH_RULES")).toHaveLength(1);
    expect(notice()).toBeNull();
    expect(badges()).toHaveLength(1);
    await worker.tell({ status: "off" });
  });

  it("keeps the notice when the retry did not work", async () => {
    const worker = await open({ status: "unavailable" });
    await act(async () => notice()!.querySelector<HTMLButtonElement>("[data-action]")!.click());
    await act(async () => {});
    expect(worker.of("REFRESH_RULES")).toHaveLength(1);
    expect(notice()).not.toBeNull();
  });

  it("can be closed, and does not come back on this page", async () => {
    const worker = await open({ status: "unavailable" });
    await act(async () => notice()!.querySelector<HTMLButtonElement>("[data-close]")!.click());
    expect(notice()).toBeNull();
    await worker.tell({ status: "unavailable" });
    expect(notice()).toBeNull();
  });

  it("goes away when the extension is turned off", async () => {
    const worker = await open({ status: "unavailable" });
    await worker.tell({ status: "off" });
    expect(notice()).toBeNull();
  });
});

describe("off reminder", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("opened while off: reminds once the page is built, in the language of Instagram", async () => {
    document.documentElement.lang = "he";
    const worker = await open({ status: "off" }, true);
    expect(reminder()).toBeNull();
    await afterTheWait();
    expect(worker.of("OFF_REMINDER")).toHaveLength(1);
    expect(reminder()!.querySelector(".notice")!.getAttribute("dir")).toBe("rtl");
    expect(reminder()!.textContent).toContain(OFF_REMINDER_TEXTS.he.title);
    expect(reminder()!.textContent).toContain(OFF_REMINDER_TEXTS.he.close);
    expect(badges()).toHaveLength(0);
  });

  it("speaks English on an English Instagram", async () => {
    document.documentElement.lang = "en";
    await open({ status: "off" }, true);
    await afterTheWait();
    expect(reminder()!.querySelector(".notice")!.getAttribute("dir")).toBe("ltr");
    expect(reminder()!.textContent).toContain(OFF_REMINDER_TEXTS.en.action);
  });

  it("not when the service worker says no (already shown, or she turned it off)", async () => {
    await open({ status: "off" }, false);
    await afterTheWait();
    expect(reminder()).toBeNull();
  });

  it('"Turn on protection" turns it on and starts scanning, and the reminder goes away', async () => {
    const worker = await open({ status: "off" }, true);
    await afterTheWait();
    worker.setState(READY);
    await act(async () => reminder()!.querySelector<HTMLButtonElement>("[data-action]")!.click());
    await act(async () => {});
    expect(worker.of("SET_ENABLED")).toEqual([{ type: "SET_ENABLED", enabled: true }]);
    expect(reminder()).toBeNull();
    expect(badges()).toHaveLength(1);
    await worker.tell({ status: "off" });
    expect(reminder()).toBeNull();
  });

  it('"Not now" closes it', async () => {
    await open({ status: "off" }, true);
    await afterTheWait();
    await act(async () => reminder()!.querySelector<HTMLButtonElement>("[data-close]")!.click());
    expect(reminder()).toBeNull();
  });

  it("never when she turns it off on this page", async () => {
    const worker = await open(READY, true);
    await worker.tell({ status: "off" });
    await afterTheWait();
    expect(worker.of("OFF_REMINDER")).toHaveLength(0);
    expect(reminder()).toBeNull();
  });

  it("not when she turned it on during the wait", async () => {
    const worker = await open({ status: "off" }, true);
    await worker.tell(READY);
    await afterTheWait();
    expect(worker.of("OFF_REMINDER")).toHaveLength(0);
    expect(reminder()).toBeNull();
    await worker.tell({ status: "off" });
  });
});

it("keeps the page working when the service worker cannot be reached", async () => {
  document.body.innerHTML = "<main></main>";
  const script = startContentScript({
    doc: document,
    getPath: () => "/",
    runtime: {
      send: (async () => {
        throw new Error("Extension context invalidated.");
      }) as Runtime["send"],
      onRulesChanged: () => {},
    },
  });
  await expect(script.ready).resolves.toBeUndefined();
  expect(badges()).toHaveLength(0);
});
