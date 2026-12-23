/**
 * AI mode (T22) in a real browser: the built extension with the stand-in model
 * (VITE_LOCAL_MODEL=fake: a rule match is sure, "maybe" is not sure) and the fake server's /analyze.
 */
import type { Page } from "@playwright/test";
import type { AnalyzeResponse } from "@besafe/shared";
import { getMessages } from "../src/ui/i18n/messages";
import { expect, test, type Extension } from "./extension";
import type { FakeServer } from "./fakeServer";
import { badges, ENGLISH_DM_LABELS, HARMFUL, instagramPage, openBadge, type Fixture, type PageOptions } from "./instagram";

const en = getMessages("en");
const COMMENT = 'Great photo, <a href="/demo_friend/">@demo_friend</a> look';
/** The fake model is not sure about it, and no rule matches it. */
const UNSURE = "maybe you should stop posting";

const finding: AnalyzeResponse = {
  detection: { category: "harassment", severity: "medium", explanation: "It tells someone to disappear.", matchedRuleIds: ["rule_12"] },
  guidance: { whatToDo: "You can mute this person.", resourceIds: [] },
  suggestedResponse: null,
  severeSexualOffense: false,
  confidence: 0.91,
};
const clean: AnalyzeResponse = { detection: null, guidance: null, suggestedResponse: null, severeSexualOffense: false, confidence: 0.9 };

async function turnOnAi(extension: Extension): Promise<void> {
  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toMatchObject({ status: "ready" });
  await extension.send({ type: "SET_AI_ENABLED", aiEnabled: true });
}

function open(extension: Extension, path: string, fixture: Fixture, replace: PageOptions["replace"]): Promise<Page> {
  return extension.openInstagram(path, instagramPage(fixture, { language: "en", replace }));
}

const analyzed = (server: FakeServer) => server.to("POST /analyze").map((request) => request.body);
const shadowHas = (page: Page, text: string) => expect(badges(page).first()).toContainText(text);

test.describe("AI mode", () => {
  test.beforeEach(async ({ extension }) => turnOnAi(extension));

  test("the browser is sure: a badge, and nothing goes to the server", async ({ extension, server }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, HARMFUL.en]]);
    await expect(badges(page)).toHaveCount(1);
    await extension.waitForSentRequests();
    expect(analyzed(server)).toEqual([]);
  });

  test("not sure: the server finds what the rules miss, and explains it", async ({ extension, server }) => {
    server.setAnalyzeAnswer({ verdict: finding });
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, UNSURE]]);
    await expect(badges(page)).toHaveCount(1);
    expect(analyzed(server)).toContainEqual({ source: "comment", text: UNSURE, languageHint: "en" });
    await openBadge(page);
    await shadowHas(page, en.ai.title);
    await shadowHas(page, "It tells someone to disappear. You can mute this person.");
    await expect.poll(() => server.to("POST /events").map((request) => request.body)).toContainEqual(
      expect.objectContaining({ source: "comment", matchedRuleIds: ["rule_12"] }),
    );
  });

  test("personal details are hidden before the text leaves the computer", async ({ extension, server }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, "maybe write me at dana@example.com"]]);
    await expect.poll(() => analyzed(server)).toContainEqual(
      { source: "comment", text: "maybe write me at [REDACTED]", languageHint: "en" },
    );
    expect(JSON.stringify(server.to("POST /analyze"))).not.toContain("dana@example.com");
    await page.close();
  });

  test("the server says it is fine: no badge", async ({ extension, server }) => {
    server.setAnalyzeAnswer({ verdict: clean });
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, `maybe ${HARMFUL.en}`]]);
    await expect.poll(() => analyzed(server).length).toBeGreaterThan(0);
    await extension.waitForSentRequests();
    await expect(badges(page)).toHaveCount(0);
  });

  test("the server is down: the rules decide", async ({ extension, server }) => {
    server.setAnalyzeAnswer({ status: 503 });
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, `maybe ${HARMFUL.en}`]]);
    await expect(badges(page)).toHaveCount(1);
    await openBadge(page);
    await expect(badges(page).locator(".popover__ai")).toHaveCount(0);
  });

  test("a severe sexual offense in a DM: an incident with the username, and a report with it", async ({ extension, server }) => {
    server.setAnalyzeAnswer({
      verdict: {
        ...finding,
        detection: { category: "grooming_signals", severity: "high", explanation: "It asks for secret photos.", matchedRuleIds: ["rule_12"] },
        guidance: { whatToDo: "Do not answer. Tell an adult you trust.", resourceIds: ["police"] },
        severeSexualOffense: true,
      },
    });
    const text = "maybe send me a photo, our secret";
    const page = await open(extension, "/direct/t/1/", "dm-thread", [["Hi, how are you?", text], ...ENGLISH_DM_LABELS]);
    await expect(badges(page)).toHaveCount(1);

    await expect.poll(() => server.to("POST /watchlist/incidents").map((request) => request.body)).toEqual([
      { source: "dm_incoming", text, languageHint: "en", eventId: expect.any(String), username: "demo_friend" },
    ]);

    await openBadge(page);
    await shadowHas(page, en.ai.stronglyRecommend);
    await badges(page).getByRole("button", { name: en.report.default }).click();
    await expect.poll(() => server.to("POST /reports").map((request) => request.body)).toEqual([
      expect.objectContaining({ source: "dm_incoming", username: "demo_friend" }),
    ]);
    const incident = server.to("POST /watchlist/incidents")[0]!.body as { eventId: string };
    expect(server.to("POST /reports")[0]!.body).toMatchObject({ eventId: incident.eventId });
  });

  test("AI mode off: back to the rules, and nothing goes to /analyze", async ({ extension, server }) => {
    await extension.send({ type: "SET_AI_ENABLED", aiEnabled: false });
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, `maybe ${HARMFUL.en}`]]);
    await expect(badges(page)).toHaveCount(1);
    await extension.waitForSentRequests();
    expect(analyzed(server)).toEqual([]);
  });
});
