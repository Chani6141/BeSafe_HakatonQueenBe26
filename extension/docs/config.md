# Settings (`src/config.ts`, `src/defaultBackendUrl.ts`)

## What is it?

Two settings that are chosen when the extension is built: which server it talks to, and whether it talks to
a server at all.

## Why do we need it?

So the same code can run against the mock data, a server on our computer or the demo server, without
changing the code. Only the service worker uses these settings.

## What does it define?

| Setting | Values | How to choose |
| --- | --- | --- |
| `API_MODE` | `real` or `mock` | `npm run build:ext` or `npm run build:ext:mock` |
| `BACKEND_URL` | The server's address. The default is `http://localhost:3000` | Set `VITE_BACKEND_URL` before the build |

In `mock` mode the answers come from `docs/mocks` instead of the server.

`src/defaultBackendUrl.ts` holds only the default address. It is separate because the build also needs it,
to write the server's permission in the manifest.

## Example (PowerShell)

```powershell
$env:VITE_BACKEND_URL = "https://our-demo-server.example"
npm run build:ext
```

The settings are part of the built files. After a change, build again and reload the extension in the browser.
Do not put passwords or keys here: anyone who has the extension can read them.
