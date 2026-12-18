# Build and manifest (`vite.extension.config.ts`)

## What is it?

The instructions that turn our TypeScript code into a folder that the browser can load as an extension. They
also create `manifest.json`.

## Why do we need it?

The browser does not run TypeScript, and it does not load an extension without a manifest. The manifest is the
extension's identity card: its name, its parts and what it is allowed to do.

It is separate from `vite.config.ts`, which builds the Playground of the UI kit (T13).

## What does it create?

`npm run build:ext` creates `dist-extension/`:

| File | Made from | What it is |
| --- | --- | --- |
| `manifest.json` | `vite.extension.config.ts` | The identity card |
| `background.js` | `src/background/index.ts` | The service worker |
| `popup/popup.html`, `popup.js` | `src/popup/` | The popup |

The scanner (T11) is not here yet. It needs its own build, because the browser needs it as one file without imports.

## What does the manifest allow?

| Permission | Why |
| --- | --- |
| `https://www.instagram.com/*` | To tell open Instagram tabs that the rules changed |
| The server's address only | To get rules and send events and reports |
| `storage` | To save the rules and the on/off choice in the browser |
| `alarms` | To check for new rules every 5 minutes |

The extension has no permission for any other site.

## Load it in Chrome

1. Run `npm run build:ext`.
2. Open `chrome://extensions` and turn on "Developer mode".
3. Press "Load unpacked" and choose the `dist-extension` folder.

After every build, press the reload button on the extension's card.
