import { expect, test } from "./extension";
import { mockEvent, mockReport } from "./fakeServer";

const EVENT = mockEvent();
const REPORT = mockReport();

test.beforeEach(async ({ extension }) => {
  await extension.send({ type: "SET_ENABLED", enabled: true });
  await expect.poll(() => extension.send({ type: "GET_RULES" })).toMatchObject({ status: "ready" });
});

test("a match sends exactly the 4 contract fields", async ({ extension, server }) => {
  expect(await extension.send({ type: "MATCH_EVENT", event: EVENT })).toBeNull();
  await expect.poll(() => server.to("POST /events").at(-1)?.status).toBe(204);

  const bodies = server.to("POST /events").map((request) => request.body);
  expect(bodies).toEqual([EVENT]);
  expect(Object.keys(bodies[0] as object).sort()).toEqual(["eventId", "language", "matchedRuleIds", "source"]);
});

test("an event that failed with a 500 is sent again, until it is accepted", async ({ extension, server }) => {
  server.setMode("POST /events", "error");
  await extension.send({ type: "MATCH_EVENT", event: EVENT });
  await expect.poll(() => server.to("POST /events").at(-1)?.status).toBe(500);

  server.setMode("POST /events", "ok");
  await extension.send({ type: "REFRESH_RULES" });
  await expect.poll(() => server.to("POST /events").at(-1)?.status).toBe(204);
  expect(server.to("POST /events").at(-1)?.body).toEqual(EVENT);

  await extension.send({ type: "REFRESH_RULES" });
  await extension.waitForSentRequests();
  expect(server.to("POST /events").filter((request) => request.status === 204)).toHaveLength(1);
});

test("an event from when the server was down is sent once it is back", async ({ extension, server }) => {
  await server.stop();
  await extension.send({ type: "MATCH_EVENT", event: EVENT });
  expect(await extension.send({ type: "REFRESH_RULES" })).toMatchObject({ online: false });

  await server.start();
  expect(await extension.send({ type: "REFRESH_RULES" })).toMatchObject({ online: true });
  await expect.poll(() => server.to("POST /events").at(-1)?.status).toBe(204);
  expect(server.to("POST /events").at(-1)?.body).toEqual(EVENT);
});

test("a report that failed can be sent again with the same submissionId", async ({ extension, server }) => {
  server.setMode("POST /reports", "error");
  expect(await extension.send({ type: "SEND_REPORT", report: REPORT })).toEqual({ ok: false });

  server.setMode("POST /reports", "ok");
  expect(await extension.send({ type: "SEND_REPORT", report: REPORT })).toEqual({ ok: true });
  const sent = server.to("POST /reports");
  expect(sent.at(-1)?.status).toBe(200);
  for (const request of sent) expect(request.body).toEqual(REPORT);
});

test("a report with the server down is not ok", async ({ extension, server }) => {
  await server.stop();
  expect(await extension.send({ type: "SEND_REPORT", report: REPORT })).toEqual({ ok: false });
});

test("a report is ok only after the server confirmed it", async ({ extension, server }) => {
  server.setMode("POST /reports", "hang");
  let answer: unknown = "no answer yet";
  const sending = extension.send({ type: "SEND_REPORT", report: REPORT }).then((result) => (answer = result));
  await expect.poll(() => server.to("POST /reports").length).toBe(1);
  // A round trip to the service worker: an answer given too early would be here by now.
  await extension.send({ type: "GET_STATUS" });
  expect(answer).toBe("no answer yet");

  server.setMode("POST /reports", "ok");
  await sending;
  expect(answer).toEqual({ ok: true });
});

test("a report whose confirmation got lost is not ok, and can be sent again", async ({ extension, server }) => {
  server.setMode("POST /reports", "hang");
  const sending = extension.send({ type: "SEND_REPORT", report: REPORT });
  await expect.poll(() => server.to("POST /reports").length).toBe(1);
  await server.stop();
  expect(await sending).toEqual({ ok: false });

  server.setMode("POST /reports", "ok");
  await server.start();
  expect(await extension.send({ type: "SEND_REPORT", report: REPORT })).toEqual({ ok: true });
  expect(server.to("POST /reports").at(-1)?.body).toEqual(REPORT);
});
