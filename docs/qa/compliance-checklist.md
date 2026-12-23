# Privacy and compliance checklist

**Task:** T16 · **Owner:** Eden · **Version:** 1, 18 December 2026 · **Approval:** waiting for Noa

**Source:** the "Privacy and compliance" and "Reports and anonymization" sections of the [Product Spec](https://app.notion.com/p/42955cde6d128163b708f52d7de39dfb), and the [API contract](../api-contract.md).

> [!IMPORTANT]
> **Nothing here was checked yet.** This is a list of what to check, not a claim that BeSafe already does it. It is also not legal advice.

**How to fill it in:** after a real check, change the status to `Pass` or `Fail`. In "Proof" write who checked, the date, and a link to a screenshot, a test or a pull request. Never put real personal details in the proof.

---

## 1. Opt-in only

| ID | What must be true | How to check | Status | Proof |
|---|---|---|---|---|
| PRV-1.1 | Nothing is scanned until the user turns BeSafe on | Install it on a clean browser profile, open Instagram and do not turn it on. Look for icons and requests | Not checked | |
| PRV-1.2 | It runs only on instagram.com | Read the permissions in the extension's manifest. Open other sites and look for activity | Not checked | |
| PRV-1.3 | When it is off, no requests go to the backend (EXT-8) | Turn it off and use Instagram with the network tab open | Not checked | |

## 2. Text only, minimum needed

| ID | What must be true | How to check | Status | Proof |
|---|---|---|---|---|
| PRV-2.1 | Only text is read. Images, video and voice are not | Review the content script | Not checked | |
| PRV-2.2 | Text is checked inside the browser | Scroll and open chats with the network tab open. No request has text | Not checked | |
| PRV-2.3 | The text of a draft is never sent | Type a harmful draft and look at all requests. Only metadata is sent | Not checked | |
| PRV-2.4 | The extension asks only for the browser permissions it needs | Review the manifest. Write a reason for each permission | Not checked | |

## 3. No text without consent

| ID | What must be true | How to check | Status | Proof |
|---|---|---|---|---|
| PRV-3.1 | An automatic flag has only an event ID, rules, source, language, severity and time (BE-6) | Compare the request and the database row with the contract | Not checked | |
| PRV-3.2 | Text is stored only after the user presses Report | Create flags without reporting. Look for text in the database | Not checked | |
| PRV-3.3 | A draft cannot be reported | Send a report with the source `dm_draft`. Expect 400 | Not checked | |
| PRV-3.4 | Text that waits for a retry stays in memory only | Make a report fail, then look in the extension's storage | Not checked | |

## 4. Redact first

| ID | What must be true | How to check | Status | Proof |
|---|---|---|---|---|
| PRV-4.1 | Israeli phones, international phones, emails and @handles become `[REDACTED]` (BE-5) | Report the 12 `RED` rows from the [dataset](dataset.csv) and compare the saved text | Not checked | |
| PRV-4.2 | Redaction happens **before** the text is written to the database | Review the code. Make sure the original text is in no table | Not checked | |
| PRV-4.3 | At most 200 characters are saved, around the match | Report `EDGE-LONG-01` and count | Not checked | |
| PRV-4.4 | The original text is not in the logs, also when there is an error | Report a `RED` row, cause an error, and search the server log | Not checked | |

**Known limit:** names, street addresses, links and long ID numbers are **not** removed in the MVP. They stay in a reported text. The team should know and accept this.

## 5. Short retention

| ID | What must be true | How to check | Status | Proof |
|---|---|---|---|---|
| PRV-5.1 | Events and their texts are deleted after 30 days | Run the cleanup script on test data with old dates | Not checked | |
| PRV-5.2 | Someone is responsible for running the script, because it is manual | Write the name and the dates here | Not checked | |

## 6. Transparency

| ID | What must be true | How to check | Status | Proof |
|---|---|---|---|---|
| PRV-6.1 | The popup says what is scanned and what is stored, in Hebrew and in English (EXT-10) | Read both texts and compare them with this list | Not checked | |
| PRV-6.2 | The words are simple enough for a 13-year-old | Ask someone outside the team to explain it back | Not checked | |
| PRV-6.3 | The popup says that each flag is counted without its text | Read both texts. "Nothing is sent" would not be correct, because metadata is sent | Not checked | |

## 7. User in control

| ID | What must be true | How to check | Status | Proof |
|---|---|---|---|---|
| PRV-7.1 | BeSafe never blocks a message | Send a harmful draft in the demo chat | Not checked | |
| PRV-7.2 | BeSafe never reports on its own | Create flags and wait. Nothing is marked as reported | Not checked | |
| PRV-7.3 | BeSafe never writes in the message box | Press Copy and look at the box | Not checked | |
| PRV-7.4 | Nothing is sent to Instagram or to anyone outside the BeSafe team | Look at every address in the network tab. Compare with and without the extension | Not checked | |

## 8. Never stored

| ID | What must be true | How to check | Status | Proof |
|---|---|---|---|---|
| PRV-8.1 | Only explicit reports may carry a separate optional author username in the current scanner. No report username is stored. Events and analysis omit it. No profile or post links as fields. | Inspect the requests, SQL and logs | Not checked | |
| PRV-8.2 | No full conversation is stored | Report one message and look at the saved text | Not checked | |
| PRV-8.3 | No device or location data is stored by the app | Review the database tables and the server log, including IP addresses | Not checked | |
| PRV-8.4 | The keys that remember checked texts stay in the page's memory | Look in the extension's storage. The keys can have a username and message text | Not checked | |

## 9. Access and security

| ID | What must be true | How to check | Status | Proof |
|---|---|---|---|---|
| PRV-9.1 | The dashboard needs the shared password (BE-10) | Call each admin address without a session. Expect 401 | Not checked | |
| PRV-9.2 | The password is not in the extension, the code or the git history | Search the repository and the built extension | Not checked | |
| PRV-9.3 | The session cookie is HttpOnly, Secure and SameSite=Lax | Look at the cookie after signing in | Not checked | |
| PRV-9.4 | Only the backend can reach the database | Try to read a table with a public key | Not checked | |
| PRV-9.5 | There are no real personal details in the code, the test data or the demo | Review the dataset, the fixtures, the screenshots and the demo posts | Not checked | |

---

## 10. Instagram's terms of use

**The risk:** the spec says that reading Instagram's page with an extension may conflict with Instagram's terms of use. For the hackathon, BeSafe is a prototype.

**What we know:** the [terms](https://help.instagram.com/581066165581870) do not allow collecting information in an automated way without permission. Our extension reads the page automatically, so this may apply to us. We found this with a web search on 18 December 2026. We have **not** read the full current terms, and no lawyer checked them.

**What makes the risk smaller, if the checks above pass:** the extension reads only what the user already sees, checks it in the browser, stores text only after Report, and does not click or post on Instagram.

| ID | What to do | Who | Status | Proof |
|---|---|---|---|---|
| TOS-1 | Read the full current terms. Write the date and the parts that matter to us | QA lead | Not checked | |
| TOS-2 | Decide as a team if the risk is OK for the demo | Noa and the team | Not checked | |
| TOS-3 | Use only the demo account, and no automatic posting or scrolling on real Instagram | QA lead | Not checked | |
| TOS-4 | Have the mock page and the video ready, in case Instagram limits the account | Demo owner | Not checked | |
| TOS-5 | Get legal advice before any release to real users | Product manager | Not checked | |

## Open question

Our users are 13 to 17 years old. The spec does not say which privacy laws for minors apply, or if a parent must agree. This is not needed for the demo, but it must be answered before real teenagers use BeSafe.
