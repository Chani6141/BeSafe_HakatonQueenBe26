import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  EventRequest,
  ReportRequest,
  RulesResponse,
  WatchlistIncidentRequest,
} from "@besafe/shared";
import mockRules from "../../../docs/mocks/rules.response.json";
import analyzeRequest from "../../../docs/mocks/analyze.request.json";
import analyzeFinding from "../../../docs/mocks/analyze.response.json";
import mockEvent from "../../../docs/mocks/event.request.json";
import mockReport from "../../../docs/mocks/report.request.json";
import type { ExtensionStatus } from "../messages";
import { ApiError, type Api } from "./api";
import { createFakeModel } from "../ai/fakeModel";
import type { LocalModel } from "../ai/localModel";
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
let model: { judge: ReturnType<typeof vi.fn<LocalModel["judge"]>> };

beforeEach(() => {
  chrome = createFakeChrome();
  api = {
    getRules: vi.fn(mockApi.getRules),
    sendEvent: vi.fn(mockApi.sendEvent),
    sendReport: vi.fn(mockApi.sendReport),
    analyze: vi.fn(mockApi.analyze),
    reportIncident: vi.fn(mockApi.reportIncident),
  };
  model = { judge: vi.fn(createFakeModel().judge) };
  worker = createWorker(api, model);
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
const analyze = (text = analyzeRequest.text, source: AnalyzeRequest["source"] = "comment") =>
  worker.answer({ type: "ANALYZE_TEXT", request: { source, text, languageHint: "he" } });
const setAi = (aiEnabled: boolean) => worker.answer({ type: "SET_AI_ENABLED", aiEnabled });
const incident = (source: WatchlistIncidentRequest["source"] = "dm_incoming") =>
  worker.answer({
    type: "REPORT_INCIDENT",
    incident: { ...(analyzeRequest as AnalyzeRequest), source, eventId: "evt_9", username: "demo_suspect" },
  });
const requests = () =>
  api.getRules.mock.calls.length +
  api.sendEvent.mock.calls.length +
  api.sendReport.mock.calls.length +
  api.analyze.mock.calls.length +
  api.reportIncident.mock.calls.length;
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
    await expect(createWorker(api, model).answer({ type: "GET_RULES" })).resolves.toEqual(ready);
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
    await expect(createWorker(api, model).answer({ type: "OFF_REMINDER" })).resolves.toBe(false);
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
    await createWorker(api, model).refreshRules();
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

  it("never saves the text", async () => {
    api.sendReport.mockImplementationOnce(down);
    await sendReport();
    const writes = JSON.stringify([chrome.storage.local.set.mock.calls, chrome.storage.session.set.mock.calls]);
    expect(writes).not.toContain(report.text);
  });
});

describe("AI mode", () => {
  const finding = analyzeFinding as AnalyzeResponse;
  /** A text the fake model is not sure about, so it goes to the server. */
  const unsure = "maybe you should come alone";

  it("is off after install, also when protection is on", async () => {
    await turnOn();
    await expect(getStatus()).resolves.toMatchObject({ enabled: true, aiEnabled: false });
    await expect(getRules()).resolves.toMatchObject({ status: "ready", ai: false });
    await expect(analyze()).resolves.toBeNull();
    expect(model.judge).not.toHaveBeenCalled();
    expect(api.analyze).not.toHaveBeenCalled();
  });

  it("the switch is saved, and the open pages are told", async () => {
    await turnOn();
    chrome.tabs.sendMessage.mockClear();
    await expect(setAi(true)).resolves.toMatchObject({ aiEnabled: true });
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(
      expect.any(Number),
      expect.objectContaining({ state: expect.objectContaining({ status: "ready", ai: true }) }),
    );
    await expect(createWorker(api, model).answer({ type: "GET_RULES" })).resolves.toMatchObject({ ai: true });
  });

  it("protection off: no AI, even with the switch on", async () => {
    await turnOn();
    await setAi(true);
    await turnOff();
    await expect(analyze()).resolves.toBeNull();
    await expect(incident()).resolves.toBeNull();
    expect(model.judge).not.toHaveBeenCalled();
    expect(requests()).toBe(1); // Only the rules, when it was turned on.
  });

  describe("on", () => {
    beforeEach(async () => {
      await turnOn();
      await setAi(true);
    });

    it("the browser is sure: its verdict, and nothing is sent", async () => {
      await expect(analyze("את מטומטמת")).resolves.toMatchObject({
        origin: "browser",
        detection: { category: "harassment", severity: "medium", explanation: null },
        severeSexualOffense: false,
      });
      await expect(analyze("what a nice photo")).resolves.toMatchObject({ origin: "browser", detection: null });
      expect(api.analyze).not.toHaveBeenCalled();
    });

    it("the browser is not sure: the server decides", async () => {
      api.analyze.mockResolvedValueOnce(finding);
      await expect(analyze(unsure)).resolves.toMatchObject({
        origin: "server",
        confidence: finding.confidence,
        detection: { explanation: finding.detection!.explanation },
        guidance: { whatToDo: finding.guidance!.whatToDo },
      });
      expect(api.analyze).toHaveBeenCalledWith({ source: "comment", text: unsure, languageHint: "he" });
    });

    it("exactly 0.7 is not sure enough", async () => {
      model.judge.mockResolvedValueOnce({ harmful: true, confidence: 0.7, ruleIds: ["rule_12"], closest: null });
      await analyze("את מטומטמת");
      expect(api.analyze).toHaveBeenCalledOnce();
    });

    it("the model failed: the server decides", async () => {
      model.judge.mockRejectedValueOnce(new Error("no model"));
      await expect(analyze("את מטומטמת")).resolves.toMatchObject({ origin: "server" });
    });

    it("the model is not sure and the server is down: null, so the page uses the rules", async () => {
      api.analyze.mockImplementationOnce(down);
      await expect(analyze(unsure)).resolves.toBeNull();
      await expect(getStatus()).resolves.toMatchObject({ online: false });
    });

    it("an invalid answer from the server: null, but the server is online", async () => {
      api.analyze.mockRejectedValueOnce(new ApiError(200, "/analyze: invalid answer"));
      await expect(analyze(unsure)).resolves.toBeNull();
      await expect(getStatus()).resolves.toMatchObject({ online: true });
    });

    it("personal details are masked before the model and the server see the text", async () => {
      await analyze("maybe call me 050-123-4567 or write to dana@example.com @dana_k");
      const masked = "maybe call me [REDACTED] or write to [REDACTED] [REDACTED]";
      expect(model.judge.mock.calls[0]![0]).toBe(masked);
      expect(api.analyze.mock.calls[0]![0].text).toBe(masked);
    });

    it("only personal details: nothing to judge", async () => {
      await expect(analyze("dana@example.com")).resolves.toBeNull();
      expect(model.judge).not.toHaveBeenCalled();
    });

    it("maybe a severe sexual offense: the server decides, even when the browser is sure", async () => {
      model.judge.mockResolvedValueOnce({
        harmful: true,
        confidence: 0.99,
        ruleIds: ["sexual_x"],
        closest: { ruleId: "sexual_x", category: "grooming_signals", severity: "high", similarity: 0.99 },
      });
      await analyze("text");
      expect(api.analyze).toHaveBeenCalledOnce();
    });

    it("a draft never waits for the server only because it looks sexual", async () => {
      model.judge.mockResolvedValueOnce({
        harmful: true,
        confidence: 0.99,
        ruleIds: ["rule_12"],
        closest: { ruleId: "rule_12", category: "grooming_signals", severity: "high", similarity: 0.99 },
      });
      await expect(analyze("text", "dm_draft")).resolves.toMatchObject({ origin: "browser" });
      expect(api.analyze).not.toHaveBeenCalled();
    });

    it("never saves the text", async () => {
      api.analyze.mockImplementationOnce(down);
      await analyze(unsure);
      const writes = JSON.stringify([chrome.storage.local.set.mock.calls, chrome.storage.session.set.mock.calls]);
      expect(writes).not.toContain(unsure);
    });

    it("an incident goes to the server with the username", async () => {
      await expect(incident()).resolves.toBeNull();
      await vi.waitFor(() => expect(api.reportIncident).toHaveBeenCalledOnce());
      expect(api.reportIncident.mock.calls[0]![0]).toMatchObject({ eventId: "evt_9", username: "demo_suspect" });
    });

    it("the incident's text is masked too", async () => {
      await worker.answer({
        type: "REPORT_INCIDENT",
        incident: { source: "dm_incoming", text: "call 050-123-4567", languageHint: "en", eventId: "evt_9", username: "demo_suspect" },
      });
      await vi.waitFor(() => expect(api.reportIncident).toHaveBeenCalledOnce());
      expect(api.reportIncident.mock.calls[0]![0].text).toBe("call [REDACTED]");
    });

    it("never an incident for a draft", async () => {
      await incident("dm_draft" as WatchlistIncidentRequest["source"]);
      expect(api.reportIncident).not.toHaveBeenCalled();
    });

    it("a failed incident is not kept to send again", async () => {
      api.reportIncident.mockImplementationOnce(down);
      await incident();
      await vi.waitFor(() => expect(api.reportIncident).toHaveBeenCalledOnce());
      expect(JSON.stringify(chrome.storage.session.set.mock.calls)).not.toContain("demo_suspect");
    });
  });
});
