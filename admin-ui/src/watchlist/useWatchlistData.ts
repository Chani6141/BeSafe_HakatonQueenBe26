import { useCallback } from "react";
import { ApiError, useApiClient } from "../api";
import { useApiResource } from "../hooks/useApiResource";
import type { AsyncResource } from "../hooks/useAsync";
import type { WatchlistData, WatchlistEntry } from "./types";

/** More pages than this is treated as "not everything loaded" rather than looping for ever. */
export const MAX_WATCHLIST_PAGES = 50;

/**
 * Loads EVERY cursor page of GET /admin/watchlist, so totals are global. A failure on the first page is an
 * error (with retry; a 401 sends the user to sign-in). A failure on a later page keeps what was loaded and
 * reports `complete: false`, so the UI never presents partial totals as global ones.
 */
export function useWatchlistData(): AsyncResource<WatchlistData> {
  const client = useApiClient();
  const load = useCallback(async (): Promise<WatchlistData> => {
    const first = await client.listWatchlist();
    const entries: WatchlistEntry[] = [...first.entries];
    // The same account is only ever listed once, even if the server's pages overlap.
    const result = (complete: boolean): WatchlistData => ({
      entries: [...new Map(entries.map((entry) => [entry.id, entry])).values()],
      complete,
    });
    const seen = new Set<string>();
    let cursor = first.nextCursor;
    let pages = 1;
    while (cursor !== null) {
      if (seen.has(cursor) || pages >= MAX_WATCHLIST_PAGES) return result(false);
      seen.add(cursor);
      try {
        const page = await client.listWatchlist(cursor);
        entries.push(...page.entries);
        cursor = page.nextCursor;
        pages += 1;
      } catch (error) {
        // An expired session still has to reach the guard; anything else keeps the pages already loaded.
        if (error instanceof ApiError && error.status === 401) throw error;
        return result(false);
      }
    }
    return result(true);
  }, [client]);
  return useApiResource(load);
}
