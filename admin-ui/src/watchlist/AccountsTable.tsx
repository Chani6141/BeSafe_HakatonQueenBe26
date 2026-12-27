import { useEffect, useId, useRef, useState } from "react";
import { Pagination } from "../components/Pagination";
import { EmptyState } from "../components/states/EmptyState";
import { useLanguage } from "../i18n/LanguageProvider";
import { clampPage, pageItems, pageRange } from "../pagination";
import { ACCOUNT_SORTS, confidencePercent, queryAccounts, type AccountSort } from "./accountsQuery";
import type { AccountsProps, WatchlistEntry } from "./types";
import "./AccountsTable.css";

const RISK_CLASS: Record<WatchlistEntry["riskLevel"], string> = {
  suspected: "medium",
  high_risk: "high",
  critical: "critical",
};

function SearchIcon() {
  return (
    <svg className="accounts-search__icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

/** The flagged accounts: username search, sort, a 10-row table and pagination, all over the loaded entries. */
export function AccountsTable({ entries, complete, onOpen }: AccountsProps) {
  const { t, language } = useLanguage();
  const v = t.watchlist.accountsView;
  const id = useId();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<AccountSort>("incidents");
  const [requestedPage, setRequestedPage] = useState(0);
  const resultsRef = useRef<HTMLDivElement>(null);
  const focusResults = useRef(false);

  const matching = queryAccounts(entries, search, sort);
  const page = clampPage(requestedPage, matching.length);
  useEffect(() => {
    if (page !== requestedPage) setRequestedPage(page);
  }, [page, requestedPage]);
  useEffect(() => {
    if (focusResults.current) {
      focusResults.current = false;
      resultsRef.current?.focus();
    }
  }, [page]);

  const shown = pageItems(matching, page);
  const { from, to } = pageRange(page, shown.length);
  const dateFormat = new Intl.DateTimeFormat(language === "he" ? "he-IL" : "en-US", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  return (
    <div className="accounts">
      <section className="accounts-toolbar" aria-label={v.tableLabel}>
        <div className="accounts-field accounts-field--search">
          <label htmlFor={`${id}-q`}>{v.searchLabel}</label>
          <div className="accounts-search">
            <SearchIcon />
            <input
              id={`${id}-q`}
              type="search"
              autoComplete="off"
              spellCheck={false}
              maxLength={64}
              placeholder={v.searchPlaceholder}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setRequestedPage(0);
              }}
            />
          </div>
        </div>
        <div className="accounts-field">
          <label htmlFor={`${id}-sort`}>{v.sortLabel}</label>
          <select
            id={`${id}-sort`}
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as AccountSort);
              setRequestedPage(0);
            }}
          >
            {ACCOUNT_SORTS.map((option) => (
              <option key={option} value={option}>
                {v.sort[option]}
              </option>
            ))}
          </select>
        </div>
      </section>
      {!complete && (
        <p className="accounts-note" data-testid="accounts-loaded-note">
          {v.loadedNote(entries.length)}
        </p>
      )}
      {matching.length === 0 ? (
        <EmptyState
          title={v.noMatchesTitle}
          description={v.noMatchesHint}
          action={
            <button type="button" className="accounts-clear" onClick={() => { setSearch(""); setRequestedPage(0); }}>
              {v.clearSearch}
            </button>
          }
        />
      ) : (
        <div ref={resultsRef} className="accounts-results" tabIndex={-1}>
          <div className="accounts-card">
            <table className="accounts-table">
              <caption className="visually-hidden">{v.tableLabel}</caption>
              <thead>
                <tr>
                  <th scope="col">{v.columns.username}</th>
                  <th scope="col">{v.columns.incidents}</th>
                  <th scope="col">{v.columns.risk}</th>
                  <th scope="col">{v.columns.confidence}</th>
                  <th scope="col">{v.columns.lastSeen}</th>
                  <th scope="col">{v.columns.attribution}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <button
                        type="button"
                        dir="ltr"
                        className="accounts-user"
                        aria-label={v.openDetails(`@${entry.username}`)}
                        onClick={(event) => onOpen(entry, event.currentTarget)}
                      >
                        @{entry.username}
                      </button>
                    </td>
                    <td className="accounts-num">{entry.incidentCount}</td>
                    <td>
                      <span className={`accounts-risk accounts-risk--${RISK_CLASS[entry.riskLevel]}`}>{t.watchlist.risk[entry.riskLevel]}</span>
                    </td>
                    <td className="accounts-num">
                      <bdi>{confidencePercent(entry.confidence)}%</bdi>
                    </td>
                    <td>
                      <bdi>{dateFormat.format(new Date(entry.lastSeen))}</bdi>
                    </td>
                    <td>
                      <span className="accounts-unverified">{v.unverified}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            total={matching.length}
            summary={v.showing(from, to, matching.length)}
            onPage={(next) => {
              focusResults.current = true;
              setRequestedPage(next);
            }}
          />
        </div>
      )}
    </div>
  );
}
