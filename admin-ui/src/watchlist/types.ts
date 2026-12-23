import type { AdminWatchlistPatch, AdminWatchlistResponse } from "@besafe/shared";

export type WatchlistEntry = AdminWatchlistResponse["entries"][number];
export type WatchlistAction = AdminWatchlistPatch["action"];

/** Every cursor page of GET /admin/watchlist, merged. `complete` is false when a later page could not be loaded. */
export type WatchlistData = { entries: WatchlistEntry[]; complete: boolean };

export type OverviewProps = { entries: WatchlistEntry[]; complete: boolean };

export type AccountsProps = {
  entries: WatchlistEntry[];
  complete: boolean;
  /** `trigger` is the element that opened the drawer, so focus can return to it when the drawer closes. */
  onOpen: (entry: WatchlistEntry, trigger: HTMLElement | null) => void;
};

export type DrawerProps = {
  entry: WatchlistEntry;
  /** Where focus goes back to after closing (the row button that opened the drawer), when it still exists. */
  returnFocusTo: HTMLElement | null;
  onClose: () => void;
  /** Resolves when the server accepted the action (the page then refreshes the list and closes the drawer). Rejects with ApiError. */
  onAction: (action: WatchlistAction) => Promise<void>;
};
