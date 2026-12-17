# Warnly Admin UI (T14)

React + Vite admin dashboard for BeSafe (the UI brand is "Warnly"). T14 delivers the **shell, sign-in and
a read-only rules list, running entirely on mock data**. There is no backend connection yet.

## Security notice

> **Mock authentication only. Do not deploy this build as a live admin application.**
>
> - Sign-in is a temporary stand-in for the real Admin API (due 2026-12-21). It is **not real security**.
> - The demo password (`warnly-demo`) is part of the client code, so anyone who can load the app or read its
>   JavaScript bundle can see it. It is not a secret and not a credential.
> - The route guard only controls what the UI renders. Real protection must be enforced by the server
>   (session cookie and a check on every request); the follow-up task replaces the mock with that.
> - Nothing is persisted: no `localStorage`, `sessionStorage`, cookies or tokens. A refresh signs you out.
> - Never reuse a real password here, and never commit real credentials, keys or `.env` files.

## Status

| Area | Status |
| --- | --- |
| Sign-in: loading, inline wrong-password error, sign out | Implemented (mock) |
| Route guard: nothing protected renders or loads before sign-in | Implemented |
| Dashboard layout: sidebar with Rules, Reports, Statistics | Implemented |
| Rules list (read-only): category, severity, keywords (HE/EN), status | Implemented |
| Shared loading, empty and error-with-retry states | Implemented |
| Hebrew / English with RTL / LTR | Implemented |
| Reports and Statistics screens | Placeholders only |
| Rule editing, interactive toggles, matcher test box | Not in T14 (follow-up task) |
| Creating new rules ("New rule") | Outside the MVP |
| Real HTTP client and Admin API integration | Not in T14 (follow-up task) |

## Prerequisites

- Node >= 22.18. jsdom 31 expects Node `^22.22.2 || ^24.15.0 || >=26`, so older versions print an
  `EBADENGINE` warning on install. In our verified environment (Node 24.12) the warning did not prevent
  installation, tests or the build (`extension/` shows the same warning).
- The API contract (Zod schemas and types) lives in `packages/shared` and is imported as `@besafe/shared`
  through a Vite alias and a `tsconfig` `paths` entry that point at its sources. Install it first:

```bash
cd packages/shared && npm ci
cd ../../admin-ui && npm ci
```

## Scripts

Run from `admin-ui/`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck, then production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest (jsdom) through `scripts/run-vitest.mjs` |
| `npm run test:watch` | Vitest in watch mode |

`npm test` uses a small launcher because a Windows shell that starts Node with a lowercase drive letter
(`c:\...`) makes Vitest load twice. The launcher fixes the path and is a plain pass-through elsewhere.

## Try it (mock mode)

Run `npm run dev`, open the printed URL and sign in with the mock-only password **`warnly-demo`**. Any other
password shows the inline "wrong password" error, and an empty password shows a separate inline validation
message ("Enter the password.") without calling the mock. After sign-in you land on Rules. "Sign out" ends the mock
session as well as the UI state.

Hebrew and English: the language follows the browser by default, and the language control on the sign-in
screen and in the sidebar switches it. The layout mirrors between RTL and LTR. The choice is not persisted.

Choose the mock's behavior with `?scenario=` on the page URL. It is read once when the page loads:

| URL | What you get |
| --- | --- |
| `/login` | The official rules mock (`docs/mocks/admin.rules.response.json`): one rule |
| `/login?scenario=demo` | A local eight-rule demo list that matches the design |
| `/login?scenario=empty` | A valid response with no rules: the empty state |
| `/login?scenario=error` | The official 500 body for the rules request: the error state with retry |
| `/login?scenario=unauthorized` | The official 401 body for the rules request: back to sign-in |
| `/login?scenario=slow` | 2.5 s delays, to see the loading state |

## Contract and mocks

- **Official contract only.** Every response is validated at runtime with the Zod schemas from
  `@besafe/shared` (`AdminRulesResponseSchema`, `ErrorResponseSchema`, and `AdminLoginRequestSchema` for the
  sign-in request). This package has no Zod dependency of its own, so there is a single copy of Zod.
- **Official mocks by default.** The in-memory mock answers with the files in `docs/mocks`:
  `admin.rules.response.json`, `error-400.json`, `error-401.json`, `error-404.json` and `error-500.json`.
  Replies are cloned, so nothing can mutate them. Nothing in `docs/mocks` is modified or added.
- **Mock routes.** `POST /admin/session` (204, or 401 for a wrong password), `DELETE /admin/session` (204, or
  401 without a session), `GET /admin/rules` (200, or 401 without a session). Any other route answers 404.
- **Local demo data.** `src/api/demoRules.ts` is the only non-official data: eight rules mirroring the
  rules-list design. It is never written to `docs/mocks`.
- The admin contract is still a review draft owned by the team.

## How it is built

```
src/
  api/          ApiClient (login, logout, listRules), Transport seam, in-memory mock Admin API,
                ApiClientProvider (one shared client), local demo fixture
  auth/         AuthProvider (in-memory state), RequireAuth (route guard)
  components/   shared states (Loading / Empty / Error / AsyncView), dashboard layout, severity pill,
                read-only switch, keywords, language switcher, icons
  hooks/        useAsync, useApiResource (a 401 sends the user back to sign-in)
  i18n/         Hebrew and English messages, language provider
  pages/        LoginPage, RulesPage, PlaceholderPage
  styles/       design tokens, base CSS, bundled Rubik font (OFL)
```

Stack: React 19, Vite 8, TypeScript 7, `react-router` 7, Vitest 5 with Testing Library and jsdom.

- **One client, one session.** `ApiClientProvider` gives the same client to sign-in and to every protected
  screen, so signing in and out affects both.
- **Route guard.** Until the user is signed in, `RequireAuth` renders only a redirect to `/login`. A 401 from
  a protected request signs the user out; other errors become the retryable error state.
- **Login errors stay inline.** A wrong password shows the error under the field on the same screen; the
  typed value is kept and focus returns to the field.
- **Severity comes from the data**, never from the category. A `self_harm` rule keeps its own severity and
  only adds the design's "support" tag.
- **Read-only by design.** The status switch is shown as in the design but is disabled, with an On/Off label.
  Keywords show both languages, each with its own `lang` and `dir`.
- **Design source.** Colors, type, spacing and copy follow the approved admin boards (`docs/design/WarnlyAdmin`).
  Board annotations (ADM-1, BE-10, "Waiting for list") are design notes and are not rendered. The language
  control, the loading/empty/error states and a few messages are additions the designs do not show.

## Known limits

- The mock and demo data are bundled on purpose, because T14 has no backend. The follow-up task adds a real
  HTTP transport behind the `Transport` seam in `src/api/client.ts` and removes them.
- The official rules mock holds a single rule, so the list only looks like the design with `?scenario=demo`.
- `npm audit` reports an advisory for Zod 3.25 in `packages/shared`. It is not changed here and is the team's
  call.
