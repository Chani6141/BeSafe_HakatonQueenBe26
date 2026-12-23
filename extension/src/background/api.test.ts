import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventRequest, ReportRequest } from "@besafe/shared";
import rules from "../../../docs/mocks/rules.response.json";
import event from "../../../docs/mocks/event.request.json";
import report from "../../../docs/mocks/report.request.json";
import confirmation from "../../../docs/mocks/report.confirmation.json";
import analysis from "../../../docs/mocks/analyze.response.json";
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

describe("analyze", () => {
  const request = { source: "dm_draft", text: "hello there", languageHint: "en" } as const;

  it("posts only source, text and languageHint, and returns a valid answer", async () => {
    fetchMock.mockResolvedValue(json(analysis));
    await expect(api.analyze({ ...request, username: "x" } as typeof request)).resolves.toEqual(analysis);
    expect(sent().url).toBe("https://server.test/analyze");
    expect(sent().init?.method).toBe("POST");
    expect(sent().body).toEqual(request);
  });

  it.each([
    ["wrong shape", { detection: "yes" }],
    ["missing fields", {}],
    ["unknown extra field", { ...analysis, extra: 1 }],
  ])("rejects an invalid answer: %s", async (_name, body) => {
    fetchMock.mockResolvedValue(json(body));
    await expect(api.analyze(request)).rejects.toMatchObject({ name: "ApiError", status: 200 });
  });

  it.each([404, 500])("status %i becomes an ApiError", async (status) => {
    fetchMock.mockResolvedValue(json({}, status));
    await expect(api.analyze(request)).rejects.toMatchObject({ name: "ApiError", status });
  });

  it("no connection becomes an ApiError", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    await expect(api.analyze(request)).rejects.toMatchObject({ name: "ApiError", status: null });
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
