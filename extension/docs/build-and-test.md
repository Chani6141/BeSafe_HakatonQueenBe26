# Build and test the extension (T12)

How the code becomes an extension that Chrome can load, and how we check it.
For what the code does, see [how-it-works.md](how-it-works.md).

## Build

Chrome does not run TypeScript, and it does not load an extension without a manifest: the identity card with its name,
its parts and what it is allowed to do. `vite.extension.config.ts` creates both. It is separate from `vite.config.ts`,
which builds the Playground of the UI kit (T13).

| Command | Server |
| --- | --- |
| `npm run build:ext` | The backend on `http://localhost:3000` |
| `npm run build:ext:mock` | No server: answers from `docs/mocks` |

For another server (PowerShell):

```powershell
$env:VITE_BACKEND_URL = "https://our-demo-server.example"
npm run build:ext
```

The address becomes part of the built files and of the manifest. Do not put passwords or keys in these settings:
anyone who has the extension can read them.

The result is `dist-extension/`:

| File | Made from |
| --- | --- |
| `manifest.json` | `vite.extension.config.ts` |
| `background.js` | `src/background/` |
| `popup/popup.html` and its files | `src/popup/` |

The scanner (T11) will need its own build, because Chrome needs it as one file without imports.

## What the manifest allows

| Permission | Why |
| --- | --- |
| `https://www.instagram.com/*` | To tell open Instagram tabs that the rules changed |
| The server's address only | To get rules and send events and reports |
| `storage` | To save the rules and the on/off choice |
| `alarms` | To check for new rules every 5 minutes |

## Load it in Chrome

1. Run `npm run build:ext`.
2. Open `chrome://extensions` and turn on "Developer mode".
3. Press "Load unpacked" and choose the `dist-extension` folder.

After every build, press the reload button on the extension's card.

## Unit tests

`npm run test:ui` runs all unit tests. To run only these parts:
`node scripts/run-vitest.mjs run src/background src/popup`

## Browser tests (`e2e/`)

Unit tests check each part alone, with an imitation of Chrome. The browser tests load the built extension in a real
browser and use it like a user does: turn it on, refresh, lose the connection, close the browser. They do not open
Instagram and do not check the scanner (T11).

```
test ── clicks and messages ──> extension in the browser ── requests ──> fake server
  └──────────── changes its answers, reads what it got ─────────────────────┘
```

**Why a fake server, if we have a real one?** A test has to stop the server, make it fail, and see exactly what was
sent, or that nothing was sent. The fake server follows `docs/api-contract.md`, checks requests with the schemas of
`packages/shared`, and its data comes from `docs/mocks`. It does not save anything or hide personal details, so these
tests do not prove that the real server works.

### The flow of a run

1. `build.setup.ts` builds the extension once into `dist-e2e/`, with the fake server's address from `settings.ts`.
2. For every test, `extension.ts` starts a clean fake server and a clean browser, and closes both at the end.
3. The test presses buttons in the popup or sends messages in place of the scanner, and checks what the server got.

| File | Logic |
| --- | --- |
| `playwright.config.ts` | The order (build, then test) and the time limits |
| `e2e/settings.ts` | The fake server's address, and which browser to use |
| `e2e/fakeServer.ts` | The fake server: `setRules`, `setMode(route, "ok" / "error" / "hang")`, `stop`, `start`, `requests` |
| `e2e/extension.ts` | Opens the browser and the popup, and sends messages |
| `e2e/rules.test.ts` | Install, on and off, refresh, offline, browser restart, the 5-minute timer |
| `e2e/eventsAndReports.test.ts` | Events and reports, and what happens when they fail |
| `e2e/popup.test.ts` | Hebrew, English, and keyboard only |
| `e2e/fakeServer.test.ts` | Checks the fake server itself |

### How to run

First run `npm ci` in `packages/shared` and in `extension`. The tests use the installed Microsoft Edge and open no window.

| Command | What it runs |
| --- | --- |
| `npm run test:e2e` | Everything |
| `npm run test:e2e -- rules.test.ts` | One file |
| `npm run test:e2e -- -g "keyboard only"` | Tests with these words in their name |

To use Playwright's own Chromium, run `npx playwright install chromium` once and set `E2E_CHANNEL` to `chromium`.
If port 43117 is taken, set `E2E_PORT` to another one.

### When adding a test

- Wait for a result (`expect.poll`, `await expect(...)`), never for a fixed time.
- Before checking that nothing was sent, call `extension.waitForSentRequests()`. Otherwise the check may run too early
  and pass by mistake.
- Find elements in the popup by id, not by text, because there are two languages.
