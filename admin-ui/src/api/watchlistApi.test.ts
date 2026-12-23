import { describe, expect, it, vi } from "vitest";
import officialPatch from "../../../docs/mocks/admin.watchlist.patch.json";
import officialWatchlist from "../../../docs/mocks/admin.watchlist.response.json";
import { ApiError, createApiClient, createMockApiClient, MOCK_PASSWORD, type Transport } from "./index";

const fast = { latencyMs: 0 };

async function signedInClient(options: Parameters<typeof createMockApiClient>[0] = {}) {
  const client = createMockApiClient({ ...fast, ...options });
  await client.login(MOCK_PASSWORD);
  return client;
}

async function rejection(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected the promise to reject");
}

describe("listWatchlist (GET /admin/watchlist)", () => {
  it("sends the cursor only when given, and validates the body", async () => {
    const transport = vi.fn<Transport>().mockResolvedValue({ status: 200, body: officialWatchlist });
    const client = createApiClient(transport);
    expect(await client.listWatchlist()).toEqual(officialWatchlist);
    expect(transport).toHaveBeenLastCalledWith({ method: "GET", path: "/admin/watchlist", query: {} });
    await client.listWatchlist("wl_20");
    expect(transport).toHaveBeenLastCalledWith({ method: "GET", path: "/admin/watchlist", query: { cursor: "wl_20" } });
  });

  it("rejects a body whose risk level does not match its confidence", async () => {
    const bad = { ...officialWatchlist, entries: [{ ...officialWatchlist.entries[0], riskLevel: "suspected" }] };
    const error = await rejection(createApiClient(async () => ({ status: 200, body: bad })).listWatchlist());
    expect(error.code).toBe("INVALID_RESPONSE");
  });

  it("reports the server's 403 by status", async () => {
    const forbidden = { status: 403, body: { error: { code: "FORBIDDEN", message: "Access denied." } } };
    expect((await rejection(createApiClient(async () => forbidden).listWatchlist())).status).toBe(403);
  });

  it("default scenario is the official mock; demo pages through 23 entries", async () => {
    expect(await (await signedInClient()).listWatchlist()).toEqual(officialWatchlist);
    const demo = await signedInClient({ scenario: "demo" });
    const first = await demo.listWatchlist();
    expect(first.entries).toHaveLength(20);
    const second = await demo.listWatchlist(first.nextCursor!);
    expect(second.entries).toHaveLength(3);
    expect(second.nextCursor).toBeNull();
  });

  it("needs a session; watchlistDenied answers 403", async () => {
    expect((await rejection(createMockApiClient(fast).listWatchlist())).status).toBe(401);
    expect((await rejection((await signedInClient({ scenario: "watchlistDenied" })).listWatchlist())).status).toBe(403);
  });
});

describe("updateWatchlist (PATCH /admin/watchlist)", () => {
  it("sends exactly the official body and resolves on 204", async () => {
    const transport = vi.fn<Transport>().mockResolvedValue({ status: 204 });
    await createApiClient(transport).updateWatchlist(officialPatch.id, officialPatch.action as "dismiss");
    expect(transport).toHaveBeenCalledWith({ method: "PATCH", path: "/admin/watchlist", body: officialPatch });
  });

  it("takes the entry off the mock list; a second try is 404", async () => {
    const client = await signedInClient({ scenario: "demo" });
    await client.updateWatchlist("wl_01", "remove");
    expect((await client.listWatchlist()).entries.map((entry) => entry.id)).not.toContain("wl_01");
    expect((await rejection(client.updateWatchlist("wl_01", "dismiss"))).status).toBe(404);
  });
});
