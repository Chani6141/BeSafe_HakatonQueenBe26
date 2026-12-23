import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalyzeRequest, EventRequest, ReportRequest } from "@besafe/shared";
import rules from "../../../docs/mocks/rules.response.json";
import event from "../../../docs/mocks/event.request.json";
import report from "../../../docs/mocks/report.request.json";
import confirmation from "../../../docs/mocks/report.confirmation.json";
import analyzeRequest from "../../../docs/mocks/analyze.request.json";
import analyzeFinding from "../../../docs/mocks/analyze.response.json";
import analyzeSafe from "../../../docs/mocks/analyze.safe.response.json";
import analyzeSupport from "../../../docs/mocks/analyze.support.response.json";
import incident from "../../../docs/mocks/watchlist.incident.request.json";
import { ApiError, createApi } from "./api";

const api = createApi("https://server.test/");
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function sent() {
  const [url, init] = fetchMock.mock.calls[0]!;
  return { url, init, headers: new Headers(init?.headers), body: init?.body ? JSON.parse(String(init.body)) : undefined };
}

describe("getRules", () => {
  it("downloads the rules, without a version the first time", async () => {
    fetchMock.mockResolvedValue(json(rules));
    await expect(api.getRules(null)).resolves.toEqual({ status: "updated", response: rules });
    expect(sent().url).toBe("https://server.test/rules");
    expect(sent().headers.has("If-None-Match")).toBe(false);
  });

  it("sends the saved version and understands 304", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 304 }));
    await expect(api.getRules(17)).resolves.toEqual({ status: "unchanged" });
    expect(sent().headers.get("If-None-Match")).toBe('"17"');
  });

  it("keeps the default cache mode: no-store and reload would prevent 304 in Chrome", async () => {
    fetchMock.mockResolvedValue(json(rules));
    await api.getRules(17);
    expect(sent().init?.cache).toBeUndefined();
    expect(sent().headers.has("Cache-Control")).toBe(false);
  });

  const [rule] = rules.items;
  it.each([
    ["no version", { items: [] }],
    ["items is not a list", { rulesVersion: 1, items: {} }],
    ["unknown severity", { rulesVersion: 1, items: [{ ...rule, severity: "extreme" }] }],
    ["a name that every object has", { rulesVersion: 1, items: [{ ...rule, category: "toString" }] }],
    ["a language without patterns", { rulesVersion: 1, items: [{ ...rule, patternsByLanguage: { he: [], en: ["a"] } }] }],
    ["missing explanation", { rulesVersion: 1, items: [{ ...rule, explanationsByLanguage: { he: "א" } }] }],
    ["the same rule twice", { rulesVersion: 1, items: [rule, rule] }],
    ["too many rules", { rulesVersion: 1, items: Array.from({ length: 51 }, (_, i) => ({ ...rule, ruleId: `r${i}` })) }],
  ])("rejects an invalid answer: %s", async (_name, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(api.getRules(null)).rejects.toBeInstanceOf(ApiError);
  });

  it("accepts an empty list of rules", async () => {
    const empty = { rulesVersion: 3, items: [] };
    fetchMock.mockResolvedValue(json(empty));
    await expect(api.getRules(null)).resolves.toEqual({ status: "updated", response: empty });
  });
});

describe("failures", () => {
  it.each([
    [400, { reachedServer: true, canRetry: false }],
    [429, { reachedServer: true, canRetry: true }],
    [500, { reachedServer: true, canRetry: true }],
    [503, { reachedServer: false, canRetry: true }],
  ])("status %i", async (status, expected) => {
    fetchMock.mockResolvedValue(json({}, status));
    const error = await api.getRules(null).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject(expected);
  });

  it("no connection", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await expect(api.getRules(null)).rejects.toMatchObject({ status: null, reachedServer: false, canRetry: true });
  });

  it("gives up on a server that never answers", async () => {
    const timeout = new AbortController();
    const spy = vi.spyOn(AbortSignal, "timeout").mockReturnValue(timeout.signal);
    fetchMock.mockImplementation(
      (_url, init) => new Promise((_resolve, reject) => init!.signal!.addEventListener("abort", () => reject(new Error("timeout")))),
    );
    const request = api.getRules(null);
    timeout.abort();
    await expect(request).rejects.toMatchObject({ reachedServer: false });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("sendEvent", () => {
  it("sends only the four fields of the contract, even when it gets more", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await api.sendEvent({ ...event, text: "private" } as unknown as EventRequest);
    expect(sent().url).toBe("https://server.test/events");
    expect(sent().init?.method).toBe("POST");
    expect(sent().body).toEqual(event);
  });
});

describe("sendReport", () => {
  it("succeeds only with the server's confirmation", async () => {
    fetchMock.mockResolvedValue(json(confirmation));
    await expect(api.sendReport(report as ReportRequest)).resolves.toBeUndefined();
    expect(sent().body).toEqual(report);
  });

  it("a report without an event is confirmed with its submissionId", async () => {
    const { eventId: _eventId, ...withoutEvent } = report;
    fetchMock.mockResolvedValue(json({ reported: true, eventId: report.submissionId }));
    await expect(api.sendReport(withoutEvent as ReportRequest)).resolves.toBeUndefined();
  });

  it.each([{}, { reported: false, eventId: "evt_123" }, { reported: true, eventId: "another" }])(
    "rejects a wrong confirmation: %j",
    async (body) => {
      fetchMock.mockResolvedValue(json(body));
      await expect(api.sendReport(report as ReportRequest)).rejects.toBeInstanceOf(ApiError);
    },
  );
});

describe("analyze", () => {
  const request = analyzeRequest as AnalyzeRequest;
  const sexual = {
    detection: { category: "grooming_signals", severity: "high", explanation: "This asks to keep a secret.", matchedRuleIds: ["grooming_01"] },
    guidance: { whatToDo: "Do not answer, and tell an adult you trust.", resourceIds: ["police"] },
    suggestedResponse: null,
    severeSexualOffense: true,
    confidence: 0.97,
  };

  it.each([
    ["a finding", analyzeFinding],
    ["a clean text", analyzeSafe],
    ["self-harm support", analyzeSupport],
    ["a severe sexual offense", sexual],
  ])("returns the verdict: %s", async (_name, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(api.analyze(request)).resolves.toEqual(body);
  });

  it("sends only source, text and languageHint, even when it gets more", async () => {
    fetchMock.mockResolvedValue(json(analyzeSafe));
    await api.analyze({ ...request, username: "someone", eventId: "evt_1" } as unknown as AnalyzeRequest);
    expect(sent().url).toBe("https://server.test/analyze");
    expect(sent().init?.method).toBe("POST");
    expect(sent().body).toEqual(request);
  });

  const finding = analyzeFinding;
  it.each([
    ["an extra field", { ...analyzeSafe, username: "x" }],
    ["a missing field", { detection: null, guidance: null, suggestedResponse: null, severeSexualOffense: false }],
    ["confidence above 1", { ...analyzeSafe, confidence: 1.2 }],
    ["confidence that is not a number", { ...analyzeSafe, confidence: "high" }],
    ["a clean text with guidance", { ...analyzeSafe, guidance: finding.guidance }],
    ["a clean text flagged as a sexual offense", { ...analyzeSafe, severeSexualOffense: true }],
    ["a finding without guidance", { ...finding, guidance: null }],
    ["an unknown category", { ...finding, detection: { ...finding.detection, category: "spam" } }],
    ["no rule ids", { ...finding, detection: { ...finding.detection, matchedRuleIds: [] } }],
    ["a phone number in the advice", { ...finding, guidance: { ...finding.guidance, whatToDo: "Call 052-123-4567" } }],
    ["a link in the suggested response", { ...finding, suggestedResponse: "See https://example.com" }],
    ["an explanation over 500 characters", { ...finding, detection: { ...finding.detection, explanation: "א".repeat(501) } }],
    ["an unknown contact", { ...finding, guidance: { ...finding.guidance, resourceIds: ["mom"] } }],
    ["the same contact twice", { ...finding, guidance: { ...finding.guidance, resourceIds: ["eran", "eran"] } }],
    ["self-harm with a suggested response", { ...analyzeSupport, suggestedResponse: "Cheer up" }],
    ["self-harm without eran or sahar", { ...analyzeSupport, guidance: { ...analyzeSupport.guidance, resourceIds: ["police"] } }],
    ["a sexual offense on harassment", { ...finding, severeSexualOffense: true }],
    ["a sexual offense with medium severity", { ...sexual, detection: { ...sexual.detection, severity: "medium" } }],
  ])("rejects an invalid answer: %s", async (_name, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(api.analyze(request)).rejects.toBeInstanceOf(ApiError);
  });

  it.each([400, 429, 500])("fails on status %i", async (status) => {
    fetchMock.mockResolvedValue(json({ error: { code: "X", message: "x" } }, status));
    await expect(api.analyze(request)).rejects.toMatchObject({ status });
  });
});

describe("reportIncident (T22)", () => {
  it("posts exactly the contract's fields and accepts 204", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await api.reportIncident({ ...incident, extra: "no" } as typeof incident as never);
    expect(sent().url).toBe("https://server.test/watchlist/incidents");
    expect(sent().body).toEqual(incident);
  });

  it.each([200, 400, 429, 500])("fails on %i", async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }));
    await expect(api.reportIncident(incident as never)).rejects.toBeInstanceOf(ApiError);
  });
});
