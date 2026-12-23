# The service worker flow (T12)

This guide follows the flow between the parts of the extension, and then explains what each file does.
To build, load and test it, see [build-and-test.md](build-and-test.md).

**What works today:** the popup, the service worker and the requests are built, and tested with a fake server. The
browser tests send a ready example report and event from `docs/mocks` in place of the scanner (T11, in `src/content/`).
Creating a report from Instagram, and reports with the real server (T09), were not tested yet.

## The parts

| Part | Its role |
| --- | --- |
| **Scanner** (content script, T11, `src/content/`) | Runs inside the Instagram page, checks text and shows the warnings |
| **Popup** (`src/popup/`) | The small window that opens from the Warnly icon: on/off, connection status, privacy text |
| **Service worker** (`src/background/`) | Runs in the background. The only part that talks to the server |

The parts run separately and cannot call each other's functions. They send messages, and
`src/messages.ts` is the agreement on what the messages look like.

```
scanner ──┐                                ┌── GET  /rules
          ├── messages ──> service worker ─┼── POST /events
popup ────┘                      │         └── POST /reports
                            saved copy
                          in the browser
```

The requests to the server are defined in [`docs/api-contract.md`](../../docs/api-contract.md).

## The flows

### 1. The user turns the extension on

1. The popup sends `SET_ENABLED`.
2. The service worker saves the choice, starts a 5-minute timer and downloads the rules.
3. It saves a copy of the rules and sends `RULES_CHANGED` to every open Instagram tab.
4. The popup gets the new status and shows it.

The extension is off after install. While it is off there are no requests at all. Turning it off also stops the
timer, empties the list of waiting events and tells the tabs to stop.

For example, when the user turns it off:

1. Popup to service worker: `SET_ENABLED`, off.
2. Service worker to scanner: `RULES_CHANGED`, "protection is off".
3. The scanner removes its warnings.

The scanner knows about the change, although the popup never talked to it.

### The reminder when Instagram opens while protection is off

1. Instagram opens and the scanner gets "protection is off" from `GET_RULES`.
2. It waits 2.5 seconds, so the reminder does not jump out while Instagram builds its page.
3. If protection is still off, it asks `OFF_REMINDER`.
4. The service worker says yes only once until the browser closes, for all the tabs together. It answers one tab at
   a time, so two tabs that open together do not both get a yes.
5. It says no if the user turned protection off in this browser session: she just chose it.
6. "Turn on protection" in the reminder sends `SET_ENABLED`, on, like the popup does.

The "already reminded" mark is in `chrome.storage.session`, so a refresh, another tab or a new service worker does
not bring the reminder back. Closing the browser clears it.

### 2. The rules stay up to date

1. The service worker checks every 5 minutes, when the browser starts, and when the popup opens (`REFRESH_RULES`).
   It is always automatic: there is no refresh button. To see a rule change at once, open the popup.
2. It sends the version it already has. If nothing changed, the server answers 304 without the rules.
3. If there is a new version, it replaces the copy and tells the tabs.
4. If the server does not answer, the old copy stays in use and the popup shows "offline".

### 3. The scanner finds a match

1. When the page loads, the scanner asks for the rules with `GET_RULES` and checks text inside the browser.
2. For a match it shows the icon at once and sends `MATCH_EVENT`: which rule, where and in which language. **No text.**
3. If sending fails, the event waits in a list (up to 50, the oldest is dropped) and is sent after the next
   successful contact with the server.

### 4. The user presses Report

1. After an explicit click, the scanner sends `SEND_REPORT` with the text and, when available, the author's bare `username`. A retry preserves the complete payload. The backend validates the optional handle in memory and excludes it from storage and logs.
2. The service worker answers `{ ok: true }` only after the server confirmed.
3. If it failed, the user may try again with the same `submissionId`, so the report is counted once.

## The messages (`src/messages.ts`)

The popup does not talk to the scanner, and neither of them talks to the server directly. All communication goes
through the service worker.

**Popup and service worker**

| The popup asks | Message | The service worker answers |
| --- | --- | --- |
| "What is the status?" | `GET_STATUS` | On or off, connected or not, and when the rules were last checked (`ExtensionStatus`) |
| "Turn protection on" or "Turn it off" | `SET_ENABLED` with `enabled` | The new status (`ExtensionStatus`) |
| "Are there new rules?" Sent by itself when the popup opens and protection is on | `REFRESH_RULES` | The status after the check (`ExtensionStatus`) |
| "Turn Warnly AI on" or "off" | `SET_AI_ENABLED` with `aiEnabled` | The new status (`ExtensionStatus`) |

**Scanner and service worker** (the scanner's side is in `src/content/contentScript.ts`)

| The scanner asks or tells | Message | The service worker answers |
| --- | --- | --- |
| "What rules should I use?" | `GET_RULES` | The rules, "protection is off", or "no rules available" (`RulesState`) |
| "I found a match" | `MATCH_EVENT` with `event`, without text | "Got it" (`null`) |
| "The user pressed Report" | `SEND_REPORT` with `report` | Did the server get it? (`ReportResult`) |
| "There are no rules, try again" when the user presses retry in the page | `REFRESH_RULES` | The status after the check (`ExtensionStatus`) |
| "Protection is off. May I remind the user?" | `OFF_REMINDER` | Yes once until the browser closes, otherwise no (`boolean`) |
| "Turn protection on" when the user presses it in the reminder | `SET_ENABLED` with `enabled` | The new status (`ExtensionStatus`) |
| AI mode: "What is this text?" (every new text, and the draft after a pause) | `ANALYZE` with `analysis` | `ok` with the server AI's answer, or `off` / `unavailable`: use the rules (`AiOutcome`). See [ai-mode.md](ai-mode.md) |
| AI mode: "The server AI found grooming signals or unwanted sexual content" | `REPORT_INCIDENT` with `incident` (text and username) | "Got it" (`null`) |
| "Turn Warnly AI on or off" from the popup switch | `SET_AI_ENABLED` with `aiEnabled` | The new status (`ExtensionStatus`) |

**The other direction:** the service worker tells the scanner "something changed" with `RULES_CHANGED`. The message
already has the new `state` (a `RulesState`), so the scanner does not need to ask again. There is no answer.

- **`RulesState`**: may the scanner scan? `ready` (with the rules), `off`, or `unavailable` (no copy and no server:
  show a notice with retry).
- **`ExtensionStatus`**: what the popup shows: `enabled`, `aiEnabled`, `online`, `rulesVersion`, `rulesCheckedAt`.
- **`RulesState`** `ready` also has `ai`: AI mode is on.
- **`ReportResult`**: `ok` is true only after the server confirmed.

Send a message with `sendToBackground({ type: "GET_RULES" })`. TypeScript knows which answer belongs to it.

## What each file does

**Service worker (`src/background/`)**

| File | Logic |
| --- | --- |
| `index.ts` | The entry point. Connects Chrome's events (install, start, timer, message) to `worker.ts` |
| `worker.ts` | The decisions: answers every message, refreshes the rules, turns on and off |
| `events.ts` | The list of waiting events: sends them one by one and keeps those that failed |
| `api.ts` | The requests to the server (rules, events, reports, and in AI mode `/analyze` and `/watchlist/incidents`, masked first), with a time limit, and which failures are worth another try. See [ai-mode.md](ai-mode.md) |
| `validate.ts` | Checks that the server's answer has the right format before it is used |
| `mockApi.ts` | Replaces `api.ts` in a mock build: answers from `docs/mocks` |
| `storage.ts` | Reads and writes what is saved in the browser |
| `tabs.ts` | Sends `RULES_CHANGED` to the open Instagram tabs |
| `fakeChrome.ts` | A small imitation of Chrome, for the tests only |

**Popup (`src/popup/`)**

| File | Logic |
| --- | --- |
| `popup.html`, `popup.css` | The elements and the design, without texts |
| `popup.ts` | The entry point |
| `controller.ts` | What happens when the popup opens and when a control is pressed. The only file here that sends messages |
| `view.ts` | Turns the status into what is on the screen |
| `texts.ts` | All texts in Hebrew and English. The browser's language decides |

**Shared**

| File | Logic |
| --- | --- |
| `src/messages.ts` | The message format |
| `src/config.ts`, `src/defaultBackendUrl.ts` | The server's address, and mock or real |

## What is saved in the browser?

| What | Where | Until |
| --- | --- | --- |
| On or off, Warnly AI on or off, the rules, and if the server was reached | `chrome.storage.local` | The extension is removed |
| Events that wait to be sent (no text) | `chrome.storage.session`, in memory only | The browser closes |
| If the "protection is off" reminder was shown, or the user turned protection off | `chrome.storage.session` | The browser closes |
| The text of a report, an analysis or an incident | Nowhere | – |

Chrome stops the service worker after about 30 seconds without work and starts it again when needed. That is why
nothing important is kept in ordinary variables.

## Rules to keep when changing the code

- Only `SEND_REPORT` may carry text from the page to the server, and only after the user pressed Report. AI mode
  adds `ANALYZE` and `REPORT_INCIDENT`: masked first, and see the rules in [ai-mode.md](ai-mode.md).
- Every detection gets a new `eventId`. Sending it again uses the same `eventId` and data.
- The privacy text in `texts.ts` must match what the system really does. In a report only phone numbers, emails
  and @usernames are replaced (the design also says links and addresses, and that is not correct).
- The browser tests use the ids in `popup.html`, so do not rename them.
