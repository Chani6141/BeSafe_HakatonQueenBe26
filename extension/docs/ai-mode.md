# AI mode (T22)

The "Warnly AI" switch in the popup turns AI mode on. Then the server's AI decides what is harmful, and the rules
(regex) are the fallback when it has no answer. With the switch off, the extension works exactly as before.

| Protection | Warnly AI | What checks the texts |
| --- | --- | --- |
| Off | (greyed out, with a hint) | Nothing |
| On | Off (the default) | The rules, in the browser |
| On | On | The server's AI. The rules only when the AI has no answer |

There is no model in the browser (Eden, 23 Dec 2026). The first version ran `multilingual-e5-small` in an offscreen
page, but it only measures how close a text is to the rule phrases, so it missed harmful texts that no phrase looks
like. No free model that runs in a browser fits: toxicity classifiers catch only rude words, and the safety models
that cover all eight categories in Hebrew weigh about 1 GB.

## The flow

```
page (scanner: every new text; draft checker: the draft after a typing pause)
  └─ ANALYZE { analysis: { source, text, languageHint } } ─> service worker (worker.ts)
        protection or Warnly AI off                    -> { status: "off" }
        api.analyze: mask personal details, cut to 5000, POST /analyze (only these three fields)
          a valid answer with confidence above 0       -> { status: "ok", analysis }
          confidence 0 (the server's own rules fallback),
          an error, no answer or an invalid answer     -> { status: "unavailable" }
  <─ AiOutcome
page: "ok" -> MatchResult (content/aiResult.ts), anything else -> the page's own rules decide
```

- **The server (T21, Noa).** `POST /analyze` runs a local bilingual classifier (TF-IDF over the rules and curated
  examples), and, when it is turned on, OpenAI's `omni-moderation-latest` next to it. When its classifier fails it
  answers with its literal rules and confidence 0. The contract tells the extension to keep its own result then, so
  confidence 0 counts as "no answer".
- **The AI alone decides.** A clean answer means no badge, even when a rule would match. A finding that no rule
  matches gets a badge. A finding whose rule ids this copy of the rules does not know is shown from the server's
  own words, with no event and no Report button (the contract needs rule ids for both).
- **The page waits for the AI.** In AI mode a new item gets its badge only when the answer comes, so a badge never
  appears and then disappears. A failed message (the extension was reloaded) counts as "no answer".
- **Each text is asked once** per page (by source and text). Turning AI mode off, or new rules, forgets the answers,
  and an answer still on its way is ignored.
- **Drafts** are sent too, after the typing pause. An answer for a text she already changed is thrown away, and any
  change removes the warning at once. The server's safer reply comes first in the warning.
- **The popover** shows the answer in Maayan's "Warnly AI" block (`AiInsight`): the AI's explanation and what to do.
  The scanner already has the answer, so it gives the badge an `onAnalyze` that resolves at once with it; the
  block's "checking" and "unavailable" states are not reached in this flow. Self-harm shows the local support card.

## Grooming signals or unwanted sexual content

When the server AI's detection is `grooming_signals` or `sexual_content` with confidence 0.75 or more, only for
incoming posts, comments and DMs, never for drafts (Eden, 23 Dec 2026; `namesSender` in `aiResult.ts`). The
server's `severeSexualOffense` flag is no longer the rule. The server checks the same rule again before it saves an
incident (`backend/src/watchlist.ts`):

1. The detection's event is sent as usual (`MATCH_EVENT`, no text).
2. At once, `REPORT_INCIDENT` with the same `eventId` and the author's username goes to the service worker. It
   first waits for that event and tries to deliver every waiting event, because the server accepts an incident
   only for an `eventId` it already has with the same source. Then it sends `POST /watchlist/incidents` once
   (masked text, no user action), fire-and-forget. It is not kept or sent again if it fails, and nothing with
   the username is saved to storage. If the event could not be delivered, the incident is still tried once and
   the server answers 400.
3. The popover says "We strongly recommend reporting this" above the Report button, and the privacy note says the
   report includes the sender's username.
4. A report of this item adds `username` to `POST /reports`. Every other report stays without usernames.

### The watchlist token

`POST /watchlist/incidents` needs `Authorization: Bearer <token>`, and only this route gets the header. The token
is set at build time: `VITE_WATCHLIST_TOKEN=<token> npm run build:ext`. It must be 43-128 base64url characters
(32 random bytes as base64url); `config.ts` turns anything else, or nothing, into `WATCHLIST_TOKEN = null`, and then
the extension sends **no incident at all** (no request): the watchlist is off. The token is never logged.

The token is a `watchlist:incident` grant that an operator adds to `watch_grants` by hand (see
`backend/WATCHLIST.md`). A grant lasts at most 15 minutes, so a demo needs a fresh token and a fresh build each
time. What the server answers:

| Status | Meaning |
| --- | --- |
| 204 | Processed (the server says no more, also when it ignores the incident) |
| 400 | The body is wrong, or the server does not have the event (`eventId` + `source`) yet |
| 401 | No token, a token in the wrong format, or no grant for it (expired or never added) |
| 403 | The watchlist is off on the server (`WATCHLIST_ENABLED` unset), the request is not HTTPS, or the grant has another scope |
| 429 | Too many requests |

None of them is retried. The e2e build uses a fake token (`e2e/fakeServer.ts`), and the fake server answers 401
without exactly that header.

The author is read by Noa's `findReportUsername` (`selectors.ts`): in a DM the chat header and the bubble's sender
labels must agree; in a comment or a caption exactly one profile link in its row must name it. Not sure: no
incident, and the report has no username. Noa's version sent the username with every report; Eden's decision
limits it to this case.

## Files

| File | Logic |
| --- | --- |
| `src/messages.ts` | `ANALYZE` answers `AiOutcome`; `REPORT_INCIDENT`; `SET_AI_ENABLED`; `RulesState.ai` |
| `src/background/storage.ts` | The `aiEnabled` switch, off after install |
| `src/config.ts` | `WATCHLIST_TOKEN` from `VITE_WATCHLIST_TOKEN`, null when missing or in the wrong format |
| `src/background/api.ts` | `analyze` and `reportIncident`: mask, cut, only the contract's fields; the Bearer token on the incident only, and no request without one |
| `src/background/validate.ts` | An `/analyze` answer must match `AnalyzeResponseSchema` (Maayan, with a parity test) |
| `src/background/worker.ts` | `analyze` (off, ok or unavailable; confidence 0 is unavailable), `reportIncident` (never a draft, never queued; the waiting events go first), `setAiEnabled` (tells the tabs) |
| `src/redaction.ts` | The masking, from `packages/shared/src/redaction.ts`: the same code as the server |
| `src/content/contentScript.ts` | Sends `ANALYZE` and turns the answer into a verdict or null; sends incidents |
| `src/content/aiResult.ts` | A verdict becomes a `MatchResult`, plus the answer for the AI block and the strong-report flag |
| `src/content/scanner.ts` | Asks once per text, waits, falls back to the rules, sends the incident, builds the badge handlers |
| `src/content/draftChecker.ts` | The same for the draft, after the pause |
| `src/content/reports.ts` | Adds the username only for grooming signals or unwanted sexual content (`namesSender`) |
| `src/ui/renderBadge.tsx`, `WarnlyBadge.tsx` | `onAnalyze` and `stronglyRecommendReport` reach the popover |
| `src/ui/components/ExplanationPopover.tsx` | The AI block (`AiInsight`), the strong recommendation and the privacy note |
| `src/popup/*` | Maayan's switch card; the texts say what is sent and when |
| `packages/rule-engine` `resultForRuleIds` | The same result as `matchText`, for rules the AI named |

## Rules to keep

- Every text is masked before it leaves the computer: phone numbers, emails and @usernames.
- The text of an analysis is never saved, logged or queued. Only a report and an incident send text, and only once.
- A username leaves the computer only when the server AI finds grooming signals or unwanted sexual content with confidence 0.75 or more.
- No AI answer must never stop the extension: it always falls back to the rules.

## Tests

- Unit: `src/background/worker.test.ts`, `api.test.ts`, `src/content/scanner.test.ts`, `draftChecker.test.ts`,
  `aiResult.test.ts`, `src/ui/...` (Maayan's AI block tests).
- e2e (real Edge, fake server): `e2e/aiScanner.test.ts` (findings, clean answers, every fallback, drafts, the
  severe case with its incident and report), `e2e/aiPopup.test.ts` (the switch and its texts) and the AI test in
  `e2e/rules.test.ts`. The fake server's `/analyze` answers clean by default; `setAnalyzeAnswer` changes it.
