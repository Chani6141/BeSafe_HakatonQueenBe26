/** The "Warnly AI" switch in the popup (T22), in the built extension. */
import type { Page } from "@playwright/test";
import { TEXTS } from "../src/popup/texts";
import { expect, test } from "./extension";
import { mockAnalysis, mockCleanAnalysis, WATCHLIST_TOKEN } from "./fakeServer";

async function turnOnProtection(popup: Page): Promise<void> {
  const enabled = popup.locator("#enabled-switch");
  await expect(enabled).toBeEnabled();
  if ((await enabled.getAttribute("aria-checked")) === "true") return;
  await enabled.click();
  await expect(enabled).toHaveAttribute("aria-checked", "true");
}

// Turning it on, the saved choice and the /analyze request body are in rules.test.ts (Maayan, PR #32).
test.describe("in English", () => {
  test.use({ language: "en-US" });
  const texts = TEXTS.en;

  test("is greyed out with a hint while protection is off, and says what it sends", async ({ extension, server }) => {
    const popup = await extension.openPopup();
    const ai = popup.locator("#ai-switch");
    await expect(ai).toHaveRole("switch");
    await expect(ai).toHaveAccessibleName(texts.aiSwitchLabel);
    await expect(popup.locator("#ai-privacy")).toHaveText(texts.aiPrivacyLine);
    await expect(popup.locator("#ai-description")).toHaveText(texts.aiDescription);

    // Protection starts off, so the AI switch cannot be pressed, and the hint says why.
    await expect(ai).toBeDisabled();
    await expect(popup.locator("#ai-hint")).toBeVisible();
    await expect(popup.locator("#ai-hint")).toHaveText(texts.aiNeedsProtection);

    await turnOnProtection(popup);
    await expect(ai).toBeEnabled();
    await expect(popup.locator("#ai-hint")).toBeHidden();

    // Pressing the switch alone sends no text anywhere.
    await ai.click();
    await expect(ai).toHaveAttribute("aria-checked", "true");
    await extension.waitForSentRequests();
    expect(server.to("POST /analyze")).toEqual([]);
    expect(server.to("POST /watchlist/incidents")).toEqual([]);
  });

  test("works with the keyboard", async ({ extension }) => {
    const popup = await extension.openPopup();
    await turnOnProtection(popup);
    const ai = popup.locator("#ai-switch");
    await ai.focus();
    await popup.keyboard.press("Space");
    await expect(ai).toHaveAttribute("aria-checked", "true");
    await expect(ai).toBeFocused();
  });

  test("the privacy screen explains AI mode", async ({ extension }) => {
    const popup = await extension.openPopup();
    await popup.locator("#open-privacy").click();
    await expect(popup.locator("#privacy-text")).toContainText("every new text on Instagram");
    await expect(popup.locator("#privacy-text")).toContainText("unless Warnly AI is on");
  });
});

test.describe("in Hebrew", () => {
  test.use({ language: "he" });
  const texts = TEXTS.he;

  test("shows the Hebrew texts", async ({ extension }) => {
    const popup = await extension.openPopup();
    await expect(popup.locator("#ai-privacy")).toHaveText(texts.aiPrivacyLine);
    await expect(popup.locator("#ai-hint")).toHaveText(texts.aiNeedsProtection);
    // The product name stays left to right inside the Hebrew card.
    await expect(popup.locator("#ai-title")).toHaveText("Warnly AI");
  });
});

// The fake server's new routes, without a browser.
test.describe("the fake server in AI mode", () => {
  const analyze = { source: "comment", text: "you are so stupid", languageHint: "en" };
  const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  const withToken = { Authorization: `Bearer ${WATCHLIST_TOKEN}` };

  test("POST /analyze answers what the test set, and records the request", async ({ server }) => {
    let response = await post(`${server.url}/analyze`, analyze);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(mockCleanAnalysis());

    server.setAnalyzeAnswer({ verdict: mockAnalysis() });
    response = await post(`${server.url}/analyze`, analyze);
    expect(await response.json()).toEqual(mockAnalysis());

    server.setAnalyzeAnswer({ status: 503 });
    expect((await post(`${server.url}/analyze`, analyze)).status).toBe(503);

    server.setAnalyzeAnswer({ verdict: mockCleanAnalysis(), delayMs: 300 });
    const started = Date.now();
    expect((await post(`${server.url}/analyze`, analyze)).status).toBe(200);
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);

    expect((await post(`${server.url}/analyze`, { ...analyze, text: "" })).status).toBe(400);
    expect(server.to("POST /analyze").map((request) => request.status)).toEqual([200, 200, 503, 200, 400]);
    expect(server.to("POST /analyze")[0]?.body).toEqual(analyze);
  });

  test("POST /watchlist/incidents answers 204, 401 without the token, and 400 without a username or for a draft", async ({ server }) => {
    const incident = { ...analyze, source: "dm_incoming", eventId: "evt_1", username: "demo_suspect" };
    const url = `${server.url}/watchlist/incidents`;
    expect((await post(url, incident, withToken)).status).toBe(204);
    expect((await post(url, incident)).status).toBe(401);
    expect((await post(url, { ...incident, username: undefined }, withToken)).status).toBe(400);
    expect((await post(url, { ...incident, source: "dm_draft" }, withToken)).status).toBe(400);
    expect(server.to("POST /watchlist/incidents")[0]?.body).toEqual(incident);
  });

  test("a verdict that breaks the contract cannot be set", ({ server }) => {
    expect(() => server.setAnalyzeAnswer({ verdict: { ...mockCleanAnalysis(), severeSexualOffense: true } })).toThrow();
  });
});
