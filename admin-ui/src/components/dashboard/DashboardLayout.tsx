import { NavLink, Outlet } from "react-router";
import { useAuth } from "../../auth/AuthProvider";
import { useLanguage } from "../../i18n/LanguageProvider";
import { LanguageSwitcher } from "../LanguageSwitcher";
import { ReportsIcon, RulesIcon, SignOutIcon, StatsIcon, WatchlistIcon } from "../icons";
import { ShieldPattern } from "../ShieldPattern";
import { Wordmark } from "../Wordmark";
import "./DashboardLayout.css";
import { ExtensionConnection } from "./ExtensionConnection";

/** Sidebar + page area shared by every protected screen (see "Rules list" boards). */
export function DashboardLayout() {
  const { t } = useLanguage();
  const { logout } = useAuth();
  const { hostname } = window.location;
  const environment = import.meta.env.DEV ? t.nav.demoDashboard
    : hostname === "127.0.0.1" || hostname === "localhost" ? t.nav.localDashboard
    : hostname === "warnly.onrender.com" ? t.nav.renderDashboard
    : hostname;
  const links = [
    { to: "/rules", label: t.nav.rules, Icon: RulesIcon },
    { to: "/reports", label: t.nav.reports, Icon: ReportsIcon },
    { to: "/statistics", label: t.nav.statistics, Icon: StatsIcon },
    { to: "/watchlist", label: t.nav.watchlist, Icon: WatchlistIcon },
  ];

  return (
    <div className="dash">
      <nav className="dash__nav" aria-label={t.nav.main}>
        <ShieldPattern id="nav-shield" opacity={0.12} />
        <div className="dash__brand">
          <Wordmark name={t.brand.name} size="small" />
          <span className="dash__brand-sub">{t.nav.admin}</span>
        </div>
        <div className="dash__links">
          {links.map(({ to, label, Icon }) => (
            <NavLink key={to} to={to} className="dash__link">
              <Icon size={20} />
              {label}
            </NavLink>
          ))}
        </div>
        <div className="dash__spacer" />
        <span className="dash__environment">{environment}</span>
        {!import.meta.env.DEV && <ExtensionConnection />}
        <div className="dash__lang">
          <LanguageSwitcher />
        </div>
        <div className="dash__footer">
          <span className="dash__team">{t.nav.team}</span>
          <button type="button" className="dash__signout" onClick={() => void logout()}>
            <SignOutIcon />
            {t.nav.signOut}
          </button>
        </div>
      </nav>
      <main className="dash__main">
        <Outlet />
      </main>
    </div>
  );
}

