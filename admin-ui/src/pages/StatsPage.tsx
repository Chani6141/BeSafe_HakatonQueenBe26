import { useCallback, useId, useMemo, useState } from "react";
import type { AdminStatsResponse, Severity } from "@besafe/shared";
import { useApiClient } from "../api";
import { PageHeader } from "../components/dashboard/PageHeader";
import { RefreshIcon } from "../components/icons";
import { SeverityPill } from "../components/SeverityPill";
import { AsyncView } from "../components/states/AsyncView";
import { useApiResource } from "../hooks/useApiResource";
import { useLanguage } from "../i18n/LanguageProvider";
import { dateProblem, dateRange } from "../reports/reportsQuery";
import "./StatsPage.css";

// Highest first, as in the design.
const SEVERITIES: Severity[] = ["high", "medium", "low"];

/**
 * Statistics: totals for an optional date range. The range logic is the Reports one (local days sent as
 * UTC, `to` exclusive). As on Reports, a request is only made for a valid range: while the dates are
 * wrong the numbers on screen stay, with the problem explained.
 */
export function StatsPage() {
  const { t, language } = useLanguage();
  const client = useApiClient();
  const [dates, setDates] = useState({ from: "", to: "" });
  const [applied, setApplied] = useState({ from: "", to: "" });
  const problem = dateProblem(dates);

  const query = useMemo(() => {
    const range = dateRange(applied);
    return "problem" in range ? {} : range;
  }, [applied]);
  const load = useCallback(() => client.getStats(query), [client, query]);
  const resource = useApiResource(load);

  function change(patch: Partial<typeof dates>) {
    const next = { ...dates, ...patch };
    setDates(next);
    if (!dateProblem(next)) setApplied(next);
  }

  const id = useId();
  const dateError = problem === null ? undefined : problem === "range" ? t.stats.dateRange : t.stats.dateInvalid;
  const errorId = `${id}-error`;
  const numbers = new Intl.NumberFormat(language === "he" ? "he-IL" : "en-US");

  return (
    <>
      <PageHeader title={t.stats.title} subtitle={t.stats.subtitle} />
      <section className="stats-filters" aria-label={t.stats.filtersLabel}>
        <div className="stats-field">
          <label htmlFor={`${id}-from`}>{t.stats.from}</label>
          <input id={`${id}-from`} type="date" value={dates.from} aria-invalid={problem !== null} aria-describedby={dateError ? errorId : undefined} onChange={(event) => change({ from: event.target.value })} />
        </div>
        <div className="stats-field">
          <label htmlFor={`${id}-to`}>{t.stats.to}</label>
          <input id={`${id}-to`} type="date" value={dates.to} aria-invalid={problem !== null} aria-describedby={dateError ? errorId : undefined} onChange={(event) => change({ to: event.target.value })} />
        </div>
        <button type="button" className="stats-refresh" onClick={resource.reload} disabled={problem !== null}>
          <RefreshIcon />
          {t.stats.refresh}
        </button>
        {dateError && (
          <p id={errorId} className="stats-filters__error" role="alert">
            {dateError}
          </p>
        )}
      </section>

      <AsyncView resource={resource} isEmpty={(data) => data.flagCount === 0} emptyTitle={t.stats.emptyTitle} emptyDescription={t.stats.emptyHint}>
        {(data) => <Summary data={data} format={(value) => numbers.format(value)} />}
      </AsyncView>
    </>
  );
}

function Summary({ data, format }: { data: AdminStatsResponse; format: (value: number) => string }) {
  const { t } = useLanguage();
  // Bars are proportional to the largest severity count (so the biggest fills the track). Zero stays empty.
  const largest = Math.max(data.bySeverity.high, data.bySeverity.medium, data.bySeverity.low);
  return (
    <>
      <div className="stats-body">
        <div className="stats-cards">
          <section className="stats-card">
            <h2 className="stats-card__label">{t.stats.totalFlags}</h2>
            <p className="stats-card__value">{format(data.flagCount)}</p>
          </section>
          <section className="stats-card">
            <h2 className="stats-card__label">{t.stats.totalReports}</h2>
            <p className="stats-card__value">{format(data.reportCount)}</p>
          </section>
        </div>

        {/* Second row: the severity chart takes two thirds, the top rule one third (the chart comes first, so it sits at the inline start). */}
        <div className="stats-lower">
          <section className="stats-severity">
            <h2 className="stats-severity__title">{t.stats.bySeverity}</h2>
            <ul className="stats-severity__list">
              {SEVERITIES.map((severity) => {
                const count = data.bySeverity[severity];
                return (
                  <li key={severity} className="stats-bar-row">
                    <SeverityPill severity={severity} />
                    <span className="stats-bar" aria-hidden="true">
                      <span className={`stats-bar__fill stats-bar__fill--${severity}`} style={{ width: largest === 0 ? "0%" : `${(count / largest) * 100}%` }} />
                    </span>
                    <span className="stats-bar-row__count">{format(count)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="stats-card">
            <h2 className="stats-card__label">{t.stats.topRule}</h2>
            {data.topRule ? (
              <>
                <code className="stats-card__rule">{data.topRule.ruleId}</code>
                <p className="stats-card__note">{t.stats.matches(data.topRule.count)}</p>
              </>
            ) : (
              <p className="stats-card__note">{t.stats.topRuleNone}</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
