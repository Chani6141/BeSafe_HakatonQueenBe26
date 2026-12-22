/** Rows per page on every list (Rules and Reports). The Reports screen asks the server for this many. */
export const PAGE_SIZE = 10;

/** How many pages a total makes. Zero results is zero pages. */
export function pageCount(total: number): number {
  return Math.ceil(total / PAGE_SIZE);
}

/** The page (0-based) kept within what exists: never below the first page, never past the last. */
export function clampPage(page: number, total: number): number {
  return Math.min(Math.max(page, 0), Math.max(pageCount(total) - 1, 0));
}

/** The items of one page of an already ordered list. */
export function pageItems<T>(items: readonly T[], page: number): T[] {
  return items.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
}

/** The numbers shown in "Showing 11–20 of 44": 1-based, from the first item to the last item of this page. */
export function pageRange(page: number, shown: number): { from: number; to: number } {
  return { from: page * PAGE_SIZE + 1, to: page * PAGE_SIZE + shown };
}

/** Up to this many pages, every page number is shown. */
const MAX_ALL_PAGES = 7;

/** The page numbers (0-based) to show as buttons: the ends and a few around the current page; `null` is a gap. */
export function pageWindow(current: number, pages: number): (number | null)[] {
  // A few pages are all shown; only a long list needs gaps.
  if (pages <= MAX_ALL_PAGES) return Array.from({ length: pages }, (_, page) => page);
  const wanted = new Set([0, pages - 1, current - 1, current, current + 1]);
  const shown = [...wanted].filter((page) => page >= 0 && page < pages).sort((a, b) => a - b);
  const result: (number | null)[] = [];
  shown.forEach((page, index) => {
    if (index > 0 && page - shown[index - 1]! > 1) result.push(null);
    result.push(page);
  });
  return result;
}

/**
 * Where the Rules list is, as a URL: the page is kept in the address (`?page=3`, 1-based) so a reload,
 * the browser's Back button and the way back from the rule editor all land on the same page.
 */
export function rulesListPath(page: number): string {
  return page > 0 ? `/rules?page=${page + 1}` : "/rules";
}

/** The page (0-based) the address asks for. Anything that is not a whole number from 1 up means the first page. */
export function pageFromSearch(search: string): number {
  const value = new URLSearchParams(search).get("page");
  return value !== null && /^[1-9]\d{0,8}$/.test(value) ? Number(value) - 1 : 0;
}

/** The Rules page (0-based) the editor was opened from, handed over in the navigation state; the first page if none. */
export function rulesPageFromState(state: unknown): number {
  const page = (state as { rulesPage?: unknown } | null)?.rulesPage;
  return typeof page === "number" && Number.isInteger(page) && page > 0 && page < 1_000_000_000 ? page : 0;
}
