import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { ApiError } from "../api";
import { useLanguage } from "../i18n/LanguageProvider";
import { confidencePercent } from "./accountsQuery";
import type { DrawerProps, WatchlistAction } from "./types";
import "./AccountDrawer.css";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const CloseGlyph = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

/**
 * Details of one watchlist entry. Details only: no profile link, no identity claim, no breakdowns.
 * Dismiss / remove always go through an inline confirmation. The parent closes the drawer on success.
 */
export function AccountDrawer({ entry, returnFocusTo, onClose, onAction }: DrawerProps) {
  const { t, language } = useLanguage();
  const d = t.watchlist.drawer;
  const headingId = useId();
  const confirmId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const mounted = useRef(true);
  const inFlight = useRef(false);
  const [confirming, setConfirming] = useState<WatchlistAction | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formatter = useMemo(
    () => new Intl.DateTimeFormat(language === "he" ? "he-IL" : "en-GB", { dateStyle: "medium", timeStyle: "short" }),
    [language],
  );
  const when = (iso: string) => formatter.format(new Date(iso));

  // Focus into the drawer on open; hand it back on close.
  useEffect(() => {
    mounted.current = true;
    closeRef.current?.focus();
    return () => {
      mounted.current = false;
      const target = returnFocusTo && returnFocusTo.isConnected ? returnFocusTo : document.querySelector<HTMLElement>("h1");
      if (target) {
        if (!target.matches(FOCUSABLE)) target.setAttribute("tabindex", "-1");
        target.focus();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  const requestClose = () => {
    if (!inFlight.current) onClose();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      requestClose();
      return;
    }
    if (event.key !== "Tab") return;
    const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    if (nodes.length === 0) {
      event.preventDefault();
      return;
    }
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !panelRef.current?.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !panelRef.current?.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  };

  const askConfirm = (action: WatchlistAction, button: HTMLButtonElement) => {
    openerRef.current = button;
    setError(null);
    setConfirming(action);
  };

  const cancel = () => {
    if (inFlight.current) return;
    setConfirming(null);
    setError(null);
    openerRef.current?.focus();
  };

  const confirm = async () => {
    if (!confirming || inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      await onAction(confirming);
    } catch (err) {
      if (!mounted.current) return;
      setError(
        err instanceof ApiError && err.status === 404 ? d.errorNotFound : err instanceof ApiError && err.code === "NETWORK" ? d.errorNetwork : d.errorGeneric,
      );
    } finally {
      inFlight.current = false;
      if (mounted.current) setPending(false);
    }
  };

  const percent = `${confidencePercent(entry.confidence)}%`;
  const level = entry.riskLevel;

  return createPortal(
    <div className="account-drawer-root">
      <div className="account-drawer__backdrop" data-testid="drawer-backdrop" onClick={requestClose} />
      <div
        ref={panelRef}
        className="account-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-busy={pending}
        onKeyDown={onKeyDown}
      >
        <header className="account-drawer__header">
          <div className="account-drawer__title">
            <p className="account-drawer__eyebrow">{d.title}</p>
            <h2 id={headingId} className="account-drawer__username" dir="ltr">
              @{entry.username}
            </h2>
          </div>
          <button ref={closeRef} type="button" className="account-drawer__close" aria-label={d.close} disabled={pending} onClick={requestClose}>
            <CloseGlyph />
          </button>
        </header>

        <div className="account-drawer__body">
          <dl className="account-drawer__details">
            <div className="account-drawer__row">
              <dt>{d.incidents}</dt>
              <dd>{entry.incidentCount}</dd>
            </div>
            <div className="account-drawer__row">
              <dt>{d.risk}</dt>
              <dd>
                <span className={`account-drawer__pill account-drawer__pill--${level}`}>{t.watchlist.risk[level]}</span>
              </dd>
            </div>
            <div className="account-drawer__row">
              <dt>{d.confidence}</dt>
              <dd>
                <span>{percent}</span>
                <span className="account-drawer__note">{d.confidenceNote}</span>
              </dd>
            </div>
            <div className="account-drawer__row">
              <dt>{d.firstSeen}</dt>
              <dd>{when(entry.firstSeen)}</dd>
            </div>
            <div className="account-drawer__row">
              <dt>{d.lastSeen}</dt>
              <dd>{when(entry.lastSeen)}</dd>
            </div>
            <div className="account-drawer__row">
              <dt>{d.attribution}</dt>
              <dd>
                <span className="account-drawer__pill account-drawer__pill--unverified">{d.unverified}</span>
                <span className="account-drawer__note">{d.unverifiedNote}</span>
              </dd>
            </div>
          </dl>

          <section className="account-drawer__excerpt" aria-label={d.excerpt}>
            <h3>{d.excerpt}</h3>
            <blockquote>{entry.maskedExcerpt}</blockquote>
            <p className="account-drawer__note">{d.excerptNote}</p>
          </section>

          <section className="account-drawer__actions" aria-label={d.actions}>
            <h3>{d.actions}</h3>
            <div className="account-drawer__buttons">
              <div>
                <button
                  type="button"
                  className="account-drawer__btn"
                  disabled={pending}
                  aria-expanded={confirming === "dismiss"}
                  onClick={(e) => askConfirm("dismiss", e.currentTarget)}
                >
                  {d.dismiss}
                </button>
                <p className="account-drawer__note">{d.dismissHint}</p>
              </div>
              <div>
                <button
                  type="button"
                  className="account-drawer__btn account-drawer__btn--danger-outline"
                  disabled={pending}
                  aria-expanded={confirming === "remove"}
                  onClick={(e) => askConfirm("remove", e.currentTarget)}
                >
                  {d.remove}
                </button>
                <p className="account-drawer__note">{d.removeHint}</p>
              </div>
            </div>

            {confirming && (
              <div
                className={`account-drawer__confirm${confirming === "remove" ? " account-drawer__confirm--danger" : ""}`}
                role="group"
                aria-labelledby={confirmId}
                aria-busy={pending}
              >
                <h4 id={confirmId}>{confirming === "dismiss" ? d.confirmDismissTitle(`@${entry.username}`) : d.confirmRemoveTitle(`@${entry.username}`)}</h4>
                <p>{confirming === "dismiss" ? d.confirmDismissBody : d.confirmRemoveBody}</p>
                {error && (
                  <p role="alert" className="account-drawer__error">
                    {error}
                  </p>
                )}
                <div className="account-drawer__confirm-buttons">
                  <button ref={cancelRef} type="button" className="account-drawer__btn" disabled={pending} onClick={cancel}>
                    {d.cancel}
                  </button>
                  <button
                    type="button"
                    className={`account-drawer__btn ${confirming === "remove" ? "account-drawer__btn--danger" : "account-drawer__btn--primary"}`}
                    disabled={pending}
                    onClick={() => void confirm()}
                  >
                    {pending ? d.working : error ? d.retry : confirming === "dismiss" ? d.confirmDismiss : d.confirmRemove}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
