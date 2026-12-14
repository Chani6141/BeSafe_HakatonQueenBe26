# BeSafe extension: UI kit (T13)

The Warnly UI kit (severity badge, explanation popover with reporting, DM composer warning,
self-harm support card) and the Playground that renders it. The content script (T11) and the
service worker (T12) are not part of this folder yet.

## Setup (clean checkout)

The UI kit reads the official contract types from `packages/shared` (T01) with **type-only**
imports. TypeScript compiles the shared sources, which import Zod, so install the shared
package first. Nothing from it (and no Zod) ends up in the extension bundle.

```bash
cd packages/shared && npm ci     # needed once: gives TypeScript the Zod typings
cd ../../extension && npm ci
```

The shared package does not need to be built for the extension (`npm run build` in
`packages/shared` produces `dist/`, which the extension does not use). If `npm ci` was skipped
in `packages/shared`, `npm run typecheck` fails with many errors, the first kind being
`../packages/shared/src/*.ts: Cannot find module 'zod'`.

## Commands (run in `extension/`)

| Command | What it does |
|---|---|
| `npm run dev` | Playground on http://localhost:5173 |
| `npm test` | Vitest (use this launcher, not plain `npx vitest`; see `scripts/run-vitest.mjs`) |
| `npm run typecheck` | `tsc --noEmit` over `src` and `playground` |
| `npm run build` | Typecheck, then builds the Playground into `dist/` |

## Where the contract is wired

- `tsconfig.json` has the `@besafe/shared` alias (`paths`). Vite and Vitest need no alias
  because `import type` is erased. `src/ui/contract/types.test.ts` fails if any import of
  `@besafe/shared` is not type-only.
- `src/ui/contract/types.ts` re-exports `Source`, `Severity`, `Category`, `Language` and defines
  `MatchResult = official MatchResult & { language }`. The `language` field is a **local
  extension, not the final official contract** (pending team decision).
- `playground/officialMocks.ts` lists how each of the 16 files in `docs/mocks` is used by the
  Playground (`src/ui/contract/officialMocks.test.ts` fails when a mock is added without being
  classified). Production code in `src/` never imports the mocks.
