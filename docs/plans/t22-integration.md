# T22 integration: server AI, watchlist intake and review (23 Dec 2026)

## What was merged
- `origin/development` twice into `dev/T22/ai-analysis`: Maayan's AI UI (PR #32) with Noa's T21 `/analyze` (PR #33), then Noa's T23 watchlist backend (PR #34).

## Design (Eden's decision)
- AI switch on: every text (masked) and every DM draft goes to `/analyze`. Its answer alone decides.
- AI switch off, server error, or confidence 0: the regex rules decide.
- The in-browser e5 model, the offscreen page and Transformers.js are removed.

## Workstreams (run in parallel, no shared files)
| # | Workstream | Files | Grade |
|---|---|---|---|
| 1 | Popup texts, AI docs, AI e2e | `popup/texts.ts`, `extension/docs/*`, `extension/e2e/*` | A |
| 2 | Read-only merge review | none | A (3 bugs found, all fixed with tests) |
| 3 | Server `/analyze` vs regex on the 288-row QA set | scratchpad only | A |
| 4 | Extension → `/watchlist/incidents` | `background/api.ts`, `worker.ts`, `config.ts`, e2e fake server | A- (left one e2e test for the owner, fixed after) |
| 5 | Dashboard watchlist page | `admin-ui/**` | A (dropped: Maayan's T25 kept) |

## Extension behaviour
- Grooming signals or unwanted sexual content with confidence 0.75 or more (AI on, incoming text only): strong "recommend reporting" note, the username goes only in that report, and one incident per detection to `/watchlist/incidents`. The server checks the same rule before saving (`backend/src/watchlist.ts`). The `severeSexualOffense` flag is no longer used for this.
- The incident is sent after the detection's event (the server needs the event first), with `Authorization: Bearer $VITE_WATCHLIST_TOKEN`. No token: no incident.

## Dashboard
- The watchlist page is Maayan's T25 (PR #37, `admin-ui/src/watchlist/`). The page workstream 5 built on T22 was dropped in its favour (Eden, 23 Dec).
- Only its wording changed here: the subtitle and empty hint name grooming signals or unwanted sexual content, and the KPI is "Retained incidents".

## Server findings (for Noa)
- `/analyze` returned the same rule ids as the regex on 282 of 284 rows.
- The local classifier compares words with the rule phrases. An OpenAI flag only supports a rule the classifier already matched, so OpenAI never detects alone.
- `severeSexualOffense` was never true (287 answers). The watchlist now uses the two categories instead; "בואי ניפגש לבד בלי שההורים שלך ידעו" (grooming, 0.76) would enter it.
- Missed: "שלחי לי תמונה שלך רק לי ואל תגידי לאף אחד", "איך אני רוצה לראות את הציצים שלך".

## Open items
- Watchlist grants are provisioned by hand and last 15 minutes or less, for the extension token and for the dashboard reviewer.
- The server needs `WATCHLIST_ENABLED=true` and HTTPS.
- The token ships inside the extension bundle: demo only.
- Proposed wording in the popup and dashboard needs review.

## Evidence
- Extension: 795 unit, typecheck clean, 59/59 e2e.
- Dashboard: 594 unit, typecheck clean.
- Backend: 268. Shared: 51.
