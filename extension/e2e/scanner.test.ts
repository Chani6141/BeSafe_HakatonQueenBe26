/**
 * The scanner (T11) in a real browser: the built extension, Instagram addresses with the T10
 * fixtures as their pages, and the fake server. To watch it: `npm run test:e2e:show`.
 */
import type { Page } from "@playwright/test";
import type { RulesResponse } from "@besafe/shared";
import { NOTICE_TEXTS, OFF_REMINDER_TEXTS } from "../src/content/noticeTexts";
import { getMessages } from "../src/ui/i18n/messages";
import { expect, test, type Extension } from "./extension";
import { mockRules, type FakeServer } from "./fakeServer";
import {
  addComment,
  badges,
  EMPTY_DRAFT,
  ENGLISH_DM_LABELS,
  HARMFUL,
  instagramPage,
  openBadge,
  type Fixture,
  type PageOptions,
} from "./instagram";

const en = getMessages("en");
const he = getMessages("he");
const COMMENT = 'Great photo, <a href="/demo_friend/">@demo_friend</a> look';
/** Longer than OFF_REMINDER_DELAY_MS in contentScript.ts, so a reminder would be on the page. */
const AFTER_REMINDER_DELAY_MS = 4000;

async function turnOn(extension: Extension): Promise<void> {
  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toMatchObject({ status: "ready" });
}

function open(extension: Extension, path: string, fixture: Fixture, options: PageOptions): Promise<Page> {
  return extension.openInstagram(path, instagramPage(fixture, options));
}

/** The bodies of the events that the server accepted. */
const events = (server: FakeServer) =>
  server.to("POST /events").filter((request) => request.status === 204).map((request) => request.body);

test.describe("finding harmful text", () => {
  test.beforeEach(async ({ extension }) => turnOn(extension));

  test("a comment in a post: one badge between the username and the text", async ({ extension, server }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", { language: "en", replace: [[COMMENT, HARMFUL.en]] });

    await expect(badges(page)).toHaveCount(1);
    await expect(page.locator("[data-warnly-badge] + *")).toHaveText(HARMFUL.en);
    await expect(badges(page).getByRole("button", { name: en.severity.medium.badgeAria })).toBeVisible();
    await expect.poll(() => events(server)).toEqual([
      { eventId: expect.any(String), source: "comment", language: "en", matchedRuleIds: ["rule_12"] },
    ]);
  });

  test("a Hebrew comment: the explanation is in Hebrew, right to left", async ({ extension }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", { language: "he", replace: [[COMMENT, HARMFUL.he]] });

    await openBadge(page);
    await expect(page.getByText("התגובה כוללת עלבון אישי.")).toBeVisible();
    await expect(badges(page).locator(".warnly-root").first()).toHaveAttribute("dir", "rtl");
  });

  test("a caption in the feed", async ({ extension, server }) => {
    const page = await open(extension, "/", "feed", { language: "en", replace: [["Line one<br>line two", HARMFUL.en]] });

    await expect(badges(page)).toHaveCount(1);
    await expect.poll(() => events(server)).toEqual([expect.objectContaining({ source: "post" })]);
  });

  test("a caption in a post opened as a full page", async ({ extension }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-full-page", {
      language: "he",
      replace: [["Demo caption line one<br>line two", HARMFUL.he]],
    });
    await expect(badges(page)).toHaveCount(1);
  });

  for (const language of ["he", "en"] as const) {
    test(`a DM in the ${language === "he" ? "Hebrew" : "English"} interface: only the received message`, async ({
      extension,
      server,
    }) => {
      const page = await open(extension, "/direct/t/1/", "dm-thread", {
        language,
        replace: [
          ["Hi, how are you?", HARMFUL.en],
          ["This is my reply", HARMFUL.en],
          ...(language === "en" ? ENGLISH_DM_LABELS : []),
        ],
      });

      // The first message was received, the third was sent by the user: only the first gets a badge.
      await expect(badges(page)).toHaveCount(1);
      const received = page.locator('[role="article"]').first();
      await expect(received.locator("xpath=following-sibling::*[1]")).toHaveAttribute("data-warnly-badge", "");
      await expect.poll(() => events(server)).toEqual([expect.objectContaining({ source: "dm_incoming" })]);
    });
  }

  test("a narrow chat, like the small chat window: the badge goes under the message, and back when wide", async ({
    extension,
    server,
  }) => {
    const page = await open(extension, "/direct/t/1/", "dm-thread", {
      language: "he",
      replace: [["Hi, how are you?", HARMFUL.en]],
    });
    const received = page.locator('[role="article"]').first();
    const text = received.locator('div[dir="auto"]').first();
    await expect(badges(page)).toHaveCount(1);
    const wideTextWidth = (await text.boundingBox())!.width;

    await page.setViewportSize({ width: 360, height: 700 });
    await expect(received.locator("[data-warnly-badge]")).toHaveCount(1);
    // The bubble keeps the width of its text: nothing broke into a letter per line.
    expect((await text.boundingBox())!.width).toBeGreaterThanOrEqual(wideTextWidth - 1);

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(received.locator("xpath=following-sibling::*[1]")).toHaveAttribute("data-warnly-badge", "");
    await expect(badges(page)).toHaveCount(1);
    await expect.poll(() => events(server)).toHaveLength(1);
  });

  test("a comment that loads while scrolling is checked, and nothing is counted twice", async ({
    extension,
    server,
  }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", { language: "en", replace: [[COMMENT, HARMFUL.en]] });
    await expect.poll(() => events(server)).toHaveLength(1);

    await addComment(page, "9001", "another idiot");
    await expect(badges(page)).toHaveCount(2);
    await expect.poll(() => events(server)).toHaveLength(2);

    // Instagram closes and opens the comments: new elements, the same ids.
    await page.evaluate(() => {
      for (const list of document.querySelectorAll('a[href*="/c/"]')) {
        const block = list.closest("ul")!;
        block.replaceWith(block.cloneNode(true));
      }
    });
    await expect(badges(page)).toHaveCount(2);
    await extension.waitForSentRequests();
    expect(events(server)).toHaveLength(2);
  });

  test("a safe page gets no badge, and no text ever reaches the server", async ({ extension, server }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", { language: "en", replace: [[COMMENT, HARMFUL.en]] });
    await expect(badges(page)).toHaveCount(1);
    await extension.waitForSentRequests();

    for (const request of server.to("POST /events")) {
      expect(Object.keys(request.body as object).sort()).toEqual(["eventId", "language", "matchedRuleIds", "source"]);
      expect(JSON.stringify(request.body)).not.toContain("idiot");
    }
    expect(server.to("POST /reports")).toEqual([]);
  });
});

test.describe("reporting", () => {
  test.beforeEach(async ({ extension }) => turnOn(extension));

  test("Report sends the text once, with the eventId of the badge", async ({ extension, server }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", { language: "en", replace: [[COMMENT, HARMFUL.en]] });
    await expect.poll(() => events(server)).toHaveLength(1);

    await openBadge(page);
    await page.getByRole("button", { name: en.report.default }).click();
    await expect(page.getByText(en.snackbar.success)).toBeVisible();
    await expect(page.getByRole("button", { name: en.report.alreadyReported })).toBeVisible();

    const [report] = server.to("POST /reports");
    expect(report?.status).toBe(200);
    expect(report?.body).toMatchObject({
      eventId: (events(server)[0] as { eventId: string }).eventId,
      source: "comment",
      text: HARMFUL.en,
      matchedRuleIds: ["rule_12"],
    });
    // Only an AI finding of grooming signals or unwanted sexual content (confidence 0.75+, not a
    // draft) carries the author's username; the rules never do (Eden, 23 Dec 2026).
    expect(report?.body).not.toHaveProperty("username");
  });

  test("a failed report says so, and Try again sends the same report", async ({ extension, server }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", { language: "he", replace: [[COMMENT, HARMFUL.he]] });
    server.setMode("POST /reports", "error");

    await openBadge(page);
    await page.getByRole("button", { name: he.report.default }).click();
    await expect(page.getByText(he.snackbar.error)).toBeVisible();

    server.setMode("POST /reports", "ok");
    await page.getByRole("button", { name: he.snackbar.tryAgain }).click();
    await expect(page.getByText(he.snackbar.success)).toBeVisible();
    const [first, retry] = server.to("POST /reports");
    expect(retry?.status).toBe(200);
    expect(retry?.body).toEqual(first?.body);
  });
});

test.describe("the DM draft", () => {
  test.beforeEach(async ({ extension }) => turnOn(extension));

  test("is checked after typing stops, and the warning never changes the box", async ({ extension, server }) => {
    const page = await open(extension, "/direct/t/1/", "dm-thread", { language: "en", replace: [EMPTY_DRAFT] });
    const box = page.getByRole("textbox");
    await box.click();

    // Typing: no warning and no event yet.
    await page.keyboard.type("you are an idio", { delay: 150 });
    await expect(page.getByText("I disagree with what you wrote.")).toBeHidden();
    await page.keyboard.type("t");

    await expect(page.getByText("I disagree with what you wrote.")).toBeVisible();
    await expect.poll(() => events(server)).toEqual([expect.objectContaining({ source: "dm_draft" })]);

    await page.getByRole("button", { name: en.composer.copy }).first().click();
    await expect(page.getByText(en.composer.copied)).toBeVisible();
    await expect(box).toHaveText(HARMFUL.en);
  });

  test("the warning goes away when the text is fixed", async ({ extension }) => {
    const page = await open(extension, "/direct/t/1/", "dm-thread", { language: "he", replace: [EMPTY_DRAFT] });
    await page.getByRole("textbox").click();
    await page.keyboard.type(HARMFUL.he);
    await expect(page.getByText("אני לא מסכימה עם מה שכתבת.")).toBeVisible();

    await page.keyboard.press("Control+A");
    await page.keyboard.type("את מקסימה");
    await expect(page.getByText("אני לא מסכימה עם מה שכתבת.")).toBeHidden();
  });
});

test.describe("on, off and the rules", () => {
  test("off: the badges go away and nothing is checked or sent, on: it works again", async ({ extension, server }) => {
    await turnOn(extension);
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", { language: "en", replace: [[COMMENT, HARMFUL.en]] });
    await expect(badges(page)).toHaveCount(1);

    await extension.send({ type: "SET_ENABLED", enabled: false });
    await expect(badges(page)).toHaveCount(0);
    const before = server.requests.length;
    await addComment(page, "9002", "another idiot");
    await extension.waitForSentRequests();
    await expect(badges(page)).toHaveCount(0);
    expect(server.requests.length).toBe(before);

    await turnOn(extension);
    await expect(badges(page)).toHaveCount(2);
  });

  test("new rules work at once, without refreshing the page", async ({ extension, server }) => {
    await turnOn(extension);
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", {
      language: "en",
      replace: [[COMMENT, "what a stupid idea"]],
    });
    await expect(badges(page)).toHaveCount(0);

    const rules: RulesResponse = mockRules();
    rules.rulesVersion += 1;
    rules.items[0]!.patternsByLanguage.en.push("stupid");
    server.setRules(rules);
    await extension.send({ type: "REFRESH_RULES" });
    await expect(badges(page)).toHaveCount(1);
  });

  for (const language of ["he", "en"] as const) {
    test(`off since before (${language}): one reminder for all the tabs, and its button turns protection on`, async ({
      extension,
    }) => {
      const texts = OFF_REMINDER_TEXTS[language];
      const options: PageOptions = { language, replace: [[COMMENT, HARMFUL[language]]] };
      const page = await open(extension, "/p/DEMOPOST/", "post-popup", options);
      await expect(page.getByText(texts.title)).toBeVisible();
      await expect(badges(page)).toHaveCount(0);

      const second = await open(extension, "/p/DEMOPOST/", "post-popup", options);
      await second.waitForTimeout(AFTER_REMINDER_DELAY_MS);
      await expect(second.getByText(texts.title)).toBeHidden();

      await page.getByRole("button", { name: texts.action }).click();
      await expect(page.getByText(texts.title)).toBeHidden();
      await expect(badges(page)).toHaveCount(1);
      await expect(badges(second)).toHaveCount(1);
    });
  }

  test("turned off by the user: no reminder, also in a new tab", async ({ extension }) => {
    await turnOn(extension);
    const options: PageOptions = { language: "he", replace: [[COMMENT, HARMFUL.he]] };
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", options);
    await extension.send({ type: "SET_ENABLED", enabled: false });
    const second = await open(extension, "/p/DEMOPOST/", "post-popup", options);
    await second.waitForTimeout(AFTER_REMINDER_DELAY_MS);
    await expect(page.getByText(OFF_REMINDER_TEXTS.he.title)).toBeHidden();
    await expect(second.getByText(OFF_REMINDER_TEXTS.he.title)).toBeHidden();
  });

  for (const language of ["he", "en"] as const) {
    test(`no rules (${language}): a notice with a retry, and Instagram keeps working`, async ({ extension, server }) => {
      await server.stop();
      await extension.send({ type: "SET_ENABLED", enabled: true });
      const page = await open(extension, "/p/DEMOPOST/", "post-popup", {
        language,
        replace: [[COMMENT, HARMFUL[language]]],
      });
      await expect(page.getByText(NOTICE_TEXTS[language].title)).toBeVisible();
      await expect(badges(page)).toHaveCount(0);

      await server.start();
      await page.getByRole("button", { name: NOTICE_TEXTS[language].action }).click();
      await expect(page.getByText(NOTICE_TEXTS[language].title)).toBeHidden();
      await expect(badges(page)).toHaveCount(1);
    });
  }
});
