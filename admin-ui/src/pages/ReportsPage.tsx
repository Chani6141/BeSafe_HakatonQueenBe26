import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { AdminEvent, AdminReportsResponse, Severity, Source } from "@besafe/shared";
import { useApiClient } from "../api";
import { PageHeader } from "../components/dashboard/PageHeader";
import { Segments } from "../components/editor/Segments";
import { ChevronDownIcon, ReportsIcon } from "../components/icons";
import { SeverityPill } from "../components/SeverityPill";
import { AsyncView } from "../components/states/AsyncView";
import { useApiResource } from "../hooks/useApiResource";
import { useLanguage } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";
import {
  EMPTY_FILTERS,
  INITIAL_FORM,
  PAGE_SIZE,
  buildQuery,
  dateProblem,
  pageCount,
  pageWindow,
  type ReportsForm,
} from "../reports/reportsQuery";
import "./ReportsPage.css";

const SEVERITIES: Severity[] = ["low", "medium", "high"];
const SOURCES: Source[] = ["post", "comment", "dm_incoming", "dm_draft"];

/** Date and time in the viewer's own time zone. Hebrew uses day/month/year with slashes, as in the design. */
function formatWhen(iso: string, language: Language): string {
  const date = new Date(iso);
  if (language === "he") {
    return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  }
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
}

function formatTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

/**
 * Reports: events the extension sent, newest first. The default view is the ones a user reported; "All flags"
 * adds the automatic detections. What is on screen always comes from the last request that was allowed
 * to be sent: while the dates are wrong the old results stay, with the problem explained, and nothing is requested.
 */
export function ReportsPage() {
  const { t } = useLanguage();
  const client = useApiClient();
  const [form, setForm] = useState<ReportsForm>(INITIAL_FORM);
  // The form and page the screen is actually showing (the form can be ahead of it while its dates are wrong).
  const [applied, setApplied] = useState<{ form: ReportsForm; page: number }>({ form: INITIAL_FORM, page: 0 });
  const problem = dateProblem(form);
  const refocus = useRef(false);

  const query = useMemo(() => buildQuery(applied.form, applied.page), [applied]);
  const load = useCallback(() => client.listReports(query ?? undefined), [client, query]);
  const resource = useApiResource(load);

  // The rule filter lists the real rules. If they cannot be loaded the screen still works with "All rules".
  const loadRules = useCallback(() => client.listRules(), [client]);
  const rules = useApiResource(loadRules);
  const ruleIds = rules.status === "success" ? rules.data.items.map((rule) => rule.ruleId) : [];
  // If the rule list failed, try it again each time a reports request succeeds (a filter change, a page, "Try again"),
  // so the rule filter recovers by itself without a separate retry button. Once per successful reports answer.
  // The ref is only written in an effect (not during render). It is declared before the retry effect below,
  // so within one commit it is already up to date when that effect reads it.
  const rulesFailed = useRef(false);
  const rulesStatus = rules.status;
  useEffect(() => {
    rulesFailed.current = rulesStatus === "error";
  }, [rulesStatus]);
  const reloadRules = rules.reload;
  const reportsData = resource.status === "success" ? resource.data : null;
  useEffect(() => {
    if (reportsData && rulesFailed.current) reloadRules();
  }, [reportsData, reloadRules]);

  function change(patch: Partial<ReportsForm>) {
    const next = { ...form, ...patch };
    setForm(next);
    if (!dateProblem(next)) {
      refocus.current = false;
      setApplied({ form: next, page: 0 });
    }
  }
  function clear() {
    change({ ...EMPTY_FILTERS });
  }
  function goToPage(page: number) {
    refocus.current = true;
    setApplied((current) => ({ ...current, page }));
  }

  // If the data shrank under the person (the page they asked for no longer exists), show the last real page.
  const total = resource.status === "success" ? resource.data.total : null;
  const shown = resource.status === "success" ? resource.data.items.length : null;
  useEffect(() => {
    if (total !== null && shown === 0 && total > 0 && applied.page > 0) {
      setApplied((current) => ({ ...current, page: pageCount(total) - 1 }));
    }
  }, [total, shown, applied.page]);

  const clearButton = (
    <button type="button" className="reports-clear" onClick={clear}>
      {t.reports.clear}
    </button>
  );

  return (
    <>
      <div className="reports-head">
        <PageHeader title={t.reports.title} subtitle={form.view === "user" ? t.reports.subtitleUser : t.reports.subtitleAll} />
        <div className="reports-views" role="group" aria-label={t.reports.viewLabel}>
          {(["user", "all"] as const).map((view) => (
            <button key={view} type="button" className="reports-views__button" aria-pressed={form.view === view} onClick={() => change({ view })}>
              {view === "user" ? t.reports.viewUser : t.reports.viewAll}
            </button>
          ))}
        </div>
      </div>

      <Filters form={form} ruleIds={ruleIds} problem={problem} onChange={change} clearButton={clearButton} />

      <AsyncView
        resource={resource}
        isEmpty={(data) => data.total === 0}
        emptyTitle={t.reports.emptyTitle}
        emptyDescription={t.reports.emptyHint}
        emptyAction={
          <button type="button" className="reports-clear reports-clear--button" onClick={clear}>
            {t.reports.clear}
          </button>
        }
      >
        {(data) => (
          <Results data={data} page={applied.page} focusRequest={refocus} onPage={goToPage} />
        )}
      </AsyncView>
    </>
  );
}

function Filters({
  form,
  ruleIds,
  problem,
  onChange,
  clearButton,
}: {
  form: ReportsForm;
  ruleIds: string[];
  problem: ReturnType<typeof dateProblem>;
  onChange: (patch: Partial<ReportsForm>) => void;
  clearButton: React.ReactNode;
}) {
  const { t } = useLanguage();
  const id = useId();
  const dateError = problem === null ? undefined : problem === "range" ? t.reports.dateRange : t.reports.dateInvalid;
  const errorId = `${id}-date-error`;
  // A rule picked earlier stays listed even if the rule list is unavailable.
  const ruleOptions = form.ruleId !== "" && !ruleIds.includes(form.ruleId) ? [form.ruleId, ...ruleIds] : ruleIds;
  return (
    <section className="reports-filters" aria-label={t.reports.filtersLabel}>
      <div className="reports-field">
        <label htmlFor={`${id}-rule`}>{t.reports.rule}</label>
        <select id={`${id}-rule`} value={form.ruleId} onChange={(event) => onChange({ ruleId: event.target.value })}>
          <option value="">{t.reports.allRules}</option>
          {ruleOptions.map((ruleId) => (
            <option key={ruleId} value={ruleId}>
              {ruleId}
            </option>
          ))}
        </select>
      </div>
      <div className="reports-field">
        <label htmlFor={`${id}-severity`}>{t.reports.severity}</label>
        <select id={`${id}-severity`} value={form.severity} onChange={(event) => onChange({ severity: event.target.value as ReportsForm["severity"] })}>
          <option value="">{t.reports.allLevels}</option>
          {SEVERITIES.map((severity) => (
            <option key={severity} value={severity}>
              {t.severity[severity]}
            </option>
          ))}
        </select>
      </div>
      <div className="reports-field">
        <label htmlFor={`${id}-source`}>{t.reports.source}</label>
        <select id={`${id}-source`} value={form.source} onChange={(event) => onChange({ source: event.target.value as ReportsForm["source"] })}>
          <option value="">{t.reports.allSources}</option>
          {SOURCES.map((source) => (
            <option key={source} value={source}>
              {t.reports.sources[source]}
            </option>
          ))}
        </select>
      </div>
      <div className="reports-field">
        <label htmlFor={`${id}-from`}>{t.reports.from}</label>
        <input id={`${id}-from`} type="date" value={form.from} aria-invalid={problem !== null} aria-describedby={dateError ? errorId : undefined} onChange={(event) => onChange({ from: event.target.value })} />
      </div>
      <div className="reports-field">
        <label htmlFor={`${id}-to`}>{t.reports.to}</label>
        <input id={`${id}-to`} type="date" value={form.to} aria-invalid={problem !== null} aria-describedby={dateError ? errorId : undefined} onChange={(event) => onChange({ to: event.target.value })} />
      </div>
      <div className="reports-filters__clear">{clearButton}</div>
      {dateError && (
        <p id={errorId} className="reports-filters__error" role="alert">
          {dateError}
        </p>
      )}
    </section>
  );
}

function Results({
  data,
  page,
  focusRequest,
  onPage,
}: {
  data: AdminReportsResponse;
  page: number;
  focusRequest: { current: boolean };
  onPage: (page: number) => void;
}) {
  const { t } = useLanguage();
  const ref = useRef<HTMLDivElement>(null);
  // After Next/Previous the old buttons are gone (the page was loading), so focus moves to the results.
  // The request is read (and used up) once, when this block first appears, inside the effect: the block that was
  // still on screen while the new page started loading never runs this effect again, so it cannot use it up.
  useEffect(() => {
    if (focusRequest.current) {
      ref.current?.focus();
      focusRequest.current = false;
    }
  }, []);

  const pages = pageCount(data.total);
  const first = page * PAGE_SIZE + 1;
  const last = page * PAGE_SIZE + data.items.length;
  return (
    <div ref={ref} className="reports-results" tabIndex={-1}>
      <ReportsTable items={data.items} />
      <div className="reports-footer">
        <p className="reports-footer__count" aria-live="polite">
          {t.reports.showing(first, last, data.total)}
        </p>
        {pages > 1 && (
          <nav className="reports-pages" aria-label={t.reports.pagesLabel}>
            <button type="button" className="reports-pages__button" disabled={page === 0} onClick={() => onPage(page - 1)}>
              {t.reports.previous}
            </button>
            {pageWindow(page, pages).map((entry, index) =>
              entry === null ? (
                <span key={`gap-${index}`} className="reports-pages__gap" aria-hidden="true">
                  …
                </span>
              ) : (
                <button
                  key={entry}
                  type="button"
                  className="reports-pages__button reports-pages__button--number"
                  aria-label={t.reports.page(entry + 1)}
                  aria-current={entry === page ? "page" : undefined}
                  onClick={() => onPage(entry)}
                >
                  {entry + 1}
                </button>
              ),
            )}
            <button type="button" className="reports-pages__button" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
              {t.reports.next}
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}

function ReportsTable({ items }: { items: AdminEvent[] }) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const base = useId();
  const toggle = (eventId: string) =>
    setOpen((current) => {
      const next = new Set(current);
      if (!next.delete(eventId)) next.add(eventId);
      return next;
    });
  return (
    <div className="reports-card">
      <table className="reports-table" aria-label={t.reports.tableLabel}>
        <thead>
          <tr>
            <th scope="col">{t.reports.columns.when}</th>
            <th scope="col">{t.reports.columns.source}</th>
            <th scope="col">{t.reports.columns.severity}</th>
            <th scope="col">{t.reports.columns.rules}</th>
            <th scope="col">{t.reports.columns.status}</th>
            <th scope="col" className="reports-table__toggle">
              <span className="visually-hidden">{t.reports.columns.excerpt}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((event) => {
            const when = formatWhen(event.createdAt, language);
            // Text exists only on events a user reported. Anything else is shown as metadata, whatever it carries.
            const excerpt = event.reportedAt !== null && "excerpt" in event ? event.excerpt : null;
            const expanded = excerpt !== null && open.has(event.eventId);
            const panelId = `${base}-${event.eventId}`;
            return (
              <Fragment key={event.eventId}>
                <tr className={expanded ? "reports-table__row reports-table__row--open" : "reports-table__row"}>
                  <td className="reports-table__when">{when}</td>
                  <td>{t.reports.sources[event.source]}</td>
                  <td>
                    <SeverityPill severity={event.severity} />
                  </td>
                  <td>
                    <span className="reports-chips">
                      {event.matchedRuleIds.map((ruleId) => (
                        <code key={ruleId} className="reports-chip">
                          {ruleId}
                        </code>
                      ))}
                    </span>
                  </td>
                  <td>
                    {event.reportedAt !== null ? (
                      <span className="reports-status reports-status--reported">
                        <ReportsIcon size={16} />
                        {t.reports.reportedAt(formatTime(event.reportedAt))}
                      </span>
                    ) : (
                      <span className="reports-status">
                        <strong>{t.reports.automatic}</strong>
                        <span className="reports-status__note">{t.reports.metadataOnly}</span>
                      </span>
                    )}
                  </td>
                  <td className="reports-table__toggle">
                    {excerpt !== null && (
                      <button
                        type="button"
                        className="reports-expand"
                        aria-expanded={expanded}
                        aria-controls={panelId}
                        aria-label={expanded ? t.reports.hideExcerpt(when) : t.reports.showExcerpt(when)}
                        onClick={() => toggle(event.eventId)}
                      >
                        <ChevronDownIcon />
                      </button>
                    )}
                  </td>
                </tr>
                {excerpt !== null && expanded && (
                  <tr className="reports-table__excerpt-row">
                    <td colSpan={6}>
                      <div id={panelId} className="reports-excerpt">
                        <p className="reports-excerpt__caption">
                          <Segments parts={t.reports.excerptCaption} />
                        </p>
                        {/* Plain text only: it is user content, shown as written, in its own direction. */}
                        <p className="reports-excerpt__text" dir="auto">
                          {excerpt}
                        </p>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
