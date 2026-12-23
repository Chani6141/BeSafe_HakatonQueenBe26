import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import type { AdminRule } from "@besafe/shared";
import { useApiClient } from "../api";
import { PageHeader } from "../components/dashboard/PageHeader";
import { Keywords } from "../components/Keywords";
import { Pagination } from "../components/Pagination";
import { CheckIcon } from "../components/icons";
import { ToggleSwitch } from "../components/ToggleSwitch";
import { SeverityPill } from "../components/SeverityPill";
import { AsyncView } from "../components/states/AsyncView";
import { EmptyState } from "../components/states/EmptyState";
import { useAuth } from "../auth/AuthProvider";
import { failureKind, isSessionExpired, type FailureKind } from "../editor/saveFailure";
import { useApiResource } from "../hooks/useApiResource";
import { useLanguage } from "../i18n/LanguageProvider";
import { clampPage, pageFromSearch, pageItems, pageRange } from "../pagination";
import {
  CATEGORY_OPTIONS,
  SEVERITY_OPTIONS,
  applyFilters,
  hasFilters,
  matchesFilters,
  parseFilters,
  withFilters,
  withoutFilters,
  type RulesFilters,
} from "../rulesFilters";
import "./RulesPage.css";

/** How long the "saved" notice stays, and how long its fade-out takes (see RulesPage.css). */
const SAVED_NOTICE_MS = 4000;
const FADE_MS = 400;

/** The green "saved" notice. It disappears by itself: it fades out after SAVED_NOTICE_MS. */
function SavedNotice({ message }: { message: string }) {
  const [state, setState] = useState<"shown" | "fading" | "gone">("shown");
  useEffect(() => {
    const fade = window.setTimeout(() => setState("fading"), SAVED_NOTICE_MS);
    const gone = window.setTimeout(() => setState("gone"), SAVED_NOTICE_MS + FADE_MS);
    return () => {
      window.clearTimeout(fade);
      window.clearTimeout(gone);
    };
  }, []);
  if (state === "gone") return null;
  return (
    <p className={`rules-notice rules-notice--success${state === "fading" ? " rules-notice--fading" : ""}`} role="status">
      <CheckIcon />
      {message}
    </p>
  );
}

/**
 * The rules list: category, severity, keywords and status, with an Edit button per rule. The status
 * switch changes the rule right away (same PATCH as the editor) and goes back if the update fails.
 */
export function RulesPage() {
  const { t } = useLanguage();
  const client = useApiClient();
  const { expireSession } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  // The editor hands over the id of a rule it just saved. It is shown once: the history entry is
  // cleared, so reloading or coming back to this page later does not show it again.
  const [savedRuleId] = useState(() => (location.state as { savedRuleId?: string } | null)?.savedRuleId);
  useEffect(() => {
    if (savedRuleId) navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
  }, [savedRuleId, navigate, location.pathname, location.search]);
  const load = useCallback(() => client.listRules(), [client]);
  const resource = useApiResource(load);

  // The rules as the screen shows them: the loaded list, with status changes and refreshes applied
  // on top. It is tied to the loaded response, so pressing "Try again" starts from fresh data.
  const [local, setLocal] = useState<{ base: unknown; items: AdminRule[] } | null>(null);
  const base = resource.status === "success" ? resource.data : null;
  const items = base ? (local && local.base === base ? local.items : base.items) : [];
  const setItems = (change: (current: AdminRule[]) => AdminRule[]) => {
    if (!base) return;
    setLocal((previous) => ({ base, items: change(previous && previous.base === base ? previous.items : base.items) }));
  };

  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [failures, setFailures] = useState<Readonly<Record<string, FailureKind>>>({});
  const [refreshFailed, setRefreshFailed] = useState(false);
  const inFlight = useRef(new Set<string>());
  const refreshCount = useRef(0);

  const markPending = (ruleId: string, on: boolean) =>
    setPending((current) => {
      const next = new Set(current);
      if (on) next.add(ruleId);
      else next.delete(ruleId);
      return next;
    });
  const setStatus = (ruleId: string, active: boolean) =>
    setItems((current) => current.map((rule) => (rule.ruleId === ruleId ? { ...rule, active } : rule)));

  async function toggle(rule: AdminRule) {
    const { ruleId } = rule;
    if (inFlight.current.has(ruleId)) return; // one request per rule at a time
    inFlight.current.add(ruleId);
    markPending(ruleId, true);
    setFailures(({ [ruleId]: _cleared, ...rest }) => rest);
    setRefreshFailed(false);
    setStatus(ruleId, !rule.active); // shown at once, and put back below if the update fails
    try {
      const stored = await client.updateRule(ruleId, { active: !rule.active });
      setItems((current) => current.map((item) => (item.ruleId === ruleId ? stored : item)));
    } catch (error) {
      inFlight.current.delete(ruleId);
      markPending(ruleId, false);
      if (isSessionExpired(error)) {
        expireSession();
        return;
      }
      setStatus(ruleId, rule.active); // restore the status it had before the click
      setFailures((current) => ({ ...current, [ruleId]: failureKind(error) }));
      return;
    }
    inFlight.current.delete(ruleId);
    markPending(ruleId, false);
    await refresh();
  }

  /**
   * Re-reads the list after a successful update. Failing here is not a failed update: the change is stored.
   * Several updates can run at once, so an answer is used only if no newer refresh was started after
   * it (an older answer may predate another rule's update), and a rule whose own update is still
   * running keeps the status it is showing.
   */
  async function refresh() {
    const mine = ++refreshCount.current;
    try {
      const fresh = await client.listRules();
      if (mine !== refreshCount.current) return;
      const running = new Set(inFlight.current);
      setItems((current) => fresh.items.map((item) => (running.has(item.ruleId) ? (current.find((shown) => shown.ruleId === item.ruleId) ?? item) : item)));
      setRefreshFailed(false);
    } catch (error) {
      if (mine !== refreshCount.current) return;
      if (isSessionExpired(error)) expireSession();
      else setRefreshFailed(true);
    }
  }

  // The filters and the page live in the address (?q=…&status=active&page=3), so a reload, Back and the way
  // back from the editor all land on the same view. The list is filtered first and cut into pages after
  // the server's own order. A rule whose status change is still running, or failed, stays on the screen even
  // if the new status no longer matches, so its progress and its error are not hidden; once the update
  // succeeds it follows the filters again. If fewer rules remain than the page needs, the last page is shown.
  const [searchParams, setSearchParams] = useSearchParams();
  // Two quick changes (typing, then picking a status) can arrive before the first one is rendered, and the
  // router would build the second from the old address. This keeps the address the last change asked for.
  const latestParams = useRef(searchParams);
  useEffect(() => {
    latestParams.current = searchParams;
  }, [searchParams]);
  const changeAddress = useCallback(
    (change: (current: URLSearchParams) => URLSearchParams, replace = false) => {
      const next = change(latestParams.current);
      latestParams.current = next;
      setSearchParams(next, { replace });
    },
    [setSearchParams],
  );
  const filters = parseFilters(searchParams);
  const filtering = hasFilters(filters);
  const matching = applyFilters(items, filters);
  const visible = filtering
    ? items.filter((rule) => matchesFilters(rule, filters) || pending.has(rule.ruleId) || failures[rule.ruleId] !== undefined)
    : items;
  const requestedPage = pageFromSearch(searchParams.toString());
  const page = clampPage(requestedPage, visible.length);
  const withPage = (current: URLSearchParams, next: number) => {
    const params = new URLSearchParams(current);
    if (next > 0) params.set("page", String(next + 1));
    else params.delete("page");
    return params;
  };
  const resultsRef = useRef<HTMLDivElement>(null);
  const focusResults = useRef(false);
  useEffect(() => {
    if (base && page !== requestedPage && requestedPage > 0) {
      changeAddress((current) => withPage(current, page), true);
    }
  }, [base, page, requestedPage, changeAddress]);
  // After Next/Previous the pressed button may have just been disabled (the last page): focus moves to the list.
  useEffect(() => {
    if (focusResults.current) {
      focusResults.current = false;
      resultsRef.current?.focus();
    }
  }, [page]);
  function goToPage(next: number) {
    focusResults.current = true;
    changeAddress((current) => withPage(current, next));
  }
  // The search box replaces the history entry as you type; the selects and the clear button add one.
  function changeFilters(patch: Partial<RulesFilters>) {
    changeAddress((current) => withFilters(current, patch), "q" in patch);
  }
  function clearFilters() {
    changeAddress((current) => withoutFilters(current));
  }

  const subtitle = base && items.length > 0 ? t.rules.count(items.length, items.filter((rule) => rule.active).length) : undefined;

  return (
    <>
      <PageHeader title={t.rules.title} subtitle={subtitle} />
      {savedRuleId && resource.status !== "error" && (
        <SavedNotice message={t.rules.saved(savedRuleId)} />
      )}
      {refreshFailed && (
        <p className="rules-notice" role="status">
          {t.rules.refreshFailed}
          <button type="button" className="rules-table__edit" onClick={() => void refresh()}>
            {t.rules.refresh}
          </button>
        </p>
      )}
      {savedRuleId && resource.status === "error" ? (
        // The rule WAS saved; only reading the list failed. Say so, with a way to read it again.
        <p className="rules-notice" role="status">
          {t.rules.refreshFailed}
          <button type="button" className="rules-table__edit" onClick={resource.reload}>
            {t.rules.refresh}
          </button>
        </p>
      ) : (
      <AsyncView
        resource={resource}
        isEmpty={() => items.length === 0}
        emptyTitle={t.rules.emptyTitle}
        emptyDescription={t.rules.emptyHint}
      >
        {() => {
          const shown = pageItems(visible, page);
          const { from, to } = pageRange(page, shown.length);
          return (
            <div className="rules-body">
              <RulesFilterBar filters={filters} filtering={filtering} matching={matching.length} total={items.length} onChange={changeFilters} onClear={clearFilters} />
              {visible.length === 0 ? (
                <EmptyState
                  title={t.rules.filters.noMatchTitle}
                  description={t.rules.filters.noMatchHint}
                  action={
                    <button type="button" className="rules-clear rules-clear--button" onClick={clearFilters}>
                      {t.rules.filters.clear}
                    </button>
                  }
                />
              ) : (
                <div ref={resultsRef} className="rules-results" tabIndex={-1}>
                  <RulesTable rules={shown} page={page} search={location.search} pending={pending} failures={failures} onToggle={(rule) => void toggle(rule)} />
                  <Pagination page={page} total={visible.length} summary={t.rules.showing(from, to, visible.length)} onPage={goToPage} />
                </div>
              )}
            </div>
          );
        }}
      </AsyncView>
      )}
    </>
  );
}

/** The filter bar above the table: search by rule ID, category, severity, status, clear, and the match count. */
function RulesFilterBar({
  filters,
  filtering,
  matching,
  total,
  onChange,
  onClear,
}: {
  filters: RulesFilters;
  filtering: boolean;
  matching: number;
  total: number;
  onChange: (patch: Partial<RulesFilters>) => void;
  onClear: () => void;
}) {
  const { t } = useLanguage();
  const f = t.rules.filters;
  const id = useId();
  // What is typed stays as typed (spaces included); the address follows it, and follows Back or Clear too.
  const [text, setText] = useState(filters.q);
  useEffect(() => {
    setText((current) => (current.trim() === filters.q.trim() ? current : filters.q));
  }, [filters.q]);
  return (
    <section className="rules-filters" aria-label={f.label}>
      <div className="rules-field rules-field--search">
        <label htmlFor={`${id}-q`}>{f.search}</label>
        <input
          id={`${id}-q`}
          type="search"
          autoComplete="off"
          spellCheck={false}
          maxLength={64}
          placeholder={f.searchPlaceholder}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            onChange({ q: event.target.value });
          }}
        />
      </div>
      <div className="rules-field">
        <label htmlFor={`${id}-category`}>{f.category}</label>
        <select id={`${id}-category`} value={filters.category} onChange={(event) => onChange({ category: event.target.value as RulesFilters["category"] })}>
          <option value="">{f.allCategories}</option>
          {CATEGORY_OPTIONS.map((category) => (
            <option key={category} value={category}>
              {t.categories[category]}
            </option>
          ))}
        </select>
      </div>
      <div className="rules-field">
        <label htmlFor={`${id}-severity`}>{f.severity}</label>
        <select id={`${id}-severity`} value={filters.severity} onChange={(event) => onChange({ severity: event.target.value as RulesFilters["severity"] })}>
          <option value="">{f.allSeverities}</option>
          {SEVERITY_OPTIONS.map((severity) => (
            <option key={severity} value={severity}>
              {t.severity[severity]}
            </option>
          ))}
        </select>
      </div>
      <div className="rules-field">
        <label htmlFor={`${id}-status`}>{f.status}</label>
        <select id={`${id}-status`} value={filters.status} onChange={(event) => onChange({ status: event.target.value as RulesFilters["status"] })}>
          <option value="">{f.allStatuses}</option>
          <option value="active">{f.active}</option>
          <option value="inactive">{f.inactive}</option>
        </select>
      </div>
      <div className="rules-filters__clear">
        <button type="button" className="rules-clear" disabled={!filtering} onClick={onClear}>
          {f.clear}
        </button>
      </div>
      <p className="rules-filters__count" aria-live="polite">
        {f.count(matching, total)}
      </p>
    </section>
  );
}

function RulesTable({
  rules,
  page,
  search,
  pending,
  failures,
  onToggle,
}: {
  rules: AdminRule[];
  /** The page this table shows (0-based); the Edit links hand it to the editor so it can come back here. */
  page: number;
  /** The list's address parameters (filters and page), handed to the editor so it can come back to this view. */
  search: string;
  pending: ReadonlySet<string>;
  failures: Readonly<Record<string, FailureKind>>;
  onToggle: (rule: AdminRule) => void;
}) {
  const { t } = useLanguage();
  const { columns } = t.rules;
  return (
    <div className="rules-card">
      <table className="rules-table" aria-label={t.rules.tableLabel}>
        <thead>
          <tr>
            <th scope="col">{columns.rule}</th>
            <th scope="col">{columns.category}</th>
            <th scope="col">{columns.severity}</th>
            <th scope="col">{columns.keywords}</th>
            <th scope="col">{columns.status}</th>
            <th scope="col">
              <span className="visually-hidden">{columns.actions}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rules.map((rule) => (
            <tr key={rule.ruleId} className={rule.active ? undefined : "rules-table__row--off"}>
              <td>
                <code dir="ltr" className="rules-table__id">
                  {rule.ruleId}
                </code>
              </td>
              <td className="rules-table__category">{t.categories[rule.category]}</td>
              <td>
                <SeverityPill severity={rule.severity} category={rule.category} />
              </td>
              <td>
                <Keywords patterns={rule.patternsByLanguage} />
              </td>
              <td>
                <div className="rules-status">
                  <ToggleSwitch
                    checked={rule.active}
                    label={t.rules.statusLabel(rule.ruleId)}
                    disabled={pending.has(rule.ruleId)}
                    onChange={() => onToggle(rule)}
                  />
                  <span className={`rules-status__label rules-status__label--${rule.active ? "on" : "off"}`}>
                    {rule.active ? t.rules.on : t.rules.off}
                  </span>
                </div>
                {failures[rule.ruleId] && (
                  <p className="rules-status__error" role="alert">
                    {t.rules.statusFailed[failures[rule.ruleId]!]}
                  </p>
                )}
              </td>
              <td className="rules-table__actions">
                <Link to={`/rules/${encodeURIComponent(rule.ruleId)}`} state={{ rulesPage: page, rulesSearch: search }} className="rules-table__edit" aria-label={t.rules.editLabel(rule.ruleId)}>
                  {t.rules.edit}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
