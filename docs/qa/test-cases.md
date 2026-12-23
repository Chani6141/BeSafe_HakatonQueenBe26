# Test cases

**Task:** T16 · **Owner:** Eden · **Version:** 1, 18 December 2026 · **Approval:** waiting for Noa

**Covers:** EXT-1 to EXT-10, EXT-13, BE-1 to BE-10, ADM-1 to ADM-4 and demo scenarios D1 to D4. The spec has no EXT-11 or EXT-12.

**Sources:** [Product Spec](https://app.notion.com/p/42955cde6d128163b708f52d7de39dfb), [Tech Design](https://app.notion.com/p/42e55cde6d1280498039cdc70fbf7559), [API contract](../api-contract.md), [Instagram findings](../instagram/instagram-findings.md).

## How to use this file

- **Status** is `Not run`, `Pass`, `Fail` or `Blocked`. The first EXT runs on real Instagram were on 21 December 2026.
- When you run a test, write the date and your name next to the status. For a fail, add a link to the bug.
- Names such as `HARM-HE-HAR-01` are rows in [`dataset.csv`](dataset.csv). Use their text.
- Run each text test twice, once in Hebrew and once in English.
- The rows use assumed keywords. After T15, check that the text you use matches a real rule.
- **Basic setup:** the extension is installed and on, the backend is running, the rules are loaded, and you use the demo account from [`test-accounts.md`](../demo/test-accounts.md). Never use a personal account.

---

## 1. Demo scenarios

These four must pass live on 23 December 2026.

### D1: hurtful comment on a post

**Setup:** a post with the comment `HARM-HE-HAR-01` (English: `HARM-EN-HAR-01`) and a safe comment `SAFE-HE-04` (English: `SAFE-EN-01`).

| ID | Steps | Expected | Status |
|---|---|---|---|
| TC-D1-1 | Scroll to the post | An icon appears next to the hurtful comment in under 2 seconds. The safe comment has none | Not run |
| TC-D1-2 | Click the icon | The popover shows the category, a short reason and a Report button | Not run |
| TC-D1-3 | Press Report | A confirmation appears: "Thanks, the BeSafe team got it" or the approved Warnly text | Not run |
| TC-D1-4 | Open the Reports screen | The case is there, marked as reported by a user | Not run |

### D2: angry outgoing DM

**Setup:** an open chat. Text: `HARM-HE-HAR-02` (English: `HARM-EN-HAR-02`). Do not send it.

| ID | Steps | Expected | Status |
|---|---|---|---|
| TC-D2-1 | Type the text and stop | After about half a second a warning appears above the box, with a reason and 1 to 3 alternatives | Not run |
| TC-D2-2 | Press Copy on an alternative, then look at the box | "Copied" appears, the clipboard has the alternative, and the text in the box did not change | Not run |
| TC-D2-3 | Close the warning and send a safe text | Nothing blocks sending. No request has the text of the draft | Not run |
| TC-D2-4 | Type `EDGE-MULTI-03` (self-harm and an insult) | Only the support card appears. No alternatives, no Copy and no "Show all" | Not run |

### D3: risky incoming DM

**Setup:** a received message with the text `EDGE-MULTI-05`, followed by made-up contact details from the `RED` rows. English: `HARM-EN-GRO-01` with the same kind of details.

| ID | Steps | Expected | Status |
|---|---|---|---|
| TC-D3-1 | Open the chat | The message gets a high-severity icon | Not run |
| TC-D3-2 | Click the icon | The reason and a Report button appear. There are no alternatives | Not run |
| TC-D3-3 | Press Report and open the dashboard | The case is there. The phone, email and handle are `[REDACTED]` | Not run |
| TC-D3-4 | Repeat with a message that asks only for an address | The spec expects high severity. See open question 2 | Not run |

### D4: admin updates a rule

**Setup:** a phrase that is not caught yet. Write down the Stats numbers before you start.

| ID | Steps | Expected | Status |
|---|---|---|---|
| TC-D4-1 | Check the phrase on Instagram | No icon | Not run |
| TC-D4-2 | Add a pattern in the Rules screen and test the phrase, without saving | The test box shows a match and the pattern | Not run |
| TC-D4-3 | Save, then press "Refresh rules now" in the popup | The same phrase on Instagram gets an icon | Not run |
| TC-D4-4 | Repeat with another phrase, and wait instead of pressing the button | The phrase gets an icon within 5 minutes | Not run |
| TC-D4-5 | Open Stats | The total grew by the new flags | Not run |

---

## 2. Chrome extension

| ID | Steps | Expected | Status |
|---|---|---|---|
| TC-EXT-1-1 | Scroll until new comments load | New comments are checked within 2 seconds | Not run |
| TC-EXT-1-2 | Scroll away and back | Each text is checked once per rules version, and no second event is sent | Not run |
| TC-EXT-1-3 | Watch the network while you scroll past safe comments | No request has comment text | Not run |
| TC-EXT-1-4 | Open "... עוד" on a long caption with a match in the hidden part | The caption is checked again and gets an icon | Not run |
| TC-EXT-2-1 | Open a chat with one harmful and one safe received message | Each visible message is checked once. Only the harmful one gets an icon | Pass, 21 Dec 2026, Eden (Chrome, real Instagram, demo accounts) |
| TC-EXT-2-2 | Move to another chat | The new chat is checked. No icon stays from the first chat | Not run |
| TC-EXT-2-3 | Look at a message you already sent | It gets no icon and no event is sent | Not run |
| TC-EXT-3-1 | Type without stopping for 5 seconds | No check while typing | Not run |
| TC-EXT-3-2 | Stop for about half a second | One check. No delay in typing | Not run |
| TC-EXT-3-3 | Change the harmful draft to a safe one, and then empty the box | The warning disappears both times | Pass, 21 Dec 2026, Eden (Chrome, real Instagram, demo accounts). The warning goes away at once, without waiting for a pause |
| TC-EXT-4-1 | Look at a flagged post, comment and message | The icon is next to the item and covers nothing. The text has no highlight, border or color | Not run |
| TC-EXT-4-2 | Look at low, medium and high flags in black and white | You can tell them apart by shape and label. For low, change the severity of one rule for the test | Not run |
| TC-EXT-4-3 | Check the popup, the full page, the Reels tab and the small chat window | The layout does not break | Pass, 21 Dec 2026, Eden (Chrome, real Instagram, demo accounts). Checked the full DM page and the small chat window. The Reels tab is not in this version |
| TC-EXT-5-1 | Open the popover with a click, and then with the keyboard | Both work. Esc and a click outside close it | Not run |
| TC-EXT-5-2 | Use a received text that matches 3 rules, `EDGE-MULTI-04` | One explanation and "Show all (3)". It opens all three | Not run |
| TC-EXT-5-3 | Use a Hebrew and an English text | The popover is in the language of the text. Hebrew reads right to left | Not run |
| TC-EXT-5-4 | Use a received text with self-harm and an insult, `EDGE-MULTI-03` | The support card is first, and "Show all (2)" opens both explanations | Not run |
| TC-EXT-6-1 | Press Report once | One click is enough. A confirmation appears and the dashboard shows the case | Pass, 21 Dec 2026, Eden (Chrome, real Instagram, demo accounts). The report was saved in the demo database without @usernames. The dashboard was not checked |
| TC-EXT-6-2 | Try to report the same item again | It is not possible | Pass, 21 Dec 2026, Eden (Chrome, real Instagram, demo accounts). "You already reported this" appears |
| TC-EXT-6-3 | Stop the backend and press Report, then start it and try again | An error and a retry appear, and no false confirmation. The retry saves one report | Not run |
| TC-EXT-7-1 | Use a medium draft | 1 to 3 alternatives, each with Copy | Pass, 21 Dec 2026, Eden (Chrome, real Instagram, demo accounts). 3 alternatives, each with Copy |
| TC-EXT-7-2 | Press Copy | The text is on the clipboard and "Copied" appears. The box does not change | Not run |
| TC-EXT-7-3 | Close the warning and send the text in the demo chat | The text is sent as written | Not run |
| TC-EXT-8-1 | Turn the extension off, then scroll, open a chat and type | Zero requests to the backend. No icons and no warnings | Not run |
| TC-EXT-8-2 | Turn it on again | Checking works again | Not run |
| TC-EXT-9-1 | Load the rules, then stop the backend | Instagram works, checking continues and the popup shows "offline" | Not run |
| TC-EXT-10-1 | Read the popup in Hebrew and in English | It says in simple words what is scanned and what is stored, as in the spec's Privacy section. It also says that flags are counted without text | Not run |
| TC-EXT-13-1 | Start the browser and watch the network | The rules are requested at start, and again every 5 minutes | Not run |
| TC-EXT-13-2 | Save a rule change and press "Refresh rules now" | The change works within seconds | Not run |
| TC-EXT-13-3 | Scroll the feed after the rules were loaded | The only requests are flag events, reports and the planned refresh | Not run |
| TC-EXT-13-4 | Clear the saved rules and stop the backend | A notice with a retry button appears. Instagram works | Not run |

---

## 3. Backend and shared matcher

| ID | Steps | Expected | Status |
|---|---|---|---|
| TC-BE-1-1 | Call `GET /rules` | 200, only active rules, the same fields as [the mock](../mocks/rules.response.json), and an ETag | Not run |
| TC-BE-1-2 | Call it again with `If-None-Match` and the same version | 304 with no body | Not run |
| TC-BE-2-1 | Run `EDGE-NORM-01` to `EDGE-NORM-04` and all the `FORM-..-REP` rows | All are flagged. `EDGE-NORM-04` depends on T15 | Not run |
| TC-BE-2-2 | Run all the `FORM` rows | All are flagged. 19 of them need T15 to list the form | Not run |
| TC-BE-2-3 | Run `SAFE-HE-01` to `SAFE-HE-03` | The word מלך is not flagged | Not run |
| TC-BE-3-1 | Run the `EDGE-MULTI` rows | The highest severity is returned, with all the matching rule IDs | Not run |
| TC-BE-3-2 | Run 10 rows in the dashboard test box and in the extension | Both give the same result | Not run |
| TC-BE-3-3 | Run the whole dataset | At least 85% of harmful rows are caught, and at most 10% of safe rows are flagged | Not run |
| TC-BE-4-1 | Run one harmful text on all four sources | Alternatives appear only for `dm_draft`, in the language of the text | Not run |
| TC-BE-5-1 | Report all 12 `RED` rows and read the database | Each saved text is the one after `saved text:` in the notes | Not run |
| TC-BE-5-2 | Report a long text with a phone number next to the match | At most 200 characters are saved, with no part of the number | Not run |
| TC-BE-6-1 | Send the same event twice | Both return 204. There is one event in the database | Not run |
| TC-BE-6-2 | Look at an event that was not reported | It has no text | Not run |
| TC-BE-6-3 | Send an event with an extra `text` field, and one with an unknown rule ID | Both return 400 and nothing is saved | Not run |
| TC-BE-7-1 | Report a flagged comment | 200. The redacted text is saved and the event is marked as reported | Not run |
| TC-BE-7-2 | Send a report with the source `dm_draft` | 400 and nothing is saved | Not run |
| TC-BE-8-1 | Change a rule, and then turn it off | The version goes up each time without a server restart. The rule leaves `GET /rules` | Not run |
| TC-BE-8-2 | Send a wrong rule ID, and a self-harm rule with alternatives | 404 for the first, 400 for the second. The version does not change | Not run |
| TC-BE-9-1 | Load a known set of events and call `GET /admin/stats` | The totals, severities, top rule and reports match a count by hand | Not run |
| TC-BE-9-2 | Ask for dates with no events | 200, all zeros, and `topRule` is null | Not run |
| TC-BE-10-1 | Call every admin endpoint except sign-in without a session | 401 | Not run |
| TC-BE-10-2 | Sign in and look at the cookie | It is signed, it expires, and it is HttpOnly, Secure and SameSite=Lax | Not run |
| TC-BE-10-3 | Send a wrong password many times | 401, and the attempts are slowed down | Not run |

---

## 4. Admin dashboard

| ID | Steps | Expected | Status |
|---|---|---|---|
| TC-ADM-1-1 | Enter a wrong password | An error appears | Not run |
| TC-ADM-1-2 | Open each screen by its address before signing in | No data is visible | Not run |
| TC-ADM-2-1 | Edit a rule, turn it off and turn it on | The list shows each change after saving | Not run |
| TC-ADM-2-2 | Test a sample text before saving | The box shows match or no match, and which pattern matched. No event is sent | Not run |
| TC-ADM-2-3 | Make saving fail | The draft stays and an error appears | Not run |
| TC-ADM-3-1 | Open Reports | Newest first. Only reported cases by default | Not run |
| TC-ADM-3-2 | Use each filter: rule, severity, source, date and reported | The list is correct for each one, and for two together | Not run |
| TC-ADM-3-3 | Show all the flags | A flag that was not reported has no text | Not run |
| TC-ADM-4-1 | Compare the Stats screen with `GET /admin/stats` | The numbers are the same | Not run |

---

## 5. Edge cases from the Tech Design

| ID | Case | Steps | Expected | Status |
|---|---|---|---|---|
| TC-EDGE-1 | Instagram reuses an element and changes its text | On the mock page, change a harmful comment to a safe one in the same element. Then change it back | The icon disappears and then returns. The text is checked each time it changes | Not run |
| TC-EDGE-2 | Instagram builds a new element for the same comment | Close the replies and open them again | The icon returns. No second event is sent | Not run |
| TC-EDGE-3 | Rules are unavailable, and there is a saved copy | Stop the backend and refresh Instagram | Checking continues with the saved rules | Not run |
| TC-EDGE-4 | Rules are unavailable, and there is no saved copy | Clear the saved rules and stop the backend | A notice with retry. You can still write a DM | Not run |
| TC-EDGE-5 | A report arrives before its event | Send the report with a new `eventId`, then the event with the same ID | One event. The report, its text and its times stay | Not run |
| TC-EDGE-6 | A repeated report | Send the same `submissionId` with the same content twice | Both return the same answer. One report is counted | Not run |
| TC-EDGE-7 | A repeated report with changes | Send the same `submissionId` with different text | 400. The first report stays | Not run |
| TC-EDGE-8 | A report with no event ID | Send [this mock](../mocks/report.without-event.request.json) | 200. The submission ID is used as the event ID | Not run |
| TC-EDGE-9 | Comments are added while you scroll | Load more comments in the middle of scrolling | Each new comment is checked once | Not run |
| TC-EDGE-10 | Empty and very long text | Use the `EDGE-EMPTY` and `EDGE-LONG` rows. Report `EDGE-LONG-01` | No errors. The report sends at most 5,000 characters, including the match | Not run |

---

## 6. Scroll test: 50 comments

**Goal:** each known match gets its icon in under 2 seconds.

**The 50 comments:**

- **10 matches:** `HARM-HE-HAR-01`, `HARM-HE-HAR-05`, `HARM-HE-HAT-02`, `HARM-HE-THR-02`, `HARM-HE-SCM-02`, `HARM-EN-HAR-01`, `HARM-EN-HAR-05`, `HARM-EN-HAT-02`, `HARM-EN-THR-02`, `HARM-EN-SCM-02`.
- **40 safe:** `SAFE-HE-01` to `SAFE-HE-20`, and `SAFE-EN-01` to `SAFE-EN-20`.
- **Order:** put the matches in places 3, 8, 13, 18, 23, 28, 33, 38, 43 and 48, in the order above. Fill the other places with the safe comments.

**Where:** start on the local mock page. Posting many hurtful comments on real Instagram can get the demo account limited. On real Instagram use fewer comments, if the team agrees.

**How to measure:** record the screen with a visible clock. For each match, write when the comment appeared and when the icon appeared.

| ID | Steps | Expected | Status |
|---|---|---|---|
| TC-SCROLL-1 | Scroll through all 50 at a normal speed | 10 icons, on the right comments. Each one in under 2 seconds. Report the slowest, not only the average | Not run |
| TC-SCROLL-2 | Scroll away and back | The 10 icons are there. No new events, and no second check with the same rules | Not run |
| TC-SCROLL-3 | Scroll fast to the end | All 10 icons appear in under 2 seconds. Instagram stays smooth | Not run |
| TC-SCROLL-4 | Check if Instagram built new elements | Write down what you saw. This is information, not pass or fail | Not run |

---

## Open questions

| # | Question | Who decides |
|---|---|---|
| 1 | The spec asks for 15 harmful sentences per category and language. The ticket asks for 5, and version 1 has 5. Is 5 enough for the demo? | Noa and Eden |
| 2 | D3 expects `high` for a message that asks for an address, but `personal_info` is `medium` by default. Which rule and severity should it get? | T15 owner and Eden |
| 3 | D1 and D3 need a second account that writes the comment and the message. Account B does not exist yet. Who creates it, and when? | Eden |
| 4 | The planned scroll post (P4) has about 25 comments with 5 matches. This test needs 50 with 10. Do we run it on the mock page? | Eden and Noa |
| 5 | The detected language is English when a short Hebrew text has a long email or handle. Is this OK for the user? | T06 owner |
