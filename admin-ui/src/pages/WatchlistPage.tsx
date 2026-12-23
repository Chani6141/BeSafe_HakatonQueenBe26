import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { AdminWatchlistPatch, AdminWatchlistResponse, WatchlistRiskLevel } from "@besafe/shared";
import { ApiError, useApiClient } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { PageHeader } from "../components/dashboard/PageHeader";
import { CloseIcon, LockIcon } from "../components/icons";
import { AsyncView } from "../components/states/AsyncView";
import { useApiResource } from "../hooks/useApiResource";
import { useLanguage } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/messages";
import "./WatchlistPage.css";

type Entry = AdminWatchlistResponse["entries"][number];
type Action = AdminWatchlistPatch["action"];

/** "@name" between Unicode isolates, so a Latin handle inside a Hebrew sentence never reorders the words around it. */
export function isolatedHandle(username: string): string {
  return `\u2068@${username}\u2069`;
}

/** Date only, in the viewer's time zone. Hebrew uses day/month/year with slashes, as in the design. */
function formatDate(iso: string, language: Language): string {
  const date = new Date(iso);
  if (language === "he") return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }).format(date);
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

/** Rounded down, so a score is never shown higher than the server sent it. */
function percent(confidence: number): number {
  return Math.floor(confidence * 100);
}

function isForbidden(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403;
}

/**
 * Watchlist: accounts the server's AI flagged for grooming signals or unwanted sexual content. Everything shown comes from
 * GET /admin/watchlist; nothing is inferred. Every row says this is an AI suspicion with an unverified author.
 * Dismiss and Remove (PATCH /admin/watchlist) each need a confirmation step. A 403 (the feature is off, or this
 * reviewer has no grant) is a calm "not available" screen, not an error.
 */
export function WatchlistPage() {
  const { t } = useLanguage();
  const client = useApiClient();
  const load = useCallback(() => client.listWatchlist(), [client]);
  const resource = useApiResource(load);

  return (
    <>
      <PageHeader title={t.watchlist.title} subtitle={t.watchlist.subtitle} />
      {resource.status === "error" && isForbidden(resource.error) ? (
        <div className="state wl-denied" role="status">
          <span className="state__title">
            <LockIcon size={20} />
            {t.watchlist.deniedTitle}
          </span>
          <span className="state__hint">{t.watchlist.deniedHint}</span>
        </div>
      ) : (
        <AsyncView
          resource={resource}
          isEmpty={(data) => data.entries.length === 0}
          emptyTitle={t.watchlist.emptyTitle}
          emptyDescription={t.watchlist.emptyHint}
        >
          {(data) => <Accounts first={data} />}
        </AsyncView>
      )}
    </>
  );
}

/** The loaded pages. Mounted fresh after each full (re)load, so its state always starts from the first page. */
function Accounts({ first }: { first: AdminWatchlistResponse }) {
  const { t, language } = useLanguage();
  const client = useApiClient();
  const { expireSession } = useAuth();
  const [entries, setEntries] = useState<Entry[]>(first.entries);
  const [cursor, setCursor] = useState<string | null>(first.nextCursor);
  const [more, setMore] = useState<"idle" | "loading" | "error" | "denied">("idle");
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const resultsRef = useRef<HTMLDivElement>(null);

  async function loadMore() {
    if (cursor === null) return;
    setMore("loading");
    try {
      const page = await client.listWatchlist(cursor);
      setEntries((current) => {
        const known = new Set(current.map((entry) => entry.id));
        return [...current, ...page.entries.filter((entry) => !known.has(entry.id))];
      });
      setCursor(page.nextCursor);
      setMore("idle");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) expireSession();
      setMore(isForbidden(error) ? "denied" : "error");
    }
  }

  const open = entries.find((entry) => entry.id === openId) ?? null;

  function close() {
    const id = openId;
    setOpenId(null);
    if (id !== null) triggers.current.get(id)?.focus();
  }

  /** The entry left the list (handled here, or already gone on the server): drop it and say so. */
  function settled(entry: Entry, message: string) {
    setEntries((current) => current.filter((item) => item.id !== entry.id));
    setOpenId(null);
    setNotice(message);
    resultsRef.current?.focus();
  }

  return (
    <div ref={resultsRef} className="wl-results" tabIndex={-1}>
      <p className="wl-notice" role="status">
        {notice}
      </p>
      <div className="wl-card">
        <table className="wl-table" aria-label={t.watchlist.tableLabel}>
          <thead>
            <tr>
              <th scope="col">{t.watchlist.columns.username}</th>
              <th scope="col">{t.watchlist.columns.risk}</th>
              <th scope="col">{t.watchlist.columns.confidence}</th>
              <th scope="col">{t.watchlist.columns.detections}</th>
              <th scope="col">{t.watchlist.columns.firstSeen}</th>
              <th scope="col">{t.watchlist.columns.lastSeen}</th>
              <th scope="col">
                <span className="visually-hidden">{t.watchlist.columns.details}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id} className={entry.id === openId ? "wl-row wl-row--open" : "wl-row"}>
                <td>
                  {/* Plain text on purpose: never a link to the profile. */}
                  <span className="wl-handle" dir="ltr">
                    @{entry.username}
                  </span>
                  <span className="wl-tag">{t.watchlist.rowTag}</span>
                </td>
                <td>
                  <RiskPill level={entry.riskLevel} />
                </td>
                <td className="wl-num">{t.watchlist.confidenceValue(percent(entry.confidence))}</td>
                <td className="wl-num wl-num--strong">{entry.incidentCount}</td>
                <td className="wl-date">{formatDate(entry.firstSeen, language)}</td>
                <td className="wl-date">{formatDate(entry.lastSeen, language)}</td>
                <td className="wl-actions">
                  <button
                    type="button"
                    className="wl-details"
                    aria-haspopup="dialog"
                    aria-expanded={entry.id === openId}
                    aria-label={t.watchlist.detailsLabel(isolatedHandle(entry.username))}
                    ref={(node) => {
                      if (node) triggers.current.set(entry.id, node);
                      else triggers.current.delete(entry.id);
                    }}
                    onClick={() => {
                      setNotice(null);
                      setOpenId(entry.id);
                    }}
                  >
                    {t.watchlist.details}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="wl-footer">
        <span className="wl-count">{t.watchlist.showing(entries.length)}</span>
        {cursor !== null && more !== "denied" && (
          <button type="button" className="wl-more" onClick={() => void loadMore()} disabled={more === "loading"}>
            {more === "loading" ? t.watchlist.loadingMore : t.watchlist.loadMore}
          </button>
        )}
      </div>
      {more === "error" && (
        <p className="wl-error" role="alert">
          {t.watchlist.loadMoreFailed}
        </p>
      )}
      {more === "denied" && (
        <p className="wl-error" role="alert">
          {t.watchlist.deniedTitle}
        </p>
      )}

      {open && (
        <Drawer
          key={open.id}
          entry={open}
          onClose={close}
          onDone={(action) => settled(open, t.watchlist.done[action](isolatedHandle(open.username)))}
          onGone={() => settled(open, t.watchlist.failed.notFound)}
        />
      )}
    </div>
  );
}

function RiskPill({ level }: { level: WatchlistRiskLevel }) {
  const { t } = useLanguage();
  return <span className={`wl-risk wl-risk--${level}`}>{t.watchlist.risk[level]}</span>;
}

/** The account details panel (side drawer). Esc or the close button closes it and focus returns to the row. */
function Drawer({
  entry,
  onClose,
  onDone,
  onGone,
}: {
  entry: Entry;
  onClose: () => void;
  onDone: (action: Action) => void;
  onGone: () => void;
}) {
  const { t, language } = useLanguage();
  const client = useApiClient();
  const { expireSession } = useAuth();
  const id = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [confirming, setConfirming] = useState<Action | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handle = isolatedHandle(entry.username);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);
  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  async function confirm(action: Action) {
    setSaving(true);
    setError(null);
    try {
      await client.updateWatchlist(entry.id, action);
      onDone(action);
    } catch (failure) {
      setSaving(false);
      if (failure instanceof ApiError && failure.status === 404) return onGone();
      if (failure instanceof ApiError && failure.status === 401) return expireSession();
      setError(
        isForbidden(failure)
          ? t.watchlist.failed.denied
          : failure instanceof ApiError && failure.code === "NETWORK"
            ? t.watchlist.failed.network
            : t.watchlist.failed.generic,
      );
    }
  }

  return (
    <div className="wl-overlay" onClick={(event) => event.target === event.currentTarget && !saving && onClose()}>
      <aside
        className="wl-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !saving) {
            event.stopPropagation();
            if (confirming) setConfirming(null);
            else onClose();
          }
        }}
      >
        <header className="wl-drawer__head">
          <div>
            <span className="wl-badge">{t.watchlist.drawer.badge}</span>
            <h2 id={`${id}-title`} className="wl-drawer__title" dir="ltr">
              @{entry.username}
            </h2>
            <span className="wl-tag">{t.watchlist.rowTag}</span>
          </div>
          <button ref={closeRef} type="button" className="wl-close" aria-label={t.watchlist.drawer.close} onClick={onClose} disabled={saving}>
            <CloseIcon />
          </button>
        </header>

        <div className="wl-drawer__body">
          <dl className="wl-stats">
            <div className="wl-stat">
              <dt>{t.watchlist.drawer.detections}</dt>
              <dd>{entry.incidentCount}</dd>
            </div>
            <div className="wl-stat">
              <dt>{t.watchlist.drawer.confidence}</dt>
              <dd>{t.watchlist.confidenceValue(percent(entry.confidence))}</dd>
            </div>
            <div className="wl-stat">
              <dt>{t.watchlist.drawer.risk}</dt>
              <dd>
                <RiskPill level={entry.riskLevel} />
              </dd>
            </div>
          </dl>

          <dl className="wl-dates">
            <div>
              <dt>{t.watchlist.drawer.firstSeen}</dt>
              <dd>{formatDate(entry.firstSeen, language)}</dd>
            </div>
            <div>
              <dt>{t.watchlist.drawer.lastSeen}</dt>
              <dd>{formatDate(entry.lastSeen, language)}</dd>
            </div>
          </dl>

          <p className="wl-explain">{t.watchlist.drawer.notice}</p>

          <section className="wl-excerpt" aria-labelledby={`${id}-excerpt`}>
            <h3 id={`${id}-excerpt`} className="wl-section-title">
              {t.watchlist.drawer.excerpt}
            </h3>
            {/* Plain text only: masked user content, shown as stored, in its own direction. */}
            <p className="wl-excerpt__text" dir="auto">
              {entry.maskedExcerpt}
            </p>
          </section>
        </div>

        <footer className="wl-drawer__foot">
          <h3 className="wl-section-title">{t.watchlist.drawer.actionsTitle}</h3>
          {confirming === null ? (
            <div className="wl-choices">
              <div className="wl-choice">
                <button type="button" className="wl-button" onClick={() => setConfirming("dismiss")}>
                  {t.watchlist.drawer.dismiss}
                </button>
                <span className="wl-choice__hint">{t.watchlist.drawer.dismissHint}</span>
              </div>
              <div className="wl-choice">
                <button type="button" className="wl-button wl-button--danger" onClick={() => setConfirming("remove")}>
                  {t.watchlist.drawer.remove}
                </button>
                <span className="wl-choice__hint">{t.watchlist.drawer.removeHint}</span>
              </div>
            </div>
          ) : (
            <div className="wl-confirm" role="group" aria-labelledby={`${id}-confirm`}>
              <p id={`${id}-confirm`} className="wl-confirm__title">
                {confirming === "dismiss" ? t.watchlist.confirm.dismissTitle(handle) : t.watchlist.confirm.removeTitle(handle)}
              </p>
              <p className="wl-choice__hint">
                {confirming === "dismiss" ? t.watchlist.drawer.dismissHint : t.watchlist.drawer.removeHint}
              </p>
              <div className="wl-confirm__buttons">
                <button
                  type="button"
                  className={confirming === "remove" ? "wl-button wl-button--danger-solid" : "wl-button wl-button--solid"}
                  onClick={() => void confirm(confirming)}
                  disabled={saving}
                >
                  {saving
                    ? t.watchlist.confirm.working
                    : confirming === "dismiss"
                      ? t.watchlist.confirm.dismissYes
                      : t.watchlist.confirm.removeYes}
                </button>
                <button
                  ref={cancelRef}
                  type="button"
                  className="wl-button"
                  onClick={() => {
                    setConfirming(null);
                    setError(null);
                  }}
                  disabled={saving}
                >
                  {t.watchlist.confirm.cancel}
                </button>
              </div>
            </div>
          )}
          {error && (
            <p className="wl-error" role="alert">
              {error}
            </p>
          )}
        </footer>
      </aside>
    </div>
  );
}
