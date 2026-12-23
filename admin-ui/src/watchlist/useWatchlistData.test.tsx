import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ApiClientProvider, ApiError, type ApiClient } from "../api";
import { demoWatchlistEntries } from "../api/demoWatchlist";
import { AuthProvider } from "../auth/AuthProvider";
import { MAX_WATCHLIST_PAGES, useWatchlistData } from "./useWatchlistData";

const page = (from: number, to: number, nextCursor: string | null) => ({ entries: demoWatchlistEntries.slice(from, to), nextCursor });

function setup(listWatchlist: ApiClient["listWatchlist"]) {
  const client = { listWatchlist, checkSession: async () => true } as unknown as ApiClient;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ApiClientProvider client={client}>
      <AuthProvider>{children}</AuthProvider>
    </ApiClientProvider>
  );
  return renderHook(() => useWatchlistData(), { wrapper });
}

describe("useWatchlistData", () => {
  it("follows every cursor so totals are global, and reports complete", async () => {
    const list = vi.fn(async (cursor?: string) => (cursor === undefined ? page(0, 20, "c1") : page(20, 23, null)));
    const { result } = setup(list);
    await waitFor(() => expect(result.current.status).toBe("success"));
    if (result.current.status !== "success") throw new Error("unreachable");
    expect(result.current.data.entries).toHaveLength(23);
    expect(result.current.data.complete).toBe(true);
    expect(list).toHaveBeenNthCalledWith(1);
    expect(list).toHaveBeenNthCalledWith(2, "c1");
  });

  it("a failing later page keeps the loaded entries and is NOT complete", async () => {
    const list = vi.fn(async (cursor?: string) => {
      if (cursor === undefined) return page(0, 20, "c1");
      throw new ApiError(500, "INTERNAL_ERROR", "boom");
    });
    const { result } = setup(list);
    await waitFor(() => expect(result.current.status).toBe("success"));
    if (result.current.status !== "success") throw new Error("unreachable");
    expect(result.current.data).toMatchObject({ complete: false });
    expect(result.current.data.entries).toHaveLength(20);
  });

  it("a failing first page is an error (retry is available)", async () => {
    const list = vi.fn(async () => {
      throw new ApiError(500, "INTERNAL_ERROR", "boom");
    });
    const { result } = setup(list);
    await waitFor(() => expect(result.current.status).toBe("error"));
  });

  it("a repeated cursor stops the loop as incomplete instead of looping for ever", async () => {
    const list = vi.fn(async () => page(0, 20, "same"));
    const { result } = setup(list);
    await waitFor(() => expect(result.current.status).toBe("success"));
    if (result.current.status !== "success") throw new Error("unreachable");
    expect(result.current.data.complete).toBe(false);
    expect(list.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it("stops at the page cap as incomplete, and removes duplicates when pages overlap", async () => {
    let n = 0;
    const list = vi.fn(async () => page(0, 3, `c${++n}`));
    const { result } = setup(list);
    await waitFor(() => expect(result.current.status).toBe("success"));
    if (result.current.status !== "success") throw new Error("unreachable");
    expect(list.mock.calls.length).toBeLessThanOrEqual(MAX_WATCHLIST_PAGES);
    expect(result.current.data.complete).toBe(false);
    expect(result.current.data.entries).toHaveLength(3);
  });
});
