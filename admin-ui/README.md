# Warnly Admin UI

React + Vite admin dashboard for BeSafe (UI brand: "Warnly"). The team uses it to manage detection rules, review
anonymous reports and follow statistics. `npm run dev` and the tests use an **in-memory mock Admin API**; the production
build uses the real Admin API of the backend (see [Real Admin API](#real-admin-api-production-build)).

## Features

- **Sign-in and route guard**: nothing protected renders or loads before sign-in. A 401 from any request
  (including a save) returns to sign-in.
- **Rules**: list with category, severity, keywords (HE/EN) and a working On/Off switch, 10 rules a page (the page
  is kept in the address, `?page=3`). Each language shows its first three keywords, with "Show more (+N)" for the rest.
- **Rule editor** (`/rules/:ruleId`): category, severity, active, keywords, reasons and rewrites, validated with the
  shared schemas (a `self_harm` rule cannot have rewrites). Only changed fields are sent (PATCH); a failed save keeps
  the draft.
- **Test box**: runs the shared matcher locally on a sample sentence, against the active rules with the edited rule
  replaced by its draft. No network call; the sample is never sent, stored or logged.
- **Reports** (`/reports`): user reports by default, or all flags; newest first; filters for rule, severity, source and
  dates; expandable excerpts for reported events only; 10 per page (server-side paging).
- **Statistics** (`/statistics`): total flags, total user reports, top rule and flags by severity, for an optional date
  range, with Refresh.
- **Watchlist** (`/watchlist`): accounts the server's AI flagged for grooming signals or unwanted sexual content (confidence 0.75 or more)
  (`GET /admin/watchlist`, 20 a page, "Load more" follows `nextCursor`). Every row says it is an AI suspicion with an
  unverified author; usernames are plain text, never links. A details drawer shows the risk level, the AI confidence
  (about the content only), detections, first/last detected and the latest masked excerpt. Dismiss (false positive)
  and Remove (deletes the entry and its evidence) each need a confirmation step (`PATCH /admin/watchlist`). A 403
  (feature off, or no reviewer grant) shows a calm "not available" screen. No account warnings or enforcement.
- The dark sidebar (navigation, language, sign out) stays in view while a long page scrolls (from 820 px wide; below
  that it sits above the content).
- Loading, empty and error-with-retry states on every screen; Hebrew and English with RTL/LTR; layouts for 1024 px
  and 1440 px.

## Tech stack and prerequisites

React 19, Vite 8, TypeScript 7, `react-router` 7, Vitest 5 with Testing Library and jsdom. Node >= 22.18 (jsdom 31 may
print an `EBADENGINE` warning on older Node versions; install, tests and build still worked on Node 24.12).

The API contract (Zod schemas) and the rule matcher are imported from `packages/shared` (`@besafe/shared`) and
`packages/rule-engine` (`@besafe/rule-engine`) through Vite aliases and `tsconfig` paths that point at their sources.
Only `shared` needs installing (the rule engine has no runtime dependencies):

```bash
cd packages/shared && npm ci
cd ../../admin-ui && npm ci
```

## Commands (run from `admin-ui/`)

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server (mock API) |
| `npm run build` | Typecheck, then production build into `dist/` with base `/app/` (real API) |
| `npm run preview` | Serve the production build locally. It has no backend, so sign-in fails; to try the real API, start the backend, which serves `dist/` at `/app/` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run the whole suite once (Vitest, through `scripts/run-vitest.mjs`) |
| `npm run test:watch` | Vitest in watch mode |

## Mock mode

Run `npm run dev`, open the printed URL and sign in with the mock-only password **`warnly-demo`**. The language
follows the browser and can be switched on every screen (not persisted).

Choose the mock's data and behavior with `?scenario=` on the URL (read once at page load). A scenario applies to all
data requests: rules, rule edits, reports, statistics and the watchlist.

| URL | Data and behavior |
| --- | --- |
| `/login` | Official mocks from `docs/mocks`: one rule, two report events (one reported) and one watchlist entry |
| `/login?scenario=demo` | Local demo set: eight rules (`rule_01`..`rule_08`), twelve events (five reported) and 23 fictional watchlist entries (two pages) |
| `/login?scenario=empty` | Valid responses with no data: the empty states |
| `/login?scenario=error` | Every data request answers with the official 500 body: error state with retry |
| `/login?scenario=unauthorized` | Every data request answers 401: back to sign-in |
| `/login?scenario=slow` | Default data with 2.5 s delays, to see loading states |
| `/login?scenario=saveError` | Like `demo`, but `PATCH` answers 500, to try the failed-save flow |
| `/login?scenario=watchlistDenied` | Like `demo`, but the watchlist answers 403: the "not available" screen |

The mock is stateful per page load: a saved rule is what the next list request returns, and a reload resets it.
Reports and statistics are computed from the same events, so they always agree.

## Project structure

```
src/
  api/          ApiClient, Transport seam, real fetch transport, mock Admin API, scenarios, demo data
  routing.ts    Router basename from the Vite base path
  auth/         AuthProvider (in-memory), RequireAuth (route guard)
  components/   shared states, dashboard layout, severity pill, switch, editor/ parts, icons
  editor/       draft model, validation, PATCH payload, save failure kinds
  matcher/      local test box: compiles rules and runs the shared matcher
  reports/      Reports query building, date range logic, paging helpers (also used by Statistics)
  hooks/        useAsync, useApiResource (401 -> sign-in; stale answers ignored)
  i18n/         Hebrew and English messages
  pages/        Login, Rules, RuleEditor, Reports, Stats
  styles/       design tokens, base CSS, bundled Rubik font (OFL)
```

## Contract, matcher and dates

- Every response is validated at runtime with the shared Zod schemas. Mock replies use the official files in
  `docs/mocks` (never modified); demo data lives in `src/api/demoRules.ts` and `src/api/demoReports.ts`.
- The mock implements `POST/GET/DELETE /admin/session`, `GET /admin/rules`, `PATCH /admin/rules/{ruleId}`,
  `GET /admin/reports` and `GET /admin/stats`; data routes answer 401 without a session.
- **Matcher**: `matchText()` alone decides match or no match. `normalize()` and `buildPattern()` are used only to name
  the matched keyword.
- **Dates** (Reports and Statistics): the fields pick whole days in the viewer's time zone and are sent as UTC with
  a `Z`. `from` is the start of the first day; `to` is the start of the day *after* the chosen last day, because the
  contract's `to` is exclusive. An invalid date, or `from` after `to`, shows a message and sends nothing.
- **Privacy**: an unreported event never shows text, even if the data carried some. Excerpts are plain text.

## Testing

`npm test` runs the whole suite. `src/test/setup.ts` raises Testing Library's wait to 4 s so slow parallel runs do
not fail spuriously. Use `npm test` rather than bare `npx vitest`: on Windows a Node started with a lowercase drive
letter makes Vitest load twice, and the launcher prevents that.

## Real Admin API (production build)

- `npm run dev` and the tests use the in-memory mock. `npm run build` (which builds with base `/app/`) always uses the
  real Admin API: `src/api/fetchTransport.ts` sends relative same-origin requests (`/admin/...`) with
  `credentials: "same-origin"`, so the browser carries the server's HttpOnly session cookie. The code never reads or
  stores the cookie or the password. `import.meta.env.DEV` is false in a build, so the mock and its demo password
  are not in the bundle (checked by searching `dist`).
- The page is served by the backend under `/app` (see `backend/README.md`), so the router uses the basename `/app`
  (`src/routing.ts`) while API calls stay at `/admin/...`.
- To try the real API locally, build here and start the backend: it serves `admin-ui/dist` at `/app/`.
- On start (and after a reload) the app asks `GET /admin/session` whether the cookie is still valid, shows a loading
  state meanwhile, and keeps the current page when it is. If the server cannot be reached it says so with a retry
  instead of signing you out. The UI keeps this only in memory; the cookie stays valid until it expires.

## Security notice

> **The dev mode uses mock authentication only. Never deploy a dev build.**
> The demo password is part of the dev client code and is not a secret; the production build does not contain it.
> The route guard only controls what the UI renders; real protection is enforced by the server, which checks its signed
> session cookie on every `/admin` request. The UI stores nothing (no storage, and it never reads the cookie); after a
> reload it asks the server whether the session is still valid. Never commit real credentials, keys or `.env` files.

## Known limitations

- A locked-out sign-in (too many wrong attempts) is shown as a wrong password.
- Verified locally against the backend and a local PostgreSQL; not yet verified on the live HTTPS deployment (Render)
  or the shared Supabase database.
- The test box uses the shared matcher (`@besafe/rule-engine`), but extension integration and end-to-end verification against the real extension are still pending: the extension does not use the matcher yet.
- There is no CI workflow for `admin-ui`, and `npm audit` reports a Zod 3.25 advisory in `packages/shared`.
