import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventRequest, ReportRequest, RulesResponse } from "@besafe/shared";
import mockRules from "../../../docs/mocks/rules.response.json";
import mockEvent from "../../../docs/mocks/event.request.json";
import mockReport from "../../../docs/mocks/report.request.json";
import type { AiOutcome, ExtensionStatus } from "../messages";
import { ApiError, type Api } from "./api";
import { createFakeChrome } from "./fakeChrome";
import { mockApi } from "./mockApi";
import { readUnsentEvents } from "./storage";
import { createWorker, REFRESH_ALARM } from "./worker";

const rules = mockRules as RulesResponse;
const event = mockEvent as EventRequest;
const report = mockReport as ReportRequest;
const down = () => Promise.reject(new ApiError(null, "down"));

let chrome: ReturnType<typeof createFakeChrome>;
let api: { [K in keyof Api]: ReturnType<typeof vi.fn<Api[K]>> };
let worker: ReturnType<typeof createWorker>;

beforeEach(() => {
  chrome = createFakeChrome();
  api = {
    getRules: vi.fn(mockApi.getRules),
    sendEvent: vi.fn(mockApi.sendEvent),
    sendReport: vi.fn(mockApi.sendReport),
    analyze: vi.fn(mockApi.analyze),
    reportIncident: vi.fn(mockApi.reportIncident),
  };
  worker = createWorker(api);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const turnOn = () => worker.answer({ type: "SET_ENABLED", enabled: true });
const turnOff = () => worker.answer({ type: "SET_ENABLED", enabled: false });
const getRules = () => worker.answer({ type: "GET_RULES" });
const getStatus = () => worker.answer({ type: "GET_STATUS" }) as Promise<ExtensionStatus>;
const offReminder = () => worker.answer({ type: "OFF_REMINDER" });
const refresh = () => worker.answer({ type: "REFRESH_RULES" });
const sendReport = () => worker.answer({ type: "SEND_REPORT", report });
const match = (eventId: string) => worker.answer({ type: "MATCH_EVENT", event: { ...event, eventId } });
const requests = () => api.getRules.mock.calls.length + api.sendEvent.mock.calls.length + api.sendReport.mock.calls.length + api.analyze.mock.calls.length;
const sentIds = () => api.sendEvent.mock.calls.map(([sent]) => sent.eventId);
const tabStates = () => chrome.tabs.sendMessage.mock.calls.map(([, message]) => (message as { state: { status: string } }).state.status);
const ready = { status: "ready", rulesVersion: 17, rules: rules.items, ai: false };

describe("off", () => {
  it("is the state after install, and sends nothing", async () => {
    await worker.refreshRules();
    await expect(getRules()).resolves.toEqual({ status: "off" });
    await refresh();
    await match("evt_1");
    await expect(sendReport()).resolves.toEqual({ ok: false });
    await expect(getStatus()).resolves.toEqual({ enabled: false, aiEnabled: false, online: null, rulesVersion: null, rulesCheckedAt: null });
    expect(requests()).toBe(0);
  });

  it("stops the timer, forgets unsent events and tells the tabs", async () => {
    await turnOn();
    api.sendEvent.mockImplementation(down);
    await match("evt_1");
    await vi.waitFor(async () => expect(await getStatus()).toMatchObject({ online: false }));
    const before = requests();

    await turnOff();
    expect(await chrome.alarms.get(REFRESH_ALARM)).toBeUndefined();
    expect(await readUnsentEvents()).toEqual([]);
    expect(tabStates().at(-1)).toBe("off");
    await worker.refreshRules();
    await match("evt_2");
    expect(requests()).toBe(before);
  });

  it("a download that ends after turning off does not bring the tabs back to life", async () => {
    let finish!: () => void;
    api.getRules.mockImplementation(() => new Promise((resolve) => (finish = () => resolve({ status: "updated", response: rules }))));
    const on = turnOn();
    await vi.waitFor(() => expect(api.getRules).toHaveBeenCalled());
    await turnOff();
    finish();
    await on;
    expect(tabStates()).not.toContain("ready");
    await expect(getRules()).resolves.toEqual({ status: "off" });
  });
});

describe("rules", () => {
  it("turning on downloads them, starts the timer and tells the tabs", async () => {
    await expect(turnOn()).resolves.toMatchObject({ enabled: true, online: true, rulesVersion: 17 });
    await expect(getRules()).resolves.toEqual(ready);
    expect(await chrome.alarms.get(REFRESH_ALARM)).toMatchObject({ periodInMinutes: 5 });
    expect(tabStates()).toEqual(["ready"]);
  });

  it("pages get the saved copy without a request", async () => {
    await turnOn();
    await getRules();
    await getRules();
    expect(api.getRules).toHaveBeenCalledTimes(1);
  });

  it("the saved copy is still there for a new service worker", async () => {
    await turnOn();
    api.getRules.mockImplementation(down);
    await expect(createWorker(api).answer({ type: "GET_RULES" })).resolves.toEqual(ready);
  });

  it("no change: keeps the copy, updates the time and does not bother the tabs", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: 1_000 });
    await turnOn();
    vi.setSystemTime(9_000);
    await expect(refresh()).resolves.toMatchObject({ rulesVersion: 17, rulesCheckedAt: 9_000 });
    expect(api.getRules).toHaveBeenLastCalledWith(17);
    expect(tabStates()).toEqual(["ready"]);
  });

  it("a new version replaces the copy and reaches the tabs", async () => {
    await turnOn();
    api.getRules.mockResolvedValue({ status: "updated", response: { rulesVersion: 18, items: [] } });
    await refresh();
    expect(chrome.tabs.sendMessage).toHaveBeenLastCalledWith(1, {
      type: "RULES_CHANGED",
      state: { status: "ready", rulesVersion: 18, rules: [], ai: false },
    });
  });

  it("server down: keeps the copy and its time, and shows offline until it is back", async () => {
    await turnOn();
    const before = await getStatus();
    api.getRules.mockImplementationOnce(down);
    await expect(refresh()).resolves.toEqual({ ...before, online: false });
    await expect(getRules()).resolves.toEqual(ready);
    await expect(refresh()).resolves.toMatchObject({ online: true });
  });

  it("a server error is not offline", async () => {
    await turnOn();
    api.getRules.mockRejectedValueOnce(new ApiError(500, "error"));
    await expect(refresh()).resolves.toMatchObject({ online: true, rulesVersion: 17 });
  });

  it("no copy and no server: unavailable, and a retry works", async () => {
    api.getRules.mockImplementation(down);
    await turnOn();
    expect(tabStates()).toEqual(["unavailable"]);
    await expect(getRules()).resolves.toEqual({ status: "unavailable" });

    api.getRules.mockImplementation(mockApi.getRules);
    await refresh();
    expect(tabStates().at(-1)).toBe("ready");
  });

  it("several refreshes at the same time make one request", async () => {
    await turnOn();
    await Promise.all([refresh(), refresh(), worker.refreshRules()]);
    expect(api.getRules).toHaveBeenCalledTimes(2);
  });

  it("a tab without our content script does not stop the others", async () => {
    chrome = createFakeChrome([{ id: 1 }, {}, { id: 3 }]);
    chrome.tabs.sendMessage.mockRejectedValueOnce(new Error("Receiving end does not exist."));
    await turnOn();
    expect(chrome.tabs.sendMessage.mock.calls.map(([id]) => id)).toEqual([1, 3]);
  });

  it("brings back a lost timer, only when on", async () => {
    await worker.restoreRefreshAlarm();
    expect(chrome.alarms.create).not.toHaveBeenCalled();
    await turnOn();
    await worker.restoreRefreshAlarm();
    expect(chrome.alarms.create).toHaveBeenCalledTimes(1);
    await chrome.alarms.clear(REFRESH_ALARM);
    await worker.restoreRefreshAlarm();
    expect(chrome.alarms.create).toHaveBeenCalledTimes(2);
  });
});

describe("off reminder", () => {
  it("off since before: yes once, for all the tabs together", async () => {
    await expect(Promise.all([offReminder(), offReminder()])).resolves.toEqual([true, false]);
    await expect(offReminder()).resolves.toBe(false);
  });

  it("is remembered by a new service worker, until the browser closes", async () => {
    await offReminder();
    await expect(createWorker(api).answer({ type: "OFF_REMINDER" })).resolves.toBe(false);
  });

  it("never right after she turned it off", async () => {
    await turnOn();
    await turnOff();
    await expect(offReminder()).resolves.toBe(false);
  });

  it("never when on", async () => {
    await turnOn();
    await expect(offReminder()).resolves.toBe(false);
  });

  it("sends nothing to the server", async () => {
    await offReminder();
    expect(requests()).toBe(0);
  });
});

describe("events", () => {
  beforeEach(async () => {
    await turnOn();
  });

  it("answers before the server does", async () => {
    api.sendEvent.mockImplementation(() => new Promise(() => {}));
    await expect(match("evt_1")).resolves.toBeNull();
  });

  it("sends every event once, also when they arrive together", async () => {
    await Promise.all(["a", "b", "c"].map(match));
    await vi.waitFor(() => expect(sentIds().sort()).toEqual(["a", "b", "c"]));
    await vi.waitFor(async () => expect(await readUnsentEvents()).toEqual([]));
    expect(api.sendEvent).toHaveBeenCalledTimes(3);
  });

  it("sends a failed event again, unchanged, when the server is back", async () => {
    api.sendEvent.mockImplementationOnce(down);
    await match("evt_1");
    await vi.waitFor(async () => expect(await getStatus()).toMatchObject({ online: false }));
    expect(await readUnsentEvents()).toHaveLength(1);

    await refresh();
    await vi.waitFor(async () => expect(await readUnsentEvents()).toEqual([]));
    expect(sentIds()).toEqual(["evt_1", "evt_1"]);
    expect(api.sendEvent.mock.calls[1]).toEqual(api.sendEvent.mock.calls[0]);
  });

  it("an unsent event survives when Chrome stops the service worker", async () => {
    api.sendEvent.mockImplementationOnce(down);
    await match("evt_1");
    await vi.waitFor(async () => expect(await getStatus()).toMatchObject({ online: false }));
    await createWorker(api).refreshRules();
    await vi.waitFor(() => expect(sentIds()).toEqual(["evt_1", "evt_1"]));
  });

  it("keeps the newest 50", async () => {
    api.sendEvent.mockImplementation(down);
    for (let i = 1; i <= 52; i++) await match(`evt_${i}`);
    await vi.waitFor(async () => expect((await readUnsentEvents()).at(-1)?.eventId).toBe("evt_52"));
    const unsent = await readUnsentEvents();
    expect(unsent).toHaveLength(50);
    expect(unsent[0]?.eventId).toBe("evt_3");
  });

  it("drops an event that the server refuses, and goes on with the next", async () => {
    api.sendEvent.mockRejectedValueOnce(new ApiError(400, "refused"));
    await match("bad");
    await match("good");
    await vi.waitFor(() => expect(sentIds()).toEqual(["bad", "good"]));
    await vi.waitFor(async () => expect(await readUnsentEvents()).toEqual([]));
  });
});

describe("reports", () => {
  beforeEach(async () => {
    await turnOn();
  });

  it("succeeds only after the server confirmed", async () => {
    let confirm!: () => void;
    api.sendReport.mockImplementation(() => new Promise((resolve) => (confirm = resolve)));
    const done = vi.fn();
    const result = sendReport().finally(done);
    await vi.waitFor(() => expect(api.sendReport).toHaveBeenCalled());
    expect(done).not.toHaveBeenCalled();
    confirm();
    await expect(result).resolves.toEqual({ ok: true });
  });

  it("a retry sends the same report with the same submissionId", async () => {
    api.sendReport.mockImplementationOnce(down);
    await expect(sendReport()).resolves.toEqual({ ok: false });
    await expect(sendReport()).resolves.toEqual({ ok: true });
    expect(api.sendReport.mock.calls).toEqual([[report], [report]]);
  });
});

describe("AI analysis", () => {
  const analysis = { source: "comment", text: "secret words 12345", languageHint: "en" } as const;
  const setAi = (aiEnabled: boolean) => worker.answer({ type: "SET_AI_ENABLED", aiEnabled }) as Promise<ExtensionStatus>;
  const analyze = () => worker.answer({ type: "ANALYZE", analysis }) as Promise<AiOutcome>;

  it("is off by default", async () => {
    await expect(getStatus()).resolves.toMatchObject({ aiEnabled: false });
  });

  it("the choice is saved, returned in the status and survives turning protection off", async () => {
    await expect(setAi(true)).resolves.toMatchObject({ aiEnabled: true });
    await turnOn();
    await turnOff();
    await expect(getStatus()).resolves.toMatchObject({ enabled: false, aiEnabled: true });
    await expect(setAi(false)).resolves.toMatchObject({ aiEnabled: false });
  });

  it("changing the AI setting tells the tabs (so pages drop remembered answers); no change does not", async () => {
    await turnOn();
    chrome.tabs.sendMessage.mockClear();
    await setAi(true);
    expect(chrome.tabs.sendMessage).toHaveBeenCalled();
    chrome.tabs.sendMessage.mockClear();
    await setAi(true);
    expect(chrome.tabs.sendMessage).not.toHaveBeenCalled();
    await setAi(false);
    expect(chrome.tabs.sendMessage).toHaveBeenCalled();
  });

  it("sends nothing while AI is off", async () => {
    await turnOn();
    await expect(analyze()).resolves.toEqual({ status: "off" });
    expect(api.analyze).not.toHaveBeenCalled();
  });

  it("sends nothing while protection is off, even if AI is on", async () => {
    await setAi(true);
    await expect(analyze()).resolves.toEqual({ status: "off" });
    expect(api.analyze).not.toHaveBeenCalled();
  });

  it("returns the analysis when both are on, and remembers the server answered", async () => {
    await turnOn();
    await setAi(true);
    const outcome = await analyze();
    expect(outcome).toMatchObject({ status: "ok", analysis: { confidence: expect.any(Number) } });
    expect(api.analyze).toHaveBeenCalledWith(analysis);
    await expect(getStatus()).resolves.toMatchObject({ online: true });
  });

  it("is unavailable when the server fails, and a plain error is not hidden", async () => {
    await turnOn();
    await setAi(true);
    api.analyze.mockRejectedValue(new ApiError(404, "/analyze: status 404"));
    await expect(analyze()).resolves.toEqual({ status: "unavailable" });
    api.analyze.mockRejectedValue(new ApiError(null, "no answer"));
    await expect(analyze()).resolves.toEqual({ status: "unavailable" });
    api.analyze.mockRejectedValue(new TypeError("bug"));
    await expect(analyze()).rejects.toThrow("bug");
  });

  it("a draft is analyzed too (T22: the AI decides drafts as well)", async () => {
    await turnOn();
    await setAi(true);
    const draft = worker.answer({ type: "ANALYZE", analysis: { ...analysis, source: "dm_draft" } }) as Promise<AiOutcome>;
    await expect(draft).resolves.toMatchObject({ status: "ok" });
    expect(api.analyze).toHaveBeenCalledWith({ ...analysis, source: "dm_draft" });
  });

  it("confidence 0 is the server's rules fallback, not an AI verdict: unavailable, so the page uses its rules", async () => {
    await turnOn();
    await setAi(true);
    api.analyze.mockResolvedValueOnce({
      detection: null, guidance: null, suggestedResponse: null, severeSexualOffense: false, confidence: 0,
    });
    await expect(analyze()).resolves.toEqual({ status: "unavailable" });
  });

  it("never saves the text", async () => {
    await turnOn();
    await setAi(true);
    api.analyze.mockImplementationOnce(down);
    await analyze();
    const writes = JSON.stringify([chrome.storage.local.set.mock.calls, chrome.storage.session.set.mock.calls]);
    expect(writes).not.toContain(analysis.text);
  });

  it.each([
    ["a timeout", new ApiError(null, "/analyze: no answer")],
    ["502", new ApiError(502, "/analyze: status 502")],
    ["503", new ApiError(503, "/analyze: status 503")],
    ["504", new ApiError(504, "/analyze: status 504")],
    ["a malformed answer", new ApiError(200, "/analyze: invalid answer")],
  ])("%s on /analyze does not flip online, and rules, events and reports still work", async (_name, failure) => {
    await turnOn();
    await setAi(true);
    await expect(getStatus()).resolves.toMatchObject({ online: true });
    api.analyze.mockRejectedValue(failure);
    await expect(analyze()).resolves.toEqual({ status: "unavailable" });
    await expect(getStatus()).resolves.toMatchObject({ online: true });
    await refresh();
    expect(api.getRules).toHaveBeenCalledTimes(2);
    await match("evt_ai");
    await vi.waitFor(() => expect(sentIds()).toContain("evt_ai"));
    await expect(sendReport()).resolves.toEqual({ ok: true });
    await expect(getStatus()).resolves.toMatchObject({ online: true });
  });

  it("the text is never saved", async () => {
    await turnOn();
    await setAi(true);
    await analyze();
    for (const area of [chrome.storage.local, chrome.storage.session]) {
      expect(JSON.stringify(area.set.mock.calls)).not.toContain("secret words");
    }
  });
  it("a successful analysis does not set the online status", async () => {
    await turnOn();
    await setAi(true);
    api.getRules.mockImplementation(down);
    await refresh();
    await expect(getStatus()).resolves.toMatchObject({ online: false });
    await analyze();
    await expect(getStatus()).resolves.toMatchObject({ online: false });
  });
});

describe("watchlist incidents (T22)", () => {
  const incident = (source: "dm_incoming" | "comment" | "dm_draft" = "dm_incoming") =>
    worker.answer({
      type: "REPORT_INCIDENT",
      incident: { source: source as "dm_incoming", text: "secret words", languageHint: "en", eventId: "evt_9", username: "demo_suspect" },
    });
  const setAi = (aiEnabled: boolean) => worker.answer({ type: "SET_AI_ENABLED", aiEnabled });

  it("nothing while AI or protection is off", async () => {
    await expect(incident()).resolves.toBeNull();
    await turnOn();
    await expect(incident()).resolves.toBeNull();
    expect(api.reportIncident).not.toHaveBeenCalled();
  });

  describe("on", () => {
    beforeEach(async () => {
      await turnOn();
      await setAi(true);
    });

    it("goes to the server with the username", async () => {
      await expect(incident()).resolves.toBeNull();
      await vi.waitFor(() => expect(api.reportIncident).toHaveBeenCalledOnce());
      expect(api.reportIncident.mock.calls[0]![0]).toMatchObject({ eventId: "evt_9", username: "demo_suspect" });
    });

    it("sends the detection's event first, then the incident", async () => {
      const order: string[] = [];
      api.sendEvent.mockImplementation(async (sent) => void order.push(`event ${sent.eventId}`));
      api.reportIncident.mockImplementation(async (sent) => void order.push(`incident ${sent.eventId}`));
      await match("evt_9");
      await incident();
      await vi.waitFor(() => expect(order).toEqual(["event evt_9", "incident evt_9"]));
    });

    it("still tries the incident once when the event cannot be delivered", async () => {
      api.sendEvent.mockImplementation(down);
      await match("evt_9");
      await incident();
      await vi.waitFor(() => expect(api.reportIncident).toHaveBeenCalledOnce());
      expect(api.sendEvent).toHaveBeenCalled();
      await expect(readUnsentEvents()).resolves.toHaveLength(1);
      expect(JSON.stringify(await readUnsentEvents())).not.toContain("demo_suspect");
    });

    it("never for a draft", async () => {
      await incident("dm_draft");
      expect(api.reportIncident).not.toHaveBeenCalled();
    });

    it("a failed incident is not kept to send again", async () => {
      api.reportIncident.mockImplementationOnce(down);
      await incident();
      await vi.waitFor(() => expect(api.reportIncident).toHaveBeenCalledOnce());
      const writes = JSON.stringify([chrome.storage.local.set.mock.calls, chrome.storage.session.set.mock.calls]);
      expect(writes).not.toContain("demo_suspect");
    });
  });
});
