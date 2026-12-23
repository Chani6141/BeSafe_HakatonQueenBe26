import { expect, test } from "./extension";
import { mockEvent, mockRules } from "./fakeServer";

const RULES = mockRules();
const NEW_RULES = {
  rulesVersion: RULES.rulesVersion + 1,
  items: [{ ...RULES.items[0], ruleId: "rule_new" }],
};
const READY = { status: "ready", rulesVersion: RULES.rulesVersion, rules: RULES.items, ai: false };

test("loads: the service worker runs and the popup page opens", async ({ extension }) => {
  const popup = await extension.openPopup();
  await expect(popup).toHaveTitle("Warnly");
});

test("after install it is off and sends nothing", async ({ extension, server }) => {
  expect(await extension.send({ type: "GET_STATUS" })).toEqual({
    enabled: false,
    aiEnabled: false,
    online: null,
    rulesVersion: null,
    rulesCheckedAt: null,
    aiEnabled: false,
  });
  expect(await extension.send({ type: "GET_RULES" })).toEqual({ status: "off" });

  const popup = await extension.openPopup();
  await expect(popup.locator("#enabled-switch")).toHaveAttribute("aria-checked", "false");
  await extension.waitForSentRequests();
  expect(server.requests).toEqual([]);
});

test("turning it on in the popup gets the rules", async ({ extension, server }) => {
  const popup = await extension.openPopup();
  await popup.locator("#enabled-switch").click();
  await expect(popup.locator("#enabled-switch")).toHaveAttribute("aria-checked", "true");

  await expect.poll(() => extension.send({ type: "GET_RULES" })).toEqual(READY);
  const [first] = server.to("GET /rules");
  expect(first.status).toBe(200);
  expect(first.headers["if-none-match"]).toBeUndefined();
  await expect(popup.locator("#offline-notice")).toBeHidden();
});

test("opening the popup checks for new rules: 304 when nothing changed, and the new rules when they did", async ({
  extension,
  server,
}) => {
  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toEqual(READY);

  await extension.openPopup();
  await expect.poll(() => server.to("GET /rules").at(-1)?.status).toBe(304);
  expect(server.to("GET /rules").at(-1)?.headers["if-none-match"]).toBe(`"${RULES.rulesVersion}"`);
  expect(await extension.send({ type: "GET_RULES" })).toEqual(READY);

  server.setRules(NEW_RULES);
  await extension.openPopup();
  await expect
    .poll(() => extension.send({ type: "GET_RULES" }))
    .toEqual({ status: "ready", rulesVersion: NEW_RULES.rulesVersion, rules: NEW_RULES.items, ai: false });
});

test("server down: the popup says offline and the saved rules still work", async ({ extension, server }) => {
  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toEqual(READY);

  await server.stop();
  const offline = await extension.openPopup();
  await expect(offline.locator("#offline-notice")).toBeVisible();
  expect(await extension.send({ type: "GET_RULES" })).toEqual(READY);

  await server.start();
  const online = await extension.openPopup();
  await expect(online.locator("#enabled-switch")).toBeEnabled();
  await expect(online.locator("#offline-notice")).toBeHidden();
});

test("first start with the server down: no rules, until a retry works", async ({ extension, server }) => {
  await server.stop();
  await extension.send({ type: "SET_ENABLED", enabled: true });
  expect(await extension.send({ type: "GET_RULES" })).toEqual({ status: "unavailable" });

  await server.start();
  const status = await extension.send({ type: "REFRESH_RULES" });
  expect(status).toMatchObject({ enabled: true, online: true, rulesVersion: RULES.rulesVersion });
  expect(await extension.send({ type: "GET_RULES" })).toEqual(READY);
});

test("the rules and the on/off choice survive closing the browser", async ({ extension, server }) => {
  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toEqual(READY);

  // With the server down, the rules can only come from what was saved.
  await server.stop();
  await extension.reopen();
  expect(await extension.send({ type: "GET_RULES" })).toEqual(READY);
  expect(await extension.send({ type: "GET_STATUS" })).toMatchObject({ enabled: true });
});

test("turned off again: nothing is sent, whatever we ask for", async ({ extension, server }) => {
  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toEqual(READY);

  // An event that failed and waits for a retry.
  server.setMode("POST /events", "error");
  await extension.send({ type: "MATCH_EVENT", event: { ...mockEvent(), eventId: "evt_waiting" } });
  await expect.poll(() => server.to("POST /events").at(-1)?.status).toBe(500);

  const popup = await extension.openPopup();
  await expect(popup.locator("#enabled-switch")).toHaveAttribute("aria-checked", "true");
  await popup.locator("#enabled-switch").click();
  await expect(popup.locator("#enabled-switch")).toHaveAttribute("aria-checked", "false");
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toEqual({ status: "off" });
  await extension.waitForSentRequests();
  const before = server.requests.length;

  server.setMode("POST /events", "ok");
  await extension.send({ type: "REFRESH_RULES" });
  await extension.send({ type: "MATCH_EVENT", event: { ...mockEvent(), eventId: "evt_while_off" } });
  expect(await extension.send({ type: "GET_RULES" })).toEqual({ status: "off" });
  await extension.waitForSentRequests();
  expect(server.requests.slice(before)).toEqual([]);
});

test("the 5-minute alarm exists only while on, and checks the rules", async ({ extension, server }) => {
  expect(await extension.alarms()).toEqual([]);

  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.alarms()).toEqual([expect.objectContaining({ periodInMinutes: 5 })]);
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toEqual(READY);

  const [alarm] = await extension.alarms();
  await extension.waitForSentRequests();
  const before = server.to("GET /rules").length;
  await extension.ring(alarm);
  await expect.poll(() => server.to("GET /rules").length).toBeGreaterThan(before);

  await extension.send({ type: "SET_ENABLED", enabled: false });
  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.alarms()).toEqual([expect.objectContaining({ periodInMinutes: 5 })]);
  await extension.send({ type: "SET_ENABLED", enabled: false });
  await expect.poll(() => extension.alarms()).toEqual([]);
});

test("Warnly AI: off by default, so nothing is analyzed or sent; the popup switch turns it on and it is remembered", async ({ extension, server }) => {
  const analysis = { source: "comment", text: "you idiot", languageHint: "en" } as const;
  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toEqual(READY);

  // Protection is on but AI is off: no request leaves the browser.
  expect(await extension.send({ type: "ANALYZE", analysis })).toEqual({ status: "off" });
  await extension.waitForSentRequests();
  expect(server.requests.filter((request) => request.path === "/analyze")).toEqual([]);

  const popup = await extension.openPopup();
  await expect(popup.locator("#ai-switch")).toHaveAttribute("aria-checked", "false");
  await popup.locator("#ai-switch").click();
  await expect(popup.locator("#ai-switch")).toHaveAttribute("aria-checked", "true");
  expect(await extension.send({ type: "GET_STATUS" })).toMatchObject({ enabled: true, aiEnabled: true });

  // AI on: the text goes to POST /analyze with exactly three fields. When the server cannot answer (404 here),
  // the answer is "unavailable" and the page uses its own rules (T22).
  server.setAnalyzeAnswer({ status: 404 });
  expect(await extension.send({ type: "ANALYZE", analysis })).toEqual({ status: "unavailable" });
  const sent = server.requests.filter((request) => request.method === "POST" && request.path === "/analyze");
  expect(sent).toHaveLength(1);
  expect(sent[0].body).toEqual(analysis);

  // Protection off: the preference stays, but nothing is analyzed.
  await extension.send({ type: "SET_ENABLED", enabled: false });
  expect(await extension.send({ type: "ANALYZE", analysis })).toEqual({ status: "off" });
  expect(await extension.send({ type: "GET_STATUS" })).toMatchObject({ enabled: false, aiEnabled: true });
});
