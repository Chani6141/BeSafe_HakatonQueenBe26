import { AdminWatchlistPatchSchema, AdminWatchlistResponseSchema } from "@besafe/shared";
import { describe, expect, it } from "vitest";
import officialPatch from "../../../docs/mocks/admin.watchlist.patch.json";
import officialWatchlist from "../../../docs/mocks/admin.watchlist.response.json";
import { demoWatchlistEntries } from "./demoWatchlist";
import { ApiError, createApiClient, createMockApiClient, createMockTransport, MOCK_PASSWORD, type Transport } from "./index";

const fast = { latencyMs: 0 };

async function signedIn(options: Parameters<typeof createMockApiClient>[0] = {}) {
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

describe("demo watchlist data", () => {
  it("is schema-valid, synthetic and covers every risk band across more than one page", () => {
    const page = { entries: demoWatchlistEntries.slice(0, 20), nextCursor: null };
    expect(AdminWatchlistResponseSchema.safeParse(page).success).toBe(true);
    expect(demoWatchlistEntries.length).toBeGreaterThan(20);
    expect(new Set(demoWatchlistEntries.map((entry) => entry.riskLevel))).toEqual(new Set(["suspected", "high_risk", "critical"]));
    expect(new Set(demoWatchlistEntries.map((entry) => entry.id)).size).toBe(demoWatchlistEntries.length);
  });
});

describe("GET /admin/watchlist", () => {
  it("returns the official mock in the default scenario (and it is schema-valid)", async () => {
    const client = await signedIn();
    const response = await client.listWatchlist();
    expect(response).toEqual(officialWatchlist);
    expect(AdminWatchlistResponseSchema.safeParse(response).success).toBe(true);
  });

  it("pages the demo data 20 at a time with an opaque cursor, without overlaps", async () => {
    const client = await signedIn({ scenario: "demo" });
    const first = await client.listWatchlist();
    expect(first.entries).toHaveLength(20);
    expect(first.nextCursor).not.toBeNull();
    const second = await client.listWatchlist(first.nextCursor!);
    expect(second.entries).toHaveLength(demoWatchlistEntries.length - 20);
    expect(second.nextCursor).toBeNull();
    const ids = [...first.entries, ...second.entries].map((entry) => entry.id);
    expect(new Set(ids).size).toBe(demoWatchlistEntries.length);
  });

  it("rejects an unknown cursor with 400, a missing session with 401, and the error scenario with 500", async () => {
    const client = await signedIn({ scenario: "demo" });
    expect((await rejection(client.listWatchlist("nope"))).status).toBe(400);
    expect((await rejection(createMockApiClient(fast).listWatchlist())).status).toBe(401);
    expect((await rejection((await signedIn({ scenario: "error" })).listWatchlist())).status).toBe(500);
  });

  it("empty scenario has no entries", async () => {
    const client = await signedIn({ scenario: "empty" });
    await expect(client.listWatchlist()).resolves.toEqual({ entries: [], nextCursor: null });
  });

  it("rejects a response that does not match the schema", async () => {
    const transport: Transport = async () => ({ status: 200, body: { entries: [{ id: "x", username: "has space" }], nextCursor: null } });
    const error = await rejection(createApiClient(transport).listWatchlist());
    expect(error.code).toBe("INVALID_RESPONSE");
  });

  it("sends the cursor as a query value and nothing else", async () => {
    const seen: unknown[] = [];
    const transport: Transport = async (request) => {
      seen.push(request);
      return { status: 200, body: { entries: [], nextCursor: null } };
    };
    await createApiClient(transport).listWatchlist("abc");
    await createApiClient(transport).listWatchlist();
    expect(seen).toEqual([
      { method: "GET", path: "/admin/watchlist", query: { cursor: "abc" } },
      { method: "GET", path: "/admin/watchlist", query: {} },
    ]);
  });
});

describe("PATCH /admin/watchlist", () => {
  it("the official patch mock is valid and removes the entry from the next GET", async () => {
    expect(AdminWatchlistPatchSchema.safeParse(officialPatch).success).toBe(true);
    const client = await signedIn();
    await expect(client.updateWatchlist({ id: officialPatch.id, action: "dismiss" })).resolves.toBeUndefined();
    await expect(client.listWatchlist()).resolves.toEqual({ entries: [], nextCursor: null });
  });

  it("dismiss and remove both take an entry off the list; the others stay", async () => {
    const client = await signedIn({ scenario: "demo" });
    await client.updateWatchlist({ id: "entry_1", action: "dismiss" });
    await client.updateWatchlist({ id: "entry_2", action: "remove" });
    const first = await client.listWatchlist();
    expect(first.entries.map((entry) => entry.id)).not.toContain("entry_1");
    expect(first.entries.map((entry) => entry.id)).not.toContain("entry_2");
    expect(first.entries[0]!.id).toBe("entry_3");
  });

  it("unknown id is 404, a bad body (including a confirm action) is 400, no session is 401, saveError is 500", async () => {
    const client = await signedIn({ scenario: "demo" });
    expect((await rejection(client.updateWatchlist({ id: "missing", action: "remove" }))).status).toBe(404);
    expect((await rejection(createMockApiClient(fast).updateWatchlist({ id: "entry_1", action: "remove" }))).status).toBe(401);
    expect((await rejection((await signedIn({ scenario: "saveError" })).updateWatchlist({ id: "entry_1", action: "remove" }))).status).toBe(500);
    // Straight to the transport: "confirm" is not an action in the contract, so the mock answers 400.
    const transport = createMockTransport({ ...fast, scenario: "demo", signedIn: true });
    expect((await transport({ method: "PATCH", path: "/admin/watchlist", body: { id: "entry_1", action: "confirm" } })).status).toBe(400);
  });
});
