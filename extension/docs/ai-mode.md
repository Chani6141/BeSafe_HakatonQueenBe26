# AI mode (T22)

The "Warnly AI" switch in the popup turns AI mode on. Then the AI decides what is harmful, and the rules (regex) are
the fallback when it has no answer. With the switch off, the extension works exactly as before.

| Protection | Warnly AI | What checks the texts |
| --- | --- | --- |
| Off | (greyed out) | Nothing |
| On | Off (the default) | The rules, as before |
| On | On | The AI. The rules only when the AI has no answer |

## The flow

```
page (scanner or draft checker)
  └─ ANALYZE_TEXT { source, text, languageHint } ─> service worker
        1. mask personal details (packages/shared/src/redaction.ts, the same code as the server)
        2. the model in the browser (offscreen document)
             sure (confidence above 0.7)                      -> its verdict
             not sure (0.7 or less), failed, or still loading -> step 3
             looks like a high sexual rule (not a draft)      -> step 3: only the server may say
                                                                 "severe sexual offense"
        3. POST /analyze (the server's stronger model)        -> its verdict
             no answer                                        -> null
  <─ AiVerdict | null
page: a verdict -> MatchResult (content/aiResult.ts), null -> the rules decide
```

- **The page waits for the AI.** In AI mode a new item gets its badge only when the answer comes, so a badge never
  appears and then disappears. A failed message (the extension was reloaded) counts as "no answer".
- **Each text is asked once** per page (by source and text). Turning AI mode off, or new rules, forgets the answers,
  and an answer still on its way is ignored.
- **Drafts:** asked after the typing pause, like before. An answer for a text she already changed is thrown away,
  and any change removes the warning at once. The server's safer reply comes first in the warning.
- **The browser model is still loading** (the first time, about a minute for ~120 MB): after 10 seconds the server
  decides, and the model keeps loading for the next texts. After that a text takes about 30 ms.

## A severe sexual offense

Only the server can say it, only for incoming posts, comments and DMs, never for drafts (Eden, 23 Dec 2026):

1. The detection's event is sent as usual (`MATCH_EVENT`, no text).
2. At once, `REPORT_INCIDENT` with the same `eventId` and the author's username goes to
   `POST /watchlist/incidents` (masked text). It is not kept or sent again if it fails.
3. The popover says "We strongly recommend reporting this", and the privacy note says the report includes the
   sender's username.
4. A report of this item adds `username` to `POST /reports`. Every other report stays without usernames.

The author: a DM comes from the person in the chat (`findDmUser`); a caption or a comment from the first profile
link in its block (`findAuthor` in `selectors.ts`). No author found: no incident, and the report has no username.

## The model in the browser

`Xenova/multilingual-e5-small` (Hebrew and English) through Transformers.js. It turns a text into a vector and
compares it with every phrase of every rule (`src/ai/semanticMatcher.ts`). The closest phrase gives the rule; how
close gives the confidence:

| Similarity to the closest phrase | Verdict | Confidence |
| --- | --- | --- |
| 0.92 and up | Harmful, with every rule from 0.92 up | 0.71 to 1 |
| 0.85 and down | Safe | 0.71 to 1 |
| In between | Not sure: the server decides | 0.5 |

Limits chosen with Eden (23 Dec 2026). On `docs/qa/dataset.csv` (288 rows, `scripts/calibrate-local-model.mjs`):
from 0.92 up, 124 of 186 harmful rows, and only 3 of 102 safe rows wrongly marked; up to 0.85, 18 safe rows and
no harmful one; 143 rows in between go to the server. A lower harmful limit (0.90) sends fewer texts to the server
but wrongly marks 20 safe rows, with no server check. `scripts/check-real-model.mjs` runs the real model in
Edge or Chrome on a few texts.

It runs in an **offscreen document** (`src/offscreen/`), a hidden page of the extension: a service worker cannot load
the WebAssembly, and Chrome stops it after 30 seconds. The runtime (`ort/`) comes with the extension, because an
extension may run only its own code, and the manifest allows WebAssembly (`'wasm-unsafe-eval'`). The model files
come from Hugging Face once and stay in the browser's cache. The text never goes there.

Tests and the mock build use a stand-in (`src/ai/fakeModel.ts`, `VITE_LOCAL_MODEL=fake`): a rule match is harmful
and sure, no match is safe and sure, and "maybe" or "אולי" is "not sure".

## The server's model (T21, Noa)

`/analyze` does not exist on the backend yet. Until it does, every "not sure" text gets no answer, and the rules
decide. Recommendation for T21, both free:

1. `omni-moderation-latest` (OpenAI's free moderation endpoint) as a quick first check on the server. It runs only in
   OpenAI's cloud, so it cannot replace the browser model, and it returns category scores without an explanation or
   a safer reply. OpenAI does not say how well it handles Hebrew: test it on `docs/qa/dataset.csv` first.
2. `openai/gpt-oss-120b` on Groq's free tier, with a JSON schema answer in the shape of `AnalyzeResponseSchema`: the
   explanation, what to do, the safer reply and the severe sexual offense mark.

Before going live, check each provider's data retention (Groq: turn on Zero Data Retention).

## Files

| File | Logic |
| --- | --- |
| `src/ai/verdict.ts` | `AiVerdict`, the answer the page gets, and the 0.7 threshold |
| `src/ai/semanticMatcher.ts` | The math of the browser model: closest phrase, verdict, confidence |
| `src/ai/localModel.ts` | The model as the service worker sees it, and the messages to the offscreen page |
| `src/ai/fakeModel.ts` | The stand-in model for tests |
| `src/offscreen/offscreen.ts` | Loads the model, builds the phrase vectors once per rules version, judges a text |
| `src/background/offscreenModel.ts` | Opens the offscreen page and asks it |
| `src/background/analysis.ts` | Mask, browser, server, null: who decides |
| `src/background/worker.ts` | `ANALYZE_TEXT`, `REPORT_INCIDENT`, `SET_AI_ENABLED` |
| `src/content/aiResult.ts` | A verdict becomes a `MatchResult` and the popover's AI text |
| `src/content/scanner.ts`, `draftChecker.ts` | Ask the AI in AI mode, and fall back to the rules |
| `src/ui/components/ExplanationPopover.tsx` | The "Warnly AI" box and the strong recommendation |
| `packages/rule-engine` `resultForRuleIds` | The same result as `matchText`, for rules the AI named |

## Rules to keep

- Every text is masked in the service worker before the model, the server or an incident sees it.
- The text of an analysis is never saved, logged or queued. Only a report and an incident send text, and only once.
- A username leaves the computer only for a severe sexual offense, which only the server can decide.
- No AI answer must never stop the extension: it always falls back to the rules.
