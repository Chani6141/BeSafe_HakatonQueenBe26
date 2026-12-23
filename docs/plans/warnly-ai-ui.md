# Warnly AI analysis UI (extension)

Branch `dev/ai-ui`. Designs: `docs/design/ai-ui/`. Contract: `docs/api-contract.md`, "T20 · AI contract v2" (`POST /analyze`, draft pending privacy approval).

## Scope

An opt-in "Warnly AI" in the Chrome extension: a switch in the popup and an AI block in the explanation popover. Nothing else changes: no backend, API contract, schema or Watchlist change.

## Decisions

- Off by default. It works only while protection is on.
- Analysis is requested on demand: only when the reader opens the explanation of one flagged item while AI is on (not at scan time, which the draft contract allows). Less text leaves the page.
- Never for `dm_draft`. The request carries only `source`, `text` (up to 5000 code points) and `languageHint`.
- The popover shows `detection.explanation` and `guidance.whatToDo`. It does not show contact details (`resourceIds`) or `suggestedResponse`. A clean result (`detection: null`) and the self-harm support card show no AI block.
- The backend has no `/analyze` route yet, so against the live backend the block shows "unavailable" with "Try again". `build:ext:mock` answers from `docs/mocks/analyze*.json`.

## Workstreams

| # | Workstream | Files owned (write) | Verify |
|---|---|---|---|
| 0 | Shared message types (parent) | `extension/src/messages.ts` | typecheck |
| 1 | Service worker: storage, `/analyze` client, worker, mock | `extension/src/background/*` | `src/background` tests |
| 2 | Popup AI switch, texts (he/en), privacy text | `extension/src/popup/*` | `src/popup` tests |
| 3 | AI block in the popover, i18n | `extension/src/ui/**` | `src/ui` tests |
| 4 | Content script wiring (`onAnalyze`) | `extension/src/content/*` | `src/content` tests |
| 5 | Playground demo (`?ai=ok\|slow\|unavailable\|flaky\|clean\|off`, parent) | `extension/playground/aiSim.ts`, `useBadge.ts` | browser check |

## Dispatch result

All four workstreams returned grade A. Each reported its own tests passing; no file overlap, no conflicts.

Integrated checks: typecheck clean; extension suite 634 tests plus 54 selector tests pass; `build:ext` with `VITE_BACKEND_URL=https://warnly.onrender.com` passes. The end-to-end suite (real Edge with the built extension and a fake server) passes, 49 tests, including a new one for the AI switch, ANALYZE being off by default, and the three-field POST /analyze body. Browser checks of the popover (loading, unavailable, retry, success; English and Hebrew RTL) and of the popup (AI switch, disabled state, `SET_AI_ENABLED` message) were done against the real build and the Playground.

## Open items

- Product and privacy sign-off before `/analyze` is built and before the AI text can leave the browser in production.
- Hebrew AI wording needs a native review. The mascot illustration of the design is replaced by an inline sparkle icon.
- `/analyze` response checks are a hand-written guard (`validate.ts`); keep it in sync with `AnalyzeResponseSchema`.
- Resolving `resourceIds` to contact details locally is not built.

## Later change (T22, 23 Dec 2026)

T22 moved the analysis from on demand to scan time, by Eden's decision: with Warnly AI on, every new text (and the
DM draft after a typing pause) goes to `POST /analyze`, and the server AI's answer alone decides the badge; with no
answer the rules decide. The on-demand analyzer (`src/content/analysis.ts`) was removed. The popover still shows
the answer in the `AiInsight` block, given as an `onAnalyze` that resolves at once. See `extension/docs/ai-mode.md`.
