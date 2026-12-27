import { CategorySchema, SeveritySchema, type AdminRule, type Category, type Severity } from "@besafe/shared";
import { rulesListPath, rulesPageFromState } from "./pagination";

/** The categories and severities come from the shared schema, so a new one shows up here by itself. */
export const CATEGORY_OPTIONS: readonly Category[] = CategorySchema.options;
export const SEVERITY_OPTIONS: readonly Severity[] = SeveritySchema.options;
export const STATUS_OPTIONS = ["active", "inactive"] as const;
export type StatusFilter = (typeof STATUS_OPTIONS)[number];

/** Longest rule ID the search accepts (the same limit as a rule ID itself). */
const MAX_QUERY = 64;

export interface RulesFilters {
  /** What was typed, as typed (matching ignores surrounding spaces and case). */
  q: string;
  category: Category | "";
  severity: Severity | "";
  status: StatusFilter | "";
}

export const NO_FILTERS: RulesFilters = { q: "", category: "", severity: "", status: "" };

function oneOf<T extends string>(options: readonly T[], value: string | null): T | "" {
  return value !== null && (options as readonly string[]).includes(value) ? (value as T) : "";
}

/** The filters an address asks for. Anything it does not recognize means "no filter" for that field. */
export function parseFilters(search: string | URLSearchParams): RulesFilters {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  return {
    q: (params.get("q") ?? "").slice(0, MAX_QUERY),
    category: oneOf(CATEGORY_OPTIONS, params.get("category")),
    severity: oneOf(SEVERITY_OPTIONS, params.get("severity")),
    status: oneOf(STATUS_OPTIONS, params.get("status")),
  };
}

export function hasFilters(filters: RulesFilters): boolean {
  return filters.q.trim() !== "" || filters.category !== "" || filters.severity !== "" || filters.status !== "";
}

/** One rule against all the filters (AND). The severity is the rule's own, never derived from its category. */
export function matchesFilters(rule: AdminRule, filters: RulesFilters): boolean {
  const query = filters.q.trim().toLowerCase();
  return (
    (query === "" || rule.ruleId.toLowerCase().includes(query)) &&
    (filters.category === "" || rule.category === filters.category) &&
    (filters.severity === "" || rule.severity === filters.severity) &&
    (filters.status === "" || (filters.status === "active") === rule.active)
  );
}

/** The matching rules, in the order given (the server's order). */
export function applyFilters(rules: readonly AdminRule[], filters: RulesFilters): AdminRule[] {
  return rules.filter((rule) => matchesFilters(rule, filters));
}

/**
 * The address with some filters changed. Other parameters stay; empty values are removed; and the page
 * is dropped, because a different filter means a different list, which starts on its first page.
 */
export function withFilters(current: URLSearchParams, patch: Partial<RulesFilters>): URLSearchParams {
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || (key === "q" ? value.trim() === "" : value === "")) next.delete(key);
    else next.set(key, value);
  }
  next.delete("page");
  return next;
}

export function withoutFilters(current: URLSearchParams): URLSearchParams {
  return withFilters(current, { q: "", category: "", severity: "", status: "" });
}

/** The page parameter, the filters and nothing else: what is safe to carry to the editor and back. */
function sanitizeSearch(search: string): string {
  const params = new URLSearchParams(search);
  const filters = parseFilters(params);
  const clean = new URLSearchParams();
  if (filters.q.trim() !== "") clean.set("q", filters.q);
  if (filters.category) clean.set("category", filters.category);
  if (filters.severity) clean.set("severity", filters.severity);
  if (filters.status) clean.set("status", filters.status);
  const page = params.get("page");
  if (page !== null && /^[1-9]\d{0,8}$/.test(page)) clean.set("page", page);
  return clean.toString();
}

/**
 * Where the editor goes back to: the list as it was left (filters and page), from the navigation state.
 * Older state that only knows a page number still works.
 */
export function rulesListPathFromState(state: unknown): string {
  const search = (state as { rulesSearch?: unknown } | null)?.rulesSearch;
  const clean = typeof search === "string" ? sanitizeSearch(search) : "";
  return clean ? `/rules?${clean}` : rulesListPath(rulesPageFromState(state));
}
