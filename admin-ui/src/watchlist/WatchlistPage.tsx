import { useCallback, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { ApiError, useApiClient } from "../api";
import { PageHeader } from "../components/dashboard/PageHeader";
import { RefreshIcon } from "../components/icons";
import { AsyncView } from "../components/states/AsyncView";
import { useAuth } from "../auth/AuthProvider";
import { useLanguage } from "../i18n/LanguageProvider";
import { AccountDrawer } from "./AccountDrawer";
import { AccountsTable } from "./AccountsTable";
import type { WatchlistAction, WatchlistEntry } from "./types";
import { useWatchlistData } from "./useWatchlistData";
import { WatchlistOverview } from "./WatchlistOverview";
import "./WatchlistPage.css";

type View = "overview" | "accounts";

/**
 * Safety Watchlist (T25): AI-flagged accounts for authorized dashboard staff. The page owns the data (every
 * cursor page, so global totals are real), the Overview/Accounts switch (kept in the address as ?view=) and
 * the open account. Nothing here is a verdict about a person: every account is shown as an AI suspicion
 * with unverified attribution, and no Instagram profile is ever linked.
 */
export function WatchlistPage() {
  const { t } = useLanguage();
  const client = useApiClient();
  const { expireSession } = useAuth();
  const [params, setParams] = useSearchParams();
  const view: View = params.get("view") === "accounts" ? "accounts" : "overview";
  const resource = useWatchlistData();
  const [openId, setOpenId] = useState<string | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  // A 404 means the list is stale. It refreshes when the drawer is closed, so the drawer can first say why.
  const staleAfterClose = useRef(false);

  function show(next: View) {
    setParams(next === "overview" ? {} : { view: next }, { replace: true });
  }

  const open = useCallback((entry: WatchlistEntry, element: HTMLElement | null) => {
    trigger.current = element;
    setOpenId(entry.id);
  }, []);

  const act = useCallback(
    async (entry: WatchlistEntry, action: WatchlistAction) => {
      try {
        await client.updateWatchlist({ id: entry.id, action });
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) expireSession();
        // The entry is already gone (someone else handled it): refresh the list, and let the drawer say so.
        if (error instanceof ApiError && error.status === 404) staleAfterClose.current = true;
        throw error;
      }
      setOpenId(null);
      resource.reload();
    },
    [client, expireSession, resource],
  );

  const close = useCallback(() => {
    setOpenId(null);
    if (staleAfterClose.current) {
      staleAfterClose.current = false;
      resource.reload();
    }
  }, [resource]);

  const tabs: { id: View; label: string }[] = [
    { id: "overview", label: t.watchlist.overview },
    { id: "accounts", label: t.watchlist.accounts },
  ];

  return (
    <>
      <div className="watchlist-head">
        <PageHeader title={t.watchlist.title} subtitle={t.watchlist.subtitle} />
        <div className="watchlist-head__tools">
          <div className="watchlist-tabs" role="group" aria-label={t.watchlist.tabsLabel}>
            {tabs.map((tab) => (
              <button key={tab.id} type="button" className="watchlist-tabs__tab" aria-pressed={view === tab.id} onClick={() => show(tab.id)}>
                {tab.label}
              </button>
            ))}
          </div>
          <button type="button" className="watchlist-refresh" onClick={resource.reload}>
            <RefreshIcon />
            {t.watchlist.refresh}
          </button>
        </div>
      </div>

      <AsyncView resource={resource} isEmpty={(data) => data.entries.length === 0} emptyTitle={t.watchlist.emptyTitle} emptyDescription={t.watchlist.emptyHint}>
        {(data) => {
          const opened = data.entries.find((entry) => entry.id === openId) ?? null;
          return (
            <>
              {!data.complete && (
                <p className="watchlist-partial" role="status">
                  {t.watchlist.partialNote(data.entries.length)}
                </p>
              )}
              {view === "overview" ? (
                <WatchlistOverview entries={data.entries} complete={data.complete} />
              ) : (
                <AccountsTable entries={data.entries} complete={data.complete} onOpen={open} />
              )}
              <p className="watchlist-disclaimer">{t.watchlist.disclaimer}</p>
              {opened && (
                <AccountDrawer
                  entry={opened}
                  returnFocusTo={trigger.current}
                  onClose={close}
                  onAction={(action) => act(opened, action)}
                />
              )}
            </>
          );
        }}
      </AsyncView>
    </>
  );
}
