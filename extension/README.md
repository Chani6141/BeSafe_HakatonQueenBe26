# BeSafe extension (Warnly)

The Chrome extension: the scanner that runs in Instagram (T11, `src/content/`), the service
worker (T12, `src/background/`), and the UI kit (T13, `src/ui/`).

The UI kit: severity badge, explanation popover with reporting,
DM composer warning with safer alternatives, and the self-harm support card. Everything renders
inside its own Shadow DOM, so Instagram's CSS cannot reach it and it never edits Instagram's text
or layout. The folder also holds the Playground that renders the kit.

## Setup (clean checkout)

The kit reads the official contract types from `packages/shared` (T01) with **type-only**
imports. TypeScript compiles the shared sources, which import Zod, so install the shared package
first. Nothing from it (and no Zod) ends up in the extension bundle.

```bash
cd packages/shared && npm ci     # once: gives TypeScript the Zod typings (no build needed)
cd ../../extension && npm ci
```

Without the first step, `npm run typecheck` fails with
`../packages/shared/src/*.ts: Cannot find module 'zod'`.

**Node:** `engines` requires Node >= 22.18 (the selectors tests use Node's native TypeScript test
runner). `jsdom@31` and its dependency `w3c-xmlserializer@6` additionally declare
`^22.22.2 || ^24.15.0 || >=26`, so `npm ci` prints an `EBADENGINE` warning on other versions
(seen on Node 24.12.0). It is only a warning: install, tests and build succeed.

## Commands (run in `extension/`)

| Command | What it does |
|---|---|
| `npm run dev` | Playground on http://localhost:5173 |
| `npm test` | Everything below: `test:ui`, then `test:selectors` |
| `npm run test:ui` | Vitest for the UI kit (use this launcher, not plain `npx vitest`; see `scripts/run-vitest.mjs`) |
| `npm run test:selectors` | Node test runner for the T10 selectors (`test/`) |
| `npm run test:watch` | Vitest in watch mode |
| `npm run typecheck` | `tsc --noEmit` over `src` and `playground` |
| `npm run build` | Typecheck, then builds the Playground into `dist/` |
| `npm run build:ext` | Typecheck, then builds the extension into `dist-extension/` (T12). Load this folder in `chrome://extensions` |
| `npm run build:ext:mock` | The same, with answers from `docs/mocks` instead of the backend |
| `npm run test:e2e` | Browser tests (Playwright): the built extension in Edge, with a fake server, in the background |
| `npm run test:e2e:show` | The same tests in a window you can watch, slowly (about 1 to 3 minutes). Good for screenshots |

## Extension guides

- [Service worker flow](docs/service-worker-flow.md): the flow between the scanner, the popup, the service worker and the server, and what each file does
- [How the scanner works](docs/scanner-plan.md): the scanner (T11) step by step, what each file does, and a diagram
- [Build and test](docs/build-and-test.md): how to build, load and check the extension

## Folder overview

```
src/ui/
  renderBadge.tsx              public entry point: severity badge + popover
  renderComposerWarning.tsx    public entry point: DM composer warning / support card
  viewModels.ts                the narrow input the components consume
  components/                  badge, popover, report button, snackbar, composer, support card
  contract/                    contract types and the adapter MatchResult -> view models
  shadow/                      Shadow DOM mount helper
  reporting/  snackbar/        report state machine and the page-level message
  popover/  composer/          popover positioning, clipboard copy
  i18n/  support/  styles/  fonts/   he/en strings, ERAN/SAHAR links, design tokens, Rubik
src/content/                   the scanner (T11) and the Instagram selectors (T10)
src/background/                the service worker (T12)
src/popup/                     the extension popup
e2e/                           Playwright tests with the built extension and a fake server
playground/                    dev-only page with a mock Instagram; never imported by src/
```

## Using the UI kit

Both functions take the container to render into, the matcher's `MatchResult`, and handlers.
Choosing the container is the caller's job. Each call appends exactly one `<warnly-ui>` host as
the **last child** of that container and changes nothing else in the page (the report snackbar
adds one zero-size host to `document.body` while a message is shown).

```ts
import { renderBadge } from "./ui/renderBadge";
import { renderComposerWarning } from "./ui/renderComposerWarning";

// Incoming post / comment / DM: badge + popover. Resolve = reported, reject = failed.
const badge = renderBadge(metaRow, result, { onReport: () => sendReport(...) });

// Outgoing DM draft: warning (or support card) just above the message box.
const warning = renderComposerWarning(composerAnchor, result, {
  onCopy: (text) => track(text),
});

badge.update(nextResult);     // re-render; matched: false removes the UI
warning.update(nextResult);   // after each typing check; also brings back a dismissed warning
badge.unmount();              // remove it and free its React root
warning.unmount();
```

Calling a function again for the same container updates it instead of adding a second one.
Optional handler fields: `alreadyReported` (badge) and `onDismiss` (warning). The
`update`/`unmount` handles and these two fields are proposals, not part of the official contract.

Behaviour worth knowing:
- Language and direction come from `result.language` (he = RTL, en = LTR).
- The support card is shown whenever `hasSelfHarm` is true, even if another category ranks first,
  and never together with alternatives. `displayCategories` is rendered in the order supplied
  (the UI never sorts, groups or matches), and "Show all (N)" counts every explanation.
- The warning never writes to the message box, sends, or blocks sending. Focus is never taken when
  it appears, and after dismissing it returns to the element the user came from.

## Contract dependency

- `tsconfig.json` has the `@besafe/shared` alias; `src/ui/contract/types.test.ts` fails if any
  import of it is not type-only.
- `language`, `hasSelfHarm` and `displayCategories` are part of the official `MatchResult` in
  `packages/shared` (merged into `development`); `src/ui/contract/types.ts` re-exports the official
  type with no local additions, and `types.test.ts` pins that.
- No official `MatchResult` mock exists yet; the Playground uses its own fixtures.

## Mocks in the Playground

`playground/officialMocks.ts` classifies each of the 16 files in `docs/mocks`
(`src/ui/contract/officialMocks.test.ts` fails if one is added without being classified).
The rule data, the sample draft texts, the report confirmation and the failure response drive
the Playground. The backend and admin mocks are HTTP bodies with no UI state, so they are
classified with the reason instead of being rendered. Production code in `src/` never imports
the mocks or the Playground.

## Verification status and limitations

- Verified with the automated tests and by hand in the **Playground** (mock Instagram page,
  simulated report and clipboard results), in Hebrew and English, including keyboard-only use.
  The scanner (T11) was checked on real Instagram on 21 December 2026 in Chrome, with the two demo
  accounts, in Hebrew and English: badges on received DMs, comments and replies, and none on a
  harmless message; the DM draft bubble with 3 rewrites, also in the small chat window; reports,
  and "already reported"; the off reminder. The results are in `docs/qa/test-cases.md`.
  If no badge shows, see "Load it in Chrome" in [build-and-test.md](docs/build-and-test.md).
- The report snackbar never takes focus. After a failed report, retry with the Report button
  (the snackbar's "Try again" is also reachable with Tab).
- SAHAR opening hours are not shown (unconfirmed). Persisting reports across page reloads is out
  of scope.
