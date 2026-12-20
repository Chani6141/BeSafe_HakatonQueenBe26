import { expect, test as base } from "@playwright/test";
import { FakeServer, mockEvent, mockReport, mockReportWithoutEvent, mockRules } from "./fakeServer";

// Checks the fake server itself. No browser, and any free port.
const test = base.extend<{ server: FakeServer }>({
  server: async ({}, use) => {
    const server = new FakeServer();
    await server.start();
    await use(server);
    await server.stop();
  },
});

function post(server: FakeServer, path: string, body: unknown, contentType = "application/json") {
  return fetch(server.url + path, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

// fetch adds "Cache-Control: no-cache" next to If-None-Match unless we set Cache-Control.
function getRules(server: FakeServer, etag: string, cacheControl: string) {
  return fetch(`${server.url}/rules`, { headers: { "If-None-Match": etag, "Cache-Control": cacheControl } });
}

test("GET /rules: 200 with an ETag, 304 for the same version, 200 again after a change", async ({ server }) => {
  const first = await fetch(`${server.url}/rules`);
  expect(first.status).toBe(200);
  expect(first.headers.get("etag")).toBe('"17"');
  expect(await first.json()).toEqual(mockRules());

  const same = await getRules(server, '"17"', "max-age=0");
  expect(same.status).toBe(304);
  expect(same.headers.get("etag")).toBe('"17"');
  expect(await same.text()).toBe("");

  server.setRules({ ...mockRules(), rulesVersion: 18 });
  const changed = await getRules(server, '"17"', "max-age=0");
  expect(changed.status).toBe(200);
  expect(changed.headers.get("etag")).toBe('"18"');
});

test("GET /rules: no-cache gives the full answer, like Express", async ({ server }) => {
  expect((await getRules(server, '"17"', "no-cache")).status).toBe(200);
});

test("POST /events: 204 for the 4 contract fields, 400 for anything else", async ({ server }) => {
  const event = mockEvent();
  const good = await post(server, "/events", event);
  expect(good.status).toBe(204);
  expect(await good.text()).toBe("");

  const { language: _, ...incomplete } = event;
  for (const bad of [{ ...event, text: "hello" }, incomplete, { ...event, matchedRuleIds: ["rule_unknown"] }, "{"]) {
    const answer = await post(server, "/events", bad);
    expect(answer.status).toBe(400);
    expect(await answer.json()).toEqual({ error: { code: "INVALID_INPUT", message: "Invalid request." } });
  }
  expect((await post(server, "/events", event, "text/plain")).status).toBe(400);
});

test("POST /reports: confirms, also for a retry, and rejects a changed retry", async ({ server }) => {
  const report = mockReport();
  for (let i = 0; i < 2; i++) {
    const answer = await post(server, "/reports", report);
    expect(answer.status).toBe(200);
    expect(await answer.json()).toEqual({ reported: true, eventId: report.eventId });
  }
  for (const bad of [
    { ...report, text: "something else" },
    { ...report, submissionId: "rep_1", eventId: null },
    { ...report, submissionId: "rep_1", source: "dm_draft" },
    { ...report, submissionId: "rep_1", url: "https://example.com" },
  ]) {
    expect((await post(server, "/reports", bad)).status).toBe(400);
  }
});

test("POST /reports: without an eventId, the submissionId takes its place", async ({ server }) => {
  const report = mockReportWithoutEvent();
  const answer = await post(server, "/reports", report);
  expect(await answer.json()).toEqual({ reported: true, eventId: report.submissionId });
});

test("records every request, also to an unknown path", async ({ server }) => {
  await post(server, "/events", mockEvent());
  expect((await fetch(`${server.url}/nothing`)).status).toBe(404);
  expect(server.requests).toMatchObject([
    { method: "POST", path: "/events", body: mockEvent(), status: 204 },
    { method: "GET", path: "/nothing", body: undefined, status: 404 },
  ]);
  expect(server.requests[0].headers["content-type"]).toBe("application/json");
});

test("a route can fail, or hang until the mode changes", async ({ server }) => {
  server.setMode("GET /rules", "error");
  expect((await fetch(`${server.url}/rules`)).status).toBe(500);

  server.setMode("GET /rules", "hang");
  const answer = fetch(`${server.url}/rules`);
  await expect.poll(() => server.requests.length).toBe(2);
  expect(server.requests[1].status).toBeNull();
  // Only this route is affected.
  expect((await post(server, "/events", mockEvent())).status).toBe(204);

  server.setMode("GET /rules", "ok");
  expect((await answer).status).toBe(200);
});

test("stop cuts a waiting request, and start uses the same port again", async ({ server }) => {
  const { url } = server;
  server.setMode("GET /rules", "hang");
  const cut = fetch(`${url}/rules`).then(
    () => "answered",
    () => "failed",
  );
  await expect.poll(() => server.requests.length).toBe(1);

  await server.stop();
  expect(await cut).toBe("failed");
  await expect(fetch(`${url}/rules`)).rejects.toThrow();

  server.setMode("GET /rules", "ok");
  await server.start();
  expect(server.url).toBe(url);
  expect((await fetch(`${url}/rules`)).status).toBe(200);
});
