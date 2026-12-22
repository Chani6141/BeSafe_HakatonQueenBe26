import officialRules from "../../../docs/mocks/admin.rules.response.json";
import error401 from "../../../docs/mocks/error-401.json";
import error500 from "../../../docs/mocks/error-500.json";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./errors";
import { createApiClient } from "./client";
import { createFetchTransport } from "./fetchTransport";

type Call = { url: string; init: RequestInit };

/** A fetch that records what it was asked and answers with the next prepared Response. */
function fakeFetch(...answers: (Response | Error)[]) {
  const calls: Call[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init: init ?? {} });
    const answer = answers.shift();
    if (answer === undefined) throw new Error("unexpected extra request");
    if (answer instanceof Error) throw answer;
    return answer;
  }) as typeof fetch;
  return { fetchFn, calls };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

afterEach(() => vi.useRealTimers());

describe("createFetchTransport: what is sent", () => {
  it("uses a relative same-origin URL with the query as text, and sends the cookie only to this origin", async () => {
    const { fetchFn, calls } = fakeFetch(json(200, { total: 0, items: [] }));
    await createFetchTransport({ fetch: fetchFn })({
      method: "GET",
      path: "/admin/reports",
      query: { reportedOnly: "true", from: "2026-12-01T00:00:00.000Z", ruleId: "a b&c" },
    });
    expect(calls).toHaveLength(1);
    const { url, init } = calls[0];
    expect(url.startsWith("/admin/reports?")).toBe(true);
    const search = new URL(url, "https://same.example").searchParams;
    expect(Object.fromEntries(search)).toEqual({ reportedOnly: "true", from: "2026-12-01T00:00:00.000Z", ruleId: "a b&c" });
    expect(init.method).toBe("GET");
    expect(init.credentials).toBe("same-origin");
    expect(init.redirect).toBe("error");
    expect(init.body).toBeUndefined();
    expect(init.headers).toEqual({ Accept: "application/json" });
  });

  it("adds no query string when there is none, and keeps the path as given", async () => {
    const { fetchFn, calls } = fakeFetch(json(200, {}), json(200, {}));
    const transport = createFetchTransport({ fetch: fetchFn });
    await transport({ method: "GET", path: "/admin/rules" });
    await transport({ method: "GET", path: "/admin/stats", query: {} });
    expect(calls.map((call) => call.url)).toEqual(["/admin/rules", "/admin/stats"]);
  });

  it("sends a JSON body with its content type, and only when there is one", async () => {
    const { fetchFn, calls } = fakeFetch(new Response(null, { status: 204 }), json(200, {}));
    const transport = createFetchTransport({ fetch: fetchFn });
    await transport({ method: "POST", path: "/admin/session", body: { password: "p w" } });
    await transport({ method: "PATCH", path: "/admin/rules/rule_12", body: { active: false } });
    expect(calls[0].init.method).toBe("POST");
    expect(calls[0].init.body).toBe('{"password":"p w"}');
    expect(calls[0].init.headers).toEqual({ Accept: "application/json", "Content-Type": "application/json" });
    expect(calls[1].init.method).toBe("PATCH");
    expect(calls[1].init.body).toBe('{"active":false}');
  });

  it("never touches cookies or storage itself", async () => {
    const before = document.cookie;
    const { fetchFn, calls } = fakeFetch(new Response(null, { status: 204 }));
    await createFetchTransport({ fetch: fetchFn })({ method: "POST", path: "/admin/session", body: { password: "x" } });
    expect(document.cookie).toBe(before);
    expect(JSON.stringify(calls[0].init.headers).toLowerCase()).not.toContain("cookie");
    expect(JSON.stringify(calls[0].init.headers).toLowerCase()).not.toContain("authorization");
  });

  it("can be prefixed with a base URL", async () => {
    const { fetchFn, calls } = fakeFetch(json(200, {}));
    await createFetchTransport({ fetch: fetchFn, baseUrl: "https://api.example" })({ method: "GET", path: "/admin/rules" });
    expect(calls[0].url).toBe("https://api.example/admin/rules");
  });
});

describe("createFetchTransport: what comes back", () => {
  it("returns only the status for 204, without reading a body", async () => {
    const response = new Response(null, { status: 204 });
    const text = vi.spyOn(response, "text");
    const { fetchFn } = fakeFetch(response);
    expect(await createFetchTransport({ fetch: fetchFn })({ method: "DELETE", path: "/admin/session" })).toEqual({ status: 204 });
    expect(text).not.toHaveBeenCalled();
  });

  it("returns status and parsed JSON for success and for error answers", async () => {
    const { fetchFn } = fakeFetch(json(200, officialRules), json(401, error401), json(500, error500));
    const transport = createFetchTransport({ fetch: fetchFn });
    expect(await transport({ method: "GET", path: "/admin/rules" })).toEqual({ status: 200, body: officialRules });
    expect(await transport({ method: "GET", path: "/admin/rules" })).toEqual({ status: 401, body: error401 });
    expect(await transport({ method: "GET", path: "/admin/rules" })).toEqual({ status: 500, body: error500 });
  });

  it("returns no body for an empty or non-JSON answer (a proxy error page, for example)", async () => {
    const { fetchFn } = fakeFetch(
      new Response("", { status: 200 }),
      new Response("<html>Bad gateway</html>", { status: 502, headers: { "Content-Type": "text/html" } }),
    );
    const transport = createFetchTransport({ fetch: fetchFn });
    expect(await transport({ method: "GET", path: "/admin/rules" })).toEqual({ status: 200 });
    expect(await transport({ method: "GET", path: "/admin/rules" })).toEqual({ status: 502 });
  });

  it("rejects when the network fails, and clears its timer either way", async () => {
    vi.useFakeTimers();
    const { fetchFn } = fakeFetch(new TypeError("Failed to fetch"), json(200, {}));
    const transport = createFetchTransport({ fetch: fetchFn });
    await expect(transport({ method: "GET", path: "/admin/rules" })).rejects.toThrow("Failed to fetch");
    expect(vi.getTimerCount()).toBe(0);
    await transport({ method: "GET", path: "/admin/rules" });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up after the timeout by aborting the request", async () => {
    let aborted = false;
    const fetchFn = ((_: RequestInfo | URL, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          aborted = true;
          reject(new DOMException("Aborted", "AbortError"));
        });
      })) as typeof fetch;
    await expect(createFetchTransport({ fetch: fetchFn, timeoutMs: 20 })({ method: "GET", path: "/admin/rules" })).rejects.toThrow();
    expect(aborted).toBe(true);
  });
});

describe("the Admin API client over the real transport", () => {
  const client = (...answers: (Response | Error)[]) => {
    const { fetchFn, calls } = fakeFetch(...answers);
    return { api: createApiClient(createFetchTransport({ fetch: fetchFn })), calls };
  };

  it("signs in on 204 and signs out on 204", async () => {
    const { api, calls } = client(new Response(null, { status: 204 }), new Response(null, { status: 204 }));
    await expect(api.login("team-password")).resolves.toBeUndefined();
    await expect(api.logout()).resolves.toBeUndefined();
    expect(calls.map((call) => `${call.init.method} ${call.url}`)).toEqual(["POST /admin/session", "DELETE /admin/session"]);
  });

  it("turns the official 401 body into an ApiError, for sign-in and for data requests", async () => {
    const { api } = client(json(401, error401), json(401, error401));
    await expect(api.login("wrong")).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
    await expect(api.listRules()).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });
  });

  it("validates a good answer against the official schema and rejects a bad one", async () => {
    const { api } = client(json(200, officialRules), json(200, { items: [{ nonsense: true }] }), json(200, "not an object"));
    expect((await api.listRules()).items).toHaveLength(officialRules.items.length);
    await expect(api.listRules()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
    await expect(api.listRules()).rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });

  it("reports server errors, proxy pages and network failures with the right codes", async () => {
    const { api } = client(
      json(500, error500),
      new Response("<html>Bad gateway</html>", { status: 502 }),
      new TypeError("Failed to fetch"),
      json(200, { total: 0, items: [] }),
    );
    await expect(api.listRules()).rejects.toMatchObject({ status: 500, code: "INTERNAL_ERROR" });
    await expect(api.listRules()).rejects.toMatchObject({ status: 502, code: "INVALID_RESPONSE" });
    const network = await api.listRules().catch((error: unknown) => error);
    expect(network).toBeInstanceOf(ApiError);
    expect(network).toMatchObject({ status: 0, code: "NETWORK" });
    expect(await api.listReports({ reportedOnly: false, limit: 5, offset: 10 })).toEqual({ total: 0, items: [] });
  });

  it("sends the reports filters as the contract's text, and encodes a rule id in the path", async () => {
    const rule = officialRules.items[0];
    const { api, calls } = client(json(200, { total: 0, items: [] }), json(200, rule), json(200, { flagCount: 0 }));
    await api.listReports({ reportedOnly: true, limit: 20, offset: 0, severity: "high" });
    await api.updateRule("a/b c", { active: false });
    await api.getStats({}).catch(() => undefined);
    const search = Object.fromEntries(new URL(calls[0].url, "https://same.example").searchParams);
    expect(search).toEqual({ reportedOnly: "true", limit: "20", offset: "0", severity: "high" });
    expect(calls[1].url).toBe("/admin/rules/a%2Fb%20c");
    expect(calls[1].init.body).toBe('{"active":false}');
    expect(calls[2].url).toBe("/admin/stats");
  });
});
