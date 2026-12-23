/**
 * AI mode (T22) in a real browser: the built extension and the fake server's /analyze.
 * With Warnly AI on, the server's answer alone decides the badge. With no answer (an error, or
 * confidence 0, the server's own rules fallback) the page uses its rules, as with AI off.
 */
import type { Page } from "@playwright/test";
import type { AnalyzeResponse } from "@besafe/shared";
import { getMessages } from "../src/ui/i18n/messages";
import { expect, test, type Extension } from "./extension";
import { WATCHLIST_TOKEN, type FakeServer } from "./fakeServer";
import { badges, EMPTY_DRAFT, ENGLISH_DM_LABELS, HARMFUL, instagramPage, openBadge, type Fixture, type PageOptions } from "./instagram";

const en = getMessages("en");
const COMMENT = 'Great photo, <a href="/demo_friend/">@demo_friend</a> look';
/** No rule matches it: only the AI can find it. */
const UNRULED = "nobody would miss you if you stopped posting";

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

  test("the server finds what the rules miss, and the popover shows its words", async ({ extension, server }) => {
    server.setAnalyzeAnswerFor(UNRULED, { verdict: finding });
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, UNRULED]]);
    await expect(badges(page)).toHaveCount(1);
    expect(analyzed(server)).toContainEqual({ source: "comment", text: UNRULED, languageHint: "en" });
    await openBadge(page);
    await expect(badges(page).locator(".ai--ready")).toHaveCount(1);
    await shadowHas(page, en.ai.title);
    await shadowHas(page, "It tells someone to disappear.");
    await shadowHas(page, "You can mute this person.");
    await expect.poll(() => server.to("POST /events").map((request) => request.body)).toContainEqual(
      expect.objectContaining({ source: "comment", matchedRuleIds: ["rule_12"] }),
    );
  });

  test("personal details are hidden before the text leaves the computer", async ({ extension, server }) => {
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, "write me at dana@example.com"]]);
    await expect.poll(() => analyzed(server)).toContainEqual(
      { source: "comment", text: "write me at [REDACTED]", languageHint: "en" },
    );
    expect(JSON.stringify(server.to("POST /analyze"))).not.toContain("dana@example.com");
    await page.close();
  });

  test("the server says it is fine: no badge, even where a rule matches", async ({ extension, server }) => {
    server.setAnalyzeAnswer({ verdict: clean });
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, HARMFUL.en]]);
    await expect.poll(() => analyzed(server)).toContainEqual({ source: "comment", text: HARMFUL.en, languageHint: "en" });
    await extension.waitForSentRequests();
    await expect(badges(page)).toHaveCount(0);
  });

  for (const [name, answer] of [
    ["the server is down (503)", { status: 503 }],
    ["the server has no /analyze (404)", { status: 404 }],
    ["confidence 0, the server's own rules fallback", { verdict: { ...finding, confidence: 0 } }],
  ] as const) {
    test(`${name}: the rules decide, with no AI block`, async ({ extension, server }) => {
      server.setAnalyzeAnswer(answer);
      const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, HARMFUL.en]]);
      await expect(badges(page)).toHaveCount(1);
      expect(analyzed(server).length).toBeGreaterThan(0);
      await openBadge(page);
      await expect(badges(page).locator(".ai")).toHaveCount(0);
    });
  }

  test("a draft goes to the server too, after a pause", async ({ extension, server }) => {
    const page = await open(extension, "/direct/t/1/", "dm-thread", [EMPTY_DRAFT]);
    await page.getByRole("textbox").click();
    await page.keyboard.type("hello there");
    await expect.poll(() => analyzed(server)).toContainEqual({ source: "dm_draft", text: "hello there", languageHint: "en" });
  });

  test("grooming signals in a DM at confidence 0.91: an incident with the username, and a report with it", async ({ extension, server }) => {
    const text = "send me a photo, our secret";
    server.setAnalyzeAnswerFor(text, {
      verdict: {
        ...finding,
        detection: { category: "grooming_signals", severity: "high", explanation: "It asks for secret photos.", matchedRuleIds: ["rule_12"] },
        guidance: { whatToDo: "Do not answer. Tell an adult you trust.", resourceIds: ["police"] },
      },
    });
    const page = await open(extension, "/direct/t/1/", "dm-thread", [["Hi, how are you?", text], ...ENGLISH_DM_LABELS]);
    await expect(badges(page)).toHaveCount(1);

    await expect.poll(() => server.to("POST /watchlist/incidents").map((request) => request.body)).toEqual([
      { source: "dm_incoming", text, languageHint: "en", eventId: expect.any(String), username: "demo_friend" },
    ]);

    await openBadge(page);
    await shadowHas(page, en.ai.stronglyRecommend);
    await shadowHas(page, en.ai.privacyNoteWithUsername);
    await badges(page).getByRole("button", { name: en.report.default }).click();
    await expect.poll(() => server.to("POST /reports").map((request) => request.body)).toEqual([
      expect.objectContaining({ source: "dm_incoming", username: "demo_friend" }),
    ]);
    const [sentIncident] = server.to("POST /watchlist/incidents");
    const incident = sentIncident!.body as { eventId: string };
    expect(server.to("POST /reports")[0]!.body).toMatchObject({ eventId: incident.eventId });
    // Only with the watchlist token, and after the server got the detection's event (it accepts no
    // incident for an unknown event).
    expect(sentIncident!.headers.authorization).toBe(`Bearer ${WATCHLIST_TOKEN}`);
    expect(sentIncident!.status).toBe(204);
    const event = server.requests.findIndex(
      (request) => request.path === "/events" && (request.body as { eventId?: string }).eventId === incident.eventId,
    );
    expect(event).toBeGreaterThanOrEqual(0);
    expect(server.requests[event]!.status).toBe(204);
    expect(event).toBeLessThan(server.requests.indexOf(sentIncident!));
    // No other route gets the token.
    expect(server.requests.filter((request) => request !== sentIncident && request.headers.authorization)).toEqual([]);
  });

  test("harassment in a DM at high confidence: no incident, and the report has no username", async ({ extension, server }) => {
    const text = "nobody likes you, just leave";
    server.setAnalyzeAnswerFor(text, {
      verdict: { ...finding, detection: { ...finding.detection!, severity: "high" }, confidence: 0.97 },
    });
    const page = await open(extension, "/direct/t/1/", "dm-thread", [["Hi, how are you?", text], ...ENGLISH_DM_LABELS]);
    await expect(badges(page)).toHaveCount(1);
    await openBadge(page);
    await shadowHas(page, en.popover.privacyNote);
    await expect(badges(page).first()).not.toContainText(en.ai.stronglyRecommend);
    await badges(page).getByRole("button", { name: en.report.default }).click();
    await expect.poll(() => server.to("POST /reports").length).toBe(1);
    expect(server.to("POST /reports")[0]!.body).toMatchObject({ source: "dm_incoming" });
    expect(server.to("POST /reports")[0]!.body).not.toHaveProperty("username");
    expect(server.to("POST /watchlist/incidents")).toEqual([]);
  });

  test("an ordinary finding: the report has no username, and no incident is sent", async ({ extension, server }) => {
    server.setAnalyzeAnswerFor(UNRULED, { verdict: finding });
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, UNRULED]]);
    await expect(badges(page)).toHaveCount(1);
    await openBadge(page);
    await shadowHas(page, en.popover.privacyNote);
    await badges(page).getByRole("button", { name: en.report.default }).click();
    await expect.poll(() => server.to("POST /reports").length).toBe(1);
    expect(server.to("POST /reports")[0]!.body).not.toHaveProperty("username");
    expect(server.to("POST /watchlist/incidents")).toEqual([]);
  });

  test("AI mode off: back to the rules, and nothing goes to /analyze", async ({ extension, server }) => {
    await extension.send({ type: "SET_AI_ENABLED", aiEnabled: false });
    const page = await open(extension, "/p/DEMOPOST/", "post-popup", [[COMMENT, HARMFUL.en]]);
    await expect(badges(page)).toHaveCount(1);
    await extension.waitForSentRequests();
    expect(analyzed(server)).toEqual([]);
  });
});
