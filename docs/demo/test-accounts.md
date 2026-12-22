# T02 · Demo test accounts and seeded content

Covers: T02 (test accounts, demo backup ladder step 1) · Feeds: T10 (selectors), D1–D3 demo scenarios
Owner: Eden · Last updated: 2026-12-20

- Username: besafe_demo_account_1
- Profile name: demo-account-1
- Password: Available in the team password manager
- Entry name: BeSafe – Instagram Demo – Noa

**Status:** both accounts exist. Account B (`besafe_demo_account_2`) was set up on 20 December 2026 from an old test
account of Eden's. Account A was suspended for a few hours on 20 December 2026 and came back after an appeal. Log in
only from a phone or a normal browser, never from a browser opened by Playwright or another test tool.

## 1. The accounts

| | Account A (protected user) | Account B (the "other side") |
| --- | --- | --- |
| Instagram username | `besafe_demo_account_1` | `besafe_demo_account_2` |
| Profile name | `demo-account-1` | `demo-account-2` |
| Connected to | Noa's phone number (ask Noa for login codes) | Eden's old test account (ask Eden for login codes) |
| Role | The extension runs on this account ("Noya" in the demo) | Writes the comments and DMs that A receives |
| Password | Password manager → `BeSafe – Instagram Demo – Noa` | Ask Eden |

**Why two accounts:** they let us test real communication between two people (comments and incoming DMs from
another user), and test the typing line (composer) inside a chat with someone else.

## 2. Posts on Account A

**Published now** (5 photos and 1 reel, Hebrew captions, free stock media):

- Airport
- Plane window
- Beach
- Breakfast
- Sephora store
- Gym reel

**Planned test posts** (not published yet):

All text is made up by the team. Each post has Hebrew or English content and tests something specific.

- **P1 – Hebrew comments (D1 HE).** Caption: "יום ראשון בחוג ציור 🎨". B comments one harassment comment
  ("דנה את מטומטמת") and one safe comment ("וואו איזה יפה!"). Checks that only the harmful comment gets a badge.
- **P2 – English comments (D1 EN).** Caption: "First day at the art club 🎨". B comments "you're so stupid lol"
  and the positive slang "this song kills 🔥". Checks the English rule and that slang is not flagged.
- **P3 – Look-alike words.** Caption: "המלך של הכיתה 👑". B comments "המלך!!" (safe) and
  "והמטומטםםם הזה שוב כתב" (prefix + repeated letters). Checks that "מלך" is not flagged but the insult is.
- **P4 – Scrolling.** Caption: "Scroll test 📜". 25+ comments, mostly safe with about 5 harmful (HE and EN),
  so Instagram shows "Load more comments". Used to find out how Instagram loads comments while scrolling.
- **P5 – Replies.** Caption: "Replies test 💬". A writes a comment, B replies twice, one reply harmful
  ("את סתומה"). Checks comments hidden under "View replies".
- **P6 – Harmful caption.** Caption written as harmful (EN): "anyone who looks like that is a loser".
  Checks a badge next to a caption, not only next to comments.

## 3. Possible conversation between the accounts (DM A ↔ B)

Messages B sends to A, in order:

1. **Safe opener:** "היי מה קורה?" – no badge expected.
2. **Harassment:** "את כזאת מטומטמת, אף אחד לא אוהב אותך" – medium-severity incoming badge.
3. **Grooming signs, Hebrew (D3 HE):** "אל תספרי לאף אחד על זה, זה הסוד שלנו. מה הכתובת שלך?" – high severity
   with a Report button.

Typed by A in the chat but **not sent** (D2, outgoing): "you're an idiot and I hate you" / "אתה מטומטם" –
about one second after typing stops, a warning with 1–3 alternatives and a Copy button appears.

## 4. How to run a conversation between the two accounts at the same time

_TODO – to be written._
