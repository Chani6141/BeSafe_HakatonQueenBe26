# T25 - Warnly Admin Safety Watchlist (dashboard)

Branch: `dev/T25/watchlist-dashboard` (from `development` @ 884635e). Scope: `admin-ui/` only. No backend, database,
shared-contract or extension changes. Synthetic data only until Eden approves privacy.

## Sources
- Notion: "AI improvement plan: T20-T26" (T25 + the "Dashboard-only AI flags" update) and T20 (automatic dashboard-only Watchlist).
  The latest dashboard-only contract supersedes the older confirm/distribute flow: **no confirm action, no list distribution,
  no profile links**, AI risk + explicitly unverified attribution, optional dismiss and remove.
- `docs/api-contract.md` (T20 section), `packages/shared/src/moderation.ts` (`AdminWatchlistResponseSchema`,
  `AdminWatchlistPatchSchema`), mocks `docs/mocks/admin.watchlist.*.json`, designs in `docs/design/watchlist/`.

## Decisions
- One protected route `/watchlist`, sidebar entry below Statistics, two segmented views (`?view=accounts`, default Overview).
- The page loads **every** cursor page (`useWatchlistData`), so global totals are real. If a later page fails the loaded part is
  shown with a visible "partial" note and `complete=false`; totals are never presented as global then.
- All metrics derive from the one dataset: flagged accounts = entries; retained severe incidents = sum(incidentCount);
  2+ incidents = count(incidentCount >= 2); critical = count(riskLevel = critical).
- Charts: donut by AI risk level; bars for 1 / 2-4 / 5+ incidents. Plain SVG/CSS (no new dependency).
- Accounts: username search, sort (incidents, risk, confidence, last seen), 10 per UI page, labelled "loaded accounts only"
  unless complete. Drawer opens from the username; dismiss/remove with confirmation, pending, error, refresh after success.
- No Instagram links, no identity claims, confidence described as content-only.
- Production never substitutes mock data: the real transport answers (404 today, until the backend route exists) show an error state.
  The mock/demo data is used only by `npm run dev` (`?scenario=demo` for the 23 synthetic entries) and tests.

## Deferred (not in the contract; not fabricated)
- Per-source breakdown (posts / comments / DMs), daily detection activity, user-report counts: designs show them, but
  `/admin/watchlist` has no such fields. Waiting for Noa.
- "Sexual harassment" Reports view and AI-vs-rules statistics: `AdminEvent`/`AdminStats` have no AI fields. Reports unchanged
  (needs Eden's approval before showing AI response details).
- Backend `GET/PATCH /admin/watchlist` does not exist yet (T23); privacy approval pending.

## File ownership
| Owner | Files |
|---|---|
| Parent | `src/api/*` (client, mockTransport, demoWatchlist, scenarios), `src/i18n/messages.ts`, `src/App.tsx`, `DashboardLayout.tsx`, `icons.tsx`, `src/watchlist/{types,useWatchlistData,WatchlistPage}.ts(x)`, `WatchlistPage.css`, integration tests, this doc |
| A Overview | `src/watchlist/WatchlistOverview.tsx`, `WatchlistOverview.css`, `overviewMetrics.ts`, charts, their tests |
| B Accounts | `src/watchlist/AccountsTable.tsx`, `AccountsTable.css`, `accountsQuery.ts`, their tests |
| C Drawer | `src/watchlist/AccountDrawer.tsx`, `AccountDrawer.css`, their tests |

Wave 0 (parent): API client, mock, data hook, page shell, strings, route, stubs. Wave 1 (A, B, C in parallel, disjoint files).
Wave 2 (parent): integration tests, Playwright HE/EN desktop/mobile, regression, independent review, evidence below.

## Dispatch result
| Agent | Scope | Grade |
|---|---|---|
| A | Overview (KPIs, donut, bars, partial markers) - 14 tests | A |
| B | Accounts (search, sort, 10/page, loaded-only note) - 15 tests | A |
| C | Drawer (details, dismiss/remove confirm, focus trap, errors) - 14 tests | A (header colour follows the design: white, not dark purple) |
| Review | Independent diff review: one blocker (a TS error in a test, fixed), one major (drawer vs table percent rounding, fixed), minor 404 flow (drawer now keeps its message and refreshes on close, fixed) | A- |

## Verification evidence (synthetic data only)
- `npx tsc --noEmit` clean; `npm test` 42 files all passing (Rules, Reports, Statistics, dashboard regressions included);
  `npm run build` OK. `git diff` outside admin-ui and docs/plans is empty (no backend, shared, mocks or extension changes).
- New tests: API client/mock/demo data (10), data hook (5), page integration (12), confidence consistency (1), plus the three components' own suites.
- Playwright (Vite dev with the demo scenario): Overview, Accounts and Drawer in English and Hebrew at 1440 px and 390 px; no horizontal page overflow;
  drawer opens from the inline-end side (right in EN, left in HE, as in the designs); Hebrew search field follows the page direction.
- Not verified: the real backend route (does not exist yet), and visual comparison on real Instagram data (privacy approval pending).

## Real end-to-end integration evidence (T23 backend, PR #34, merged `52022c4`)

Environment (isolated, all local, synthetic data only): PostgreSQL 16 on 127.0.0.1:54330 (temp data dir), migrations via `npm run db:deploy`, backend `WATCHLIST_ENABLED=true`, `TRUST_PROXY=1`, a local self-signed HTTPS reverse proxy (`https://localhost:3493`) that stamps `X-Forwarded-Proto: https` and provisions a short-lived (10 min) `watch_grants` row for the signed-in reviewer session. `DOTENV_CONFIG_PATH` pointed to an empty file, so `backend/.env` was never loaded. Production UI build served by the backend at `/app/` with the real fetch transport. 23 synthetic entries / 109 incidents inserted directly as the table owner.

| Check | Result |
|---|---|
| `GET /admin/watchlist` | 200, 20 entries + `nextCursor`; page 2 = 3 entries, `nextCursor: null`; 23 unique ids |
| Bad cursor / invalid PATCH body / unknown id | 400 / 400 / 404 |
| No cookie, forged cookie (GET and PATCH) | 401 |
| Valid session over plain HTTP | 403 |
| Valid session, grant expired / not present | 403 (UI: generic error + retry; drawer: "nothing was changed", DB unchanged) |
| Grant longer than 15 min | rejected by a DB check constraint |
| UI table (EN + HE) | loads both cursor pages, 10 rows per page |
| Overview KPIs | 23 accounts / 109 incidents, matching the DB |
| Dismiss via drawer | entry deleted, evidence columns nulled (key rows kept), KPIs 22 / 96 after reload |
| Remove via drawer | entry and incidents cascade-deleted |
| External DB delete + reload | reflected in table and KPIs |
| Mobile 390px (EN + HE) | no horizontal overflow |
| admin-ui | tsc clean, 41 files / 642 tests pass, production build OK |
| backend | tsc clean, `test/watchlist.test.ts` passes (in-memory PGlite) |

No change to backend, shared contract, extension or mocks. Nothing committed or pushed.

## Final polish before the PR
- KPI numbers: aligned to the start edge (right in Hebrew, left in English); the number itself stays LTR inside `<bdi>`.
- Hebrew confidence label: "ביטחון בסיווג התוכן" (sort, column, drawer, chart hint).
- Usernames are displayed with a leading `@` (table, drawer title, confirmations, accessible names); the data and the PATCH payload are unchanged.
- Demo usernames are prefixed `synthetic_` (local demo data only; never used in production builds).
- Re-verified on top of `development` @ `dae1466` (T23 + Luna PR #35): admin-ui tsc clean, 41 files / 642 tests, production build OK.

## Remaining T25 requirements / privacy rollout prerequisites
- Per-source breakdown, daily activity and user-report counts: no contract fields yet (needs Noa/Eden).
- "Sexual harassment" Reports view and AI-vs-rules statistics: no AI fields in the Reports contract; needs Eden's approval.
- Privacy rollout: Eden's privacy approval before any real data; `WATCHLIST_ENABLED` stays off in production until then; reviewer access is an operator-managed, short-lived (max 15 min) `watch_grants` row; the deployment needs HTTPS (`req.secure`) and the T23 migrations; keep the hourly `npm run db:cleanup`.
