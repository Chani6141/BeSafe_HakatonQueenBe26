/** The "Warnly AI" switch in the popup (T22), in the built extension. */
import type { Page } from "@playwright/test";
import { TEXTS } from "../src/popup/texts";
import { expect, test } from "./extension";
import { mockAnalysis, mockCleanAnalysis } from "./fakeServer";

async function turnOnProtection(popup: Page): Promise<void> {
  const enabled = popup.locator("#enabled-switch");
  await expect(enabled).toBeEnabled();
  if ((await enabled.getAttribute("aria-checked")) === "true") return;
  await enabled.click();
  await expect(enabled).toHaveAttribute("aria-checked", "true");
}

test.describe("in English", () => {
  test.use({ language: "en-US" });
  const texts = TEXTS.en;

  test("is off by default, works only with protection on, and is saved", async ({ extension, server }) => {
    const popup = await extension.openPopup();
    const ai = popup.locator("#ai-switch");
    await expect(ai).toHaveRole("switch");
    await expect(ai).toHaveAccessibleName(texts.aiSwitchLabel);
    await expect(popup.locator("#ai-privacy")).toHaveText(texts.aiPrivacy);

    // Protection starts off, so the AI switch is greyed and cannot be pressed.
    await expect(ai).toBeDisabled();
    await expect(ai).toHaveAttribute("aria-checked", "false");
    await expect(popup.locator("#ai-subtitle")).toHaveText(texts.aiUnavailable);

    await turnOnProtection(popup);
    await expect(ai).toBeEnabled();
    await expect(ai).toHaveAttribute("aria-checked", "false");
    await expect(popup.locator("#ai-subtitle")).toHaveText(texts.aiSubtitle);

    await ai.click();
    await expect(ai).toHaveAttribute("aria-checked", "true");
    expect((await extension.send({ type: "GET_STATUS" })).aiEnabled).toBe(true);

    // Saved: a new popup shows it on.
    await popup.close();
    const again = await extension.openPopup();
    await expect(again.locator("#ai-switch")).toHaveAttribute("aria-checked", "true");

    // Protection off greys it out, and turning protection on brings it back as it was.
    await again.locator("#enabled-switch").click();
    await expect(again.locator("#ai-switch")).toBeDisabled();
    await expect(again.locator("#ai-switch")).toHaveAttribute("aria-checked", "false");
    await again.locator("#enabled-switch").click();
    await expect(again.locator("#ai-switch")).toHaveAttribute("aria-checked", "true");

    await again.locator("#ai-switch").click();
    await expect(again.locator("#ai-switch")).toHaveAttribute("aria-checked", "false");
    expect((await extension.send({ type: "GET_STATUS" })).aiEnabled).toBe(false);

    // Pressing the switch alone sends no text anywhere.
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
    await expect(popup.locator("#privacy-text")).toContainText("When Warnly AI is on");
  });
});

test.describe("in Hebrew", () => {
  test.use({ language: "he" });
  const texts = TEXTS.he;

  test("shows the Hebrew texts", async ({ extension }) => {
    const popup = await extension.openPopup();
    await expect(popup.locator("#ai-subtitle")).toHaveText(texts.aiUnavailable);
    await expect(popup.locator("#ai-privacy")).toHaveText(texts.aiPrivacy);
    await turnOnProtection(popup);
    await expect(popup.locator("#ai-subtitle")).toHaveText(texts.aiSubtitle);
    // The product name stays left to right inside the Hebrew card.
    await expect(popup.locator("#ai-title")).toHaveText("Warnly AI");
  });
});

// The fake server's new routes, without a browser.
test.describe("the fake server in AI mode", () => {
  const analyze = { source: "comment", text: "you are so stupid", languageHint: "en" };
  const post = (url: string, body: unknown) =>
    fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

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

  test("POST /watchlist/incidents answers 204, and 400 without a username or for a draft", async ({ server }) => {
    const incident = { ...analyze, source: "dm_incoming", eventId: "evt_1", username: "demo_suspect" };
    expect((await post(`${server.url}/watchlist/incidents`, incident)).status).toBe(204);
    expect((await post(`${server.url}/watchlist/incidents`, { ...incident, username: undefined })).status).toBe(400);
    expect((await post(`${server.url}/watchlist/incidents`, { ...incident, source: "dm_draft" })).status).toBe(400);
    expect(server.to("POST /watchlist/incidents")[0]?.body).toEqual(incident);
  });

  test("a verdict that breaks the contract cannot be set", ({ server }) => {
    expect(() => server.setAnalyzeAnswer({ verdict: { ...mockCleanAnalysis(), severeSexualOffense: true } })).toThrow();
  });
});
