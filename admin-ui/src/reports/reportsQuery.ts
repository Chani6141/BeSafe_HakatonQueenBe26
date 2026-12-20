import type { AdminReportsQuery, Severity, Source } from "@besafe/shared";

/** Rows per page. The contract allows 1-100 and defaults to 20; the screen always asks for this many. */
export const PAGE_SIZE = 20;

/** What the person chose on the screen. Dates are the plain "YYYY-MM-DD" text of the date inputs. */
export type ReportsForm = {
  /** "user" = only events a user reported (the default); "all" = every flag, including automatic ones. */
  view: "user" | "all";
  ruleId: string;
  severity: "" | Severity;
  source: "" | Source;
  from: string;
  to: string;
};

export const EMPTY_FILTERS = { ruleId: "", severity: "", source: "", from: "", to: "" } as const;
export const INITIAL_FORM: ReportsForm = { view: "user", ...EMPTY_FILTERS };

export type DateProblem = "invalid" | "range";

/** The calendar day of a "YYYY-MM-DD" text in the viewer's own time zone, or null when it is not a real date. */
function localDay(text: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 1970 || year > 2100) return null;
  const check = new Date(year, month - 1, day);
  // `new Date(2026, 1, 31)` rolls over to March: a round trip catches impossible days.
  if (check.getFullYear() !== year || check.getMonth() !== month - 1 || check.getDate() !== day) return null;
  return { year, month, day };
}

/** UTC text with a trailing Z, without milliseconds, as the contract's timestamps are written. */
function toUtc(date: Date): string {
  return date.toISOString().replace(".000Z", "Z");
}

/**
 * The contract's range is `from` inclusive and `to` EXCLUSIVE, in UTC. The person picks whole days in
 * their own time zone, and "to" is the last day they want to see, so:
 *   from = the start of the "from" day, to = the start of the day AFTER the "to" day.
 */
export function dateRange(form: Pick<ReportsForm, "from" | "to">): { from?: string; to?: string } | { problem: DateProblem } {
  const range: { from?: string; to?: string } = {};
  let first: Date | undefined;
  let last: Date | undefined;
  if (form.from !== "") {
    const day = localDay(form.from);
    if (!day) return { problem: "invalid" };
    first = new Date(day.year, day.month - 1, day.day);
    range.from = toUtc(first);
  }
  if (form.to !== "") {
    const day = localDay(form.to);
    if (!day) return { problem: "invalid" };
    last = new Date(day.year, day.month - 1, day.day + 1);
    range.to = toUtc(last);
  }
  // Same day is fine (from < the next day's start); a "from" after the "to" day is the person's mistake.
  if (first && last && first.getTime() >= last.getTime()) return { problem: "range" };
  return range;
}

/** The problem with the chosen dates, or null when they can be sent. */
export function dateProblem(form: Pick<ReportsForm, "from" | "to">): DateProblem | null {
  const range = dateRange(form);
  return "problem" in range ? range.problem : null;
}

/**
 * The request for one page of a form, or null while its dates are wrong. Only chosen filters are
 * included; `reportedOnly` is sent explicitly so the two views are never decided by a default.
 */
export function buildQuery(form: ReportsForm, page: number): AdminReportsQuery | null {
  const range = dateRange(form);
  if ("problem" in range) return null;
  const query: AdminReportsQuery = { reportedOnly: form.view === "user", limit: PAGE_SIZE, offset: page * PAGE_SIZE };
  if (form.ruleId !== "") query.ruleId = form.ruleId;
  if (form.severity !== "") query.severity = form.severity;
  if (form.source !== "") query.source = form.source;
  if (range.from) query.from = range.from;
  if (range.to) query.to = range.to;
  return query;
}

/** How many pages the server's own `total` makes. Zero results is zero pages. */
export function pageCount(total: number): number {
  return Math.ceil(total / PAGE_SIZE);
}

/** The page numbers (0-based) to show as buttons: the ends and a few around the current page; `null` is a gap. */
export function pageWindow(current: number, pages: number): (number | null)[] {
  const wanted = new Set([0, pages - 1, current - 1, current, current + 1]);
  const shown = [...wanted].filter((page) => page >= 0 && page < pages).sort((a, b) => a - b);
  const result: (number | null)[] = [];
  shown.forEach((page, index) => {
    if (index > 0 && page - shown[index - 1]! > 1) result.push(null);
    result.push(page);
  });
  return result;
}
