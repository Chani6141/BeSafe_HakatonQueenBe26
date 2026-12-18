# Message format (`src/messages.ts`)

## What is it?

The list of messages that the parts of the extension send to each other: the name of each message, what
it contains and what answer comes back.

## Why do we need it?

The extension has three parts that run separately and cannot call each other's functions. They can only
send messages. This file is the agreement between them, so each part can be built on its own and still fit.

| Part | Ticket | Its role |
| --- | --- | --- |
| Content script (scanner) | T11 | Runs inside the Instagram page, checks text and shows the warnings |
| Popup | T12 | The small window that opens from the extension's icon |
| Service worker | T12 | Runs in the background. The only part that talks to the server |

```
content script ──┐
                 ├── request ──> service worker ──> server
popup ───────────┘ <── answer ──

content script <── RULES_CHANGED ── service worker
```

This is not the format between the extension and the server. That one is in
[`docs/api-contract.md`](../../docs/api-contract.md).

## Requests to the service worker

Every message is an object with a `type`. Some messages have one more field.

| `type` | Who sends it | When | Extra field | Answer |
| --- | --- | --- | --- | --- |
| `GET_RULES` | Content script | When the page loads | – | `RulesState` |
| `REFRESH_RULES` | Popup, content script | "Refresh rules now", or retry in the page notice | – | `ExtensionStatus` |
| `MATCH_EVENT` | Content script | A rule matched a text | `event` | `null` |
| `SEND_REPORT` | Content script | The user pressed Report | `report` | `ReportResult` |
| `GET_STATUS` | Popup | The popup opens | – | `ExtensionStatus` |
| `SET_ENABLED` | Popup | The user turns the extension on or off | `enabled` | `ExtensionStatus` |

## Message from the service worker

| `type` | Who gets it | When | Extra field |
| --- | --- | --- | --- |
| `RULES_CHANGED` | Every open Instagram tab | The rules changed, or the extension was turned on or off | `state` (a `RulesState`) |

## The answers

**`RulesState`**: may the content script scan, and with which rules?

| `status` | Meaning | What the content script does |
| --- | --- | --- |
| `ready` | Comes with `rulesVersion` and `rules` | Scans with these rules |
| `off` | The user turned the extension off | Does not scan, and removes its icons from the page |
| `unavailable` | There are no saved rules and the server did not answer | Shows a notice with a retry button |

**`ExtensionStatus`**: what the popup shows.

| Field | Meaning |
| --- | --- |
| `enabled` | Is the extension on? |
| `online` | Did the last request reach the server? `null` means there was no request yet |
| `rulesVersion` | Version of the saved rules, or `null` |
| `rulesCheckedAt` | When the server last confirmed the rules, or `null` |

**`ReportResult`**: `{ ok: true }` only after the server confirmed the report. `{ ok: false }` means the
user may try again.

## Rules to keep

- **Privacy:** `SEND_REPORT` is the only message with text from the page, and only after the user pressed
  Report. `MATCH_EVENT` has no text.
- **Events:** every detection gets a new `eventId`.
- **Reports:** to try again, send the same report with the same `submissionId`, so it is counted once.

## Example

```ts
import { sendToBackground } from "./messages";

const state = await sendToBackground({ type: "GET_RULES" });
if (state.status === "ready") {
  console.log(state.rulesVersion, state.rules.length);
}
```

`sendToBackground` knows which answer belongs to each message, so TypeScript reports a mistake while you write.

## Adding a message

Add one line to `BackgroundMessages` in `src/messages.ts`, handle it in the service worker, and add it to
the table above.
