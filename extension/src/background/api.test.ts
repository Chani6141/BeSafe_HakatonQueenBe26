import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventRequest, ReportRequest } from "@besafe/shared";
import rules from "../../../docs/mocks/rules.response.json";
import event from "../../../docs/mocks/event.request.json";
import report from "../../../docs/mocks/report.request.json";
import confirmation from "../../../docs/mocks/report.confirmation.json";
import analysis from "../../../docs/mocks/analyze.response.json";
import { readWatchlistToken } from "../config";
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
  const request = { source: "comment", text: "hello there", languageHint: "en" } as const;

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

describe("analyze outbound masking", () => {
  const send = async (text: string, source: "comment" | "post" | "dm_incoming" = "comment") => {
    fetchMock.mockResolvedValue(json(analysis));
    await api.analyze({ source, text, languageHint: "en" });
    return sent().body as { source: string; text: string; languageHint: string };
  };

  it("masks an email address", async () => {
    const body = await send("write me at jane.doe@example.com please");
    expect(body.text).toBe("write me at [REDACTED] please");
  });

  it.each(["050-123-4567", "0501234567", "+972 50 123 4567", "+972-50-1234567", "(03) 123 4567"])("masks the phone number %s", async (phone) => {
    const body = await send(`call ${phone} now`);
    expect(body.text).toBe("call [REDACTED] now");
  });

  it("masks an @username", async () => {
    const body = await send("follow @some_user.name today");
    expect(body.text).toBe("follow [REDACTED] today");
  });

  it("masks inside Hebrew RTL text, including bidi marks", async () => {
    const body = await send("תתקשר אליי \u200f050\u200f-123\u200f-4567\u200f עכשיו או ל- @dana_il");
    expect(body.text).not.toMatch(/\d/);
    expect(body.text).not.toContain("dana_il");
    expect(body.text).toContain("תתקשר אליי");
    expect(body.text).toContain("[REDACTED]");
  });

  it("keeps emoji text intact", async () => {
    const body = await send("hello \u{1F600}\u{1F44D} friend");
    expect(body.text).toBe("hello \u{1F600}\u{1F44D} friend");
  });

  it("masks first, then limits to 5000 code points", async () => {
    const email = "a@b.example.com";
    const body = await send(`${"x".repeat(4985)} ${email} tail`);
    expect(body.text).not.toContain("example.com");
    expect(body.text).not.toContain("@");
    expect(Array.from(body.text).length).toBeLessThanOrEqual(5000);
    expect(body.text.startsWith("x".repeat(4985))).toBe(true);
    expect(body.text).toContain("[REDACTED]");
  });

  it("counts code points, not UTF-16 units, for the limit", async () => {
    const body = await send("\u{1F600}".repeat(6000));
    expect(Array.from(body.text)).toHaveLength(5000);
  });

  it("sends exactly source, text and languageHint", async () => {
    const body = await send("hello", "dm_incoming");
    expect(Object.keys(body).sort()).toEqual(["languageHint", "source", "text"]);
  });

  it("never sends the raw text anywhere in the request, and never logs it", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((name) => vi.spyOn(console, name).mockImplementation(() => {}));
    await send("secret mail me@private.example 0501234567 @hidden_name");
    const [url, init] = fetchMock.mock.calls[0]!;
    const everything = JSON.stringify([url, init]);
    for (const raw of ["me@private.example", "0501234567", "hidden_name"]) expect(everything).not.toContain(raw);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });

  it("does not send blank text, or text that is only whitespace", async () => {
    for (const text of ["", "   \n\t "]) {
      await expect(api.analyze({ source: "comment", text, languageHint: "en" })).rejects.toMatchObject({ name: "ApiError", status: 400 });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a draft too (T22), masked like every text", async () => {
    fetchMock.mockResolvedValue(Response.json(analysis));
    await api.analyze({ source: "dm_draft", text: "call 050-123-4567", languageHint: "en" });
    expect(sent().body).toEqual({ source: "dm_draft", text: "call [REDACTED]", languageHint: "en" });
  });
});

describe("reportIncident (T22)", () => {
  const incident = {
    source: "dm_incoming", text: "secret words", languageHint: "en", eventId: "evt_9", username: "demo_suspect",
  } as const;
  const token = "A".repeat(40) + "b-_";
  const api = createApi("https://server.test/", { watchlistToken: token });

  it("sends the watchlist token as a Bearer header", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await api.reportIncident(incident);
    expect(sent().headers.get("Authorization")).toBe(`Bearer ${token}`);
  });

  it("without a token sends nothing at all: the watchlist is off", async () => {
    await expect(createApi("https://server.test/", { watchlistToken: null }).reportIncident(incident)).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("the token goes to no other route", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await api.sendEvent(event as EventRequest);
    expect(sent().headers.has("Authorization")).toBe(false);
  });

  it("the token is not in the error message", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 401 }));
    const error = await api.reportIncident(incident).catch((failure: unknown) => failure);
    expect(error).toMatchObject({ status: 401 });
    expect(String((error as Error).message)).not.toContain(token);
  });

  it("posts exactly the contract's fields and accepts 204", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await api.reportIncident({ ...incident, extra: "no" } as never);
    expect(sent().url).toBe("https://server.test/watchlist/incidents");
    expect(sent().body).toEqual(incident);
  });

  it("masks the text, but keeps the username field", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await api.reportIncident({ ...incident, text: "call 050-123-4567 @someone" });
    expect(sent().body).toEqual({ ...incident, text: "call [REDACTED] [REDACTED]" });
  });

  it("never sends a draft", async () => {
    await expect(api.reportIncident({ ...incident, source: "dm_draft" } as never)).rejects.toMatchObject({ status: 400 });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([200, 400, 404, 429, 500])("fails on %i", async (status) => {
    fetchMock.mockResolvedValue(new Response(null, { status }));
    await expect(api.reportIncident(incident)).rejects.toBeInstanceOf(ApiError);
  });
});

describe("readWatchlistToken", () => {
  it("accepts 43-128 base64url characters", () => {
    expect(readWatchlistToken("a".repeat(43))).toBe("a".repeat(43));
    expect(readWatchlistToken(` ${"Z9_-".repeat(32)} `)).toBe("Z9_-".repeat(32));
  });

  it.each([undefined, "", "a".repeat(42), "a".repeat(129), `${"a".repeat(42)}=`, `${"a".repeat(42)}+`])("%s is null", (value) => {
    expect(readWatchlistToken(value)).toBeNull();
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
