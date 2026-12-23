# BeSafe · API contract v1

**Review draft · 13 December 2026 · Owner Noa Agassi**  
[Product Spec, 8 Dec](https://app.notion.com/p/42955cde6d128163b708f52d7de39dfb) · [Tech Design, 7 Dec](https://app.notion.com/p/42e55cde6d1280498039cdc70fbf7559) · [T01](https://app.notion.com/p/42755cde6d1281e0ac5dda813902cf96)

The Chrome extension matches text locally. For example, a comment matching two rules produces one flag, two rule links and zero stored characters. If the reader presses Report, the same flag gains a masked excerpt and counts as one user report. An outgoing DM can trigger a warning but can never be reported.

### T20 · AI contract v2 (draft pending Eden's privacy approval)

These routes are proposals for T21–T24. Existing v1 routes remain unchanged. All bodies are strict JSON. See packages/shared/src/moderation.ts and docs/mocks for the schemas and synthetic examples.

**POST /analyze** returns 200. Send one new post, comment or incoming DM on scan, or a nonempty DM draft after a 400 ms pause. Cancel stale drafts and deduplicate unchanged items. All four sources qualify without a local match. Send only source, text (1–5000 Unicode code points, nonblank) and languageHint (he or en). No author metadata, thread history or account identifiers. Mask personal details before transmission and again before provider calls. No content logging or persistent storage of analysis input. Confirm provider retention settings before rollout.

- detection is null for a clean result. Otherwise return the primary category and severity from v1, explanation and unique matchedRuleIds from active rules. Verify rule membership server-side. Use the highest severity, giving self_harm priority whenever present.
- guidance contains whatToDo and unique resourceIds from the closed catalog (eran, sahar, maor, police). Resolve contact details locally. Model prose must omit contact details. Each prose field is limited to 500 characters.
- suggestedResponse is a string or null. For self_harm use supportive wording, include eran or sahar and always return null for suggestedResponse. For clean results both guidance and suggestedResponse are null.
- severeSexualOffense is a boolean, true only for high severity sexual_content or grooming_signals. confidence is a number from 0 to 1. A clean result always has a false flag.
- Invalid input returns 400. On an external provider failure, use the local classifier and keep literal rules as the final fallback. Analysis itself creates no event or report. Keep v1 text-free events separate. Never submit dm_draft to /reports or /watchlist/incidents.

### T21 · POST /analyze backend behavior

The T20 request and response fields are unchanged. Valid requests return 200 with a T20 verdict. The default is the local bilingual classifier. Its confidence is a similarity score, not a calibrated probability. Interpret it as a signal about text only. The server fits two TF-IDF indices from the active rules and curated examples and uses catalog copy for local responses. This route never creates a watchlist entry.

In hybrid mode both engines share a five-second analysis deadline by default. The local classifier completes its review independently. On an OpenAI timeout, provider error, invalid response or exhausted provider budget, return the validated local verdict. The same applies if optional combined review fails. Cancel outstanding work at the deadline and avoid caching a degraded result.

Use literal rules when the local classifier is disabled or fails to produce a valid verdict within the deadline. This fallback has confidence 0 and severeSexualOffense false. It cannot trigger watchlist submission. The extension should retain its own local result when analysis fails or returns zero confidence.

- Invalid inputs, including text empty after cleaning, return 400. Per-client throttling returns 429 with Retry-After in seconds and an empty body. On a database failure, use the existing 500 error response.
- With external analysis enabled, the server runs the local classifier alongside one OpenAI omni-moderation-latest request on masked text. A flagged category and its score can support a borderline local match. A clean external result preserves local detections. Only active rules supply matchedRuleIds and severity. Guidance and replies use local templates. External scores alone cannot set severeSexualOffense or establish authorship. Provider scores and local review decisions stay on the server.
- Requests contain one message only. No names or account fields are accepted separately. Analysis never submits an event, report or watchlist incident. Successful responses use Cache-Control no-store. Identical masked requests may share a short-lived in-memory result within a rules version, source and language.

### T20 · Automatic dashboard-only Watchlist (draft pending Eden's privacy approval)

This revision supersedes all previous Watchlist proposals for T20–T25. The backend automatically adds or updates internal AI flags without administrator approval. Only authorized dashboard staff see them. The extension submits incidents only. No list download, membership lookup, synchronization, account warning or account enforcement. Ordinary content warnings and v1 routes remain unchanged.

**POST /watchlist/incidents** accepts the analysis request fields plus eventId and username (1–30 ASCII letters, digits, periods or underscores). Submit only after a severe sexual offense signal on incoming DMs, posts or comments. Never submit drafts. Require TLS, a revocable short-lived credential scoped to watchlist:incident, enrollment and network rate limits, and replay protection. Reject malformed input, client verdicts and extra fields. Check event and source and independently reanalyze masked text without the username. Return 204 for processed submissions regardless of inclusion, without membership information.

**Automatic intake** requires severeSexualOffense true and final server confidence of at least 0.75. Escalate uncertain classifications for deeper analysis before intake. Failed or ineligible analyses create no entry. The following provisional bands use unrounded scores and require calibration.

- From 0.75 to below 0.90, suspected.
- From 0.90 to below 0.95, high_risk.
- From 0.95 through 1, critical.

Group observations by lowercase reported username. Deduplicate event IDs and repeated submissions of the same message. Count independent retained incidents once each. Use their maximum confidence for riskLevel and recompute on expiry or correction. Repetition can raise review priority only. Names can be reassigned and client DOM can be forged. Every row must show AI suspicion and unverified authorship. Confidence describes content only. Never infer identity or move history to another handle.

**GET /admin/watchlist** returns 200 with up to 20 active entries and nextCursor (opaque Id or null). Optional cursor is reviewer-bound. Each entry includes id, username, classificationSource fixed to ai, attributionStatus fixed to unverified, riskLevel, confidence, incidentCount, firstSeen and lastSeen (UTC), and latest maskedExcerpt. No approval status or bulk export.

**PATCH /admin/watchlist** accepts id and action (dismiss or remove), returning 204. Optional dismissal hides a false positive and prevents replay of dismissed evidence. Only new qualifying evidence may create a fresh flag. Remove deletes the entry and its evidence. No confirm action. Require a dashboard session and case authorization on both admin routes. Return 401 for missing authentication, 403 for denied access and 404 for unknown IDs.

**Privacy** excludes raw text and usernames from logs and telemetry. Store only the reported handle, masked evidence, event reference, source, verdict, timestamps and minimal deduplication and correction data. Expire each incident and related data within 30 days and delete empty entries. Approval of unverified handle retention and credential provisioning are rollout prerequisites. Use synthetic data until then.

## 1. Route map

Paths are relative to the configured backend origin. v1 is the document version. No path prefix is required. The previous scan prototype is outside v1.

| Caller | Method and path | Success | Purpose |
|---|---|---|---|
| Extension | GET /rules | 200 or 304 | Refresh active rules |
| Extension | POST /events | 204 | Count one local match |
| Extension | POST /reports | 200 | Report incoming content to BeSafe |
| Dashboard | POST /admin/session | 204 | Sign in |
| Dashboard | DELETE /admin/session | 204 | Sign out |
| Dashboard | GET /admin/session | 204 | Check that the session is still valid |
| Dashboard | GET /admin/reports | 200 | Browse reports or all flags |
| Dashboard | GET /admin/rules | 200 | Read all seeded rules |
| Dashboard | PATCH /admin/rules/{ruleId} | 200 | Edit a seeded rule |
| Dashboard | GET /admin/stats | 200 | Summarize flags and reports |

Use UTF-8 `application/json` for bodies. GET and DELETE have no request body. 204 and 304 have no response body. All fields are required unless marked optional. Reject unexpected request keys, wrong types and invalid values with 400. Never log content, credentials or cookies. Retain events and linked excerpts for at most 30 days.

## 2. Shared values and validation

**Review convention.** The product fixes the 200-character storage limit, Hebrew and English support, severity levels and supported surfaces. Wire names, input limits, pagination defaults and the stats tie-break remain proposals pending review. Count Unicode code points before normalization.

| Field | Contract |
|---|---|
| source | `post`, `comment`, `dm_incoming`, `dm_draft`. Reports exclude `dm_draft`. |
| language | Use `detectLanguage(normalize(text))` on the full message for event metadata, explanations and alternatives. Count Hebrew (א–ת) and English (a–z) letters. Choose `he` when Hebrew leads or the counts tie above zero. Otherwise choose `en`, including when neither alphabet occurs. |
| severity | `high` > `medium` > `low`. The server derives the maximum at creation and preserves it after edits. |
| category | `harassment`, `hate_speech`, `threats`, `personal_info`, `grooming_signals`, `sexual_content`, `self_harm`, `scam` |
| eventId, submissionId, ruleId | Opaque case-sensitive strings matching `^[A-Za-z0-9_-]{1,64}$`. Generate fresh globally unique event and submission IDs. |
| matchedRuleIds | 1–50 distinct known IDs, highest severity first. For equal severity preserve the order in the client's cached GET /rules items. Accept previously cached rules since disabled. Reject unknown IDs with 400. Keep the active set within 50 rules so a match never needs truncation. |
| text | Nonblank incoming text, 1–5,000 characters. For longer content send a window around the first highest-ranked match, preserving complete contact details for masking. |
| localized fields | Both `he` and `en` required. Per language supply 1–50 literal patterns of 1–100 characters each, one explanation of 1–500 characters and 0–5 alternatives of 1–300 characters each. No blank strings. |
| timestamps | Server-generated UTC ISO 8601 strings. A missing report has `reportedAt: null`. |

### Separate writer and reader explanations (22 December 2026)

`GET /admin/rules`, `PATCH /admin/rules/:ruleId` and `GET /rules` use `explanationsByLanguage` for outgoing DM drafts and `readerExplanationsByLanguage` for posts, comments and incoming DMs. Each supplied map must include both `he` and `en`, each with 1–500 nonblank characters. A PATCH replaces only the supplied maps. A changed rule increments `rulesVersion` once.

The browser accepts older rules without the reader map and uses the existing explanation or the bundled reader wording for five harassment rules. Saved reader text takes precedence. Rewrites remain draft-only. Dedicated self-harm support cards retain their existing behavior.

## 3. Extension

### GET /rules · BE-1, EXT-13

Return active items by ascending database `sortOrder`, then ascending ASCII `ruleId` for equal positions. Change rulesVersion whenever the order changes. Preserve this order when caching and compiling. The array carries the ordering without an extra JSON field. The source names for messages are `dm_incoming` and `dm_draft`. Only incoming messages can be reported.

Persist each event's original `matchedRuleIds` array positions as zero-based `matchOrder` on the rule links, including report-first creation. Return historical IDs in this order after rule edits. This is internal storage metadata. No HTTP fields change. Keep at most 50 active rules, including during seed transitions.

On startup, every five minutes and on “Refresh rules now”, the service worker requests the active set. First request has no validator. A 200 response includes `ETag: "17"` for this example.

```json
{
  "rulesVersion": 17,
  "items": [{
    "ruleId": "rule_12",
    "category": "harassment",
    "severity": "medium",
    "patternsByLanguage": {"he": ["מטומטם"], "en": ["idiot"]},
    "explanationsByLanguage": {"he": "התגובה כוללת עלבון אישי.", "en": "This contains a personal insult."},
    "alternativesByLanguage": {"he": ["אני לא מסכימה עם מה שכתבת."], "en": ["I disagree with what you wrote."]}
  }]
}
```

Cache the validated set and version together. Send `If-None-Match: "17"` on refresh. If current, return 304 with the same ETag and reuse the cache. Otherwise return 200 with the complete new set and its ETag. An empty items array is valid. Keep the last valid cache on failure. Without one, show a retry notice and keep the composer usable.

### POST /events · BE-6

Generate one eventId per newly detected flag. Display the result without waiting for HTTP. Send metadata only, including for drafts. No text, username, URL, client identity or client-supplied severity.

```json
{"eventId":"evt_123","source":"comment","language":"he","matchedRuleIds":["rule_12"]}
```

Return 204 after recording the event and all rule links atomically. An identical replay returns 204 without changing counts or time. A late event must preserve an existing report. A failed metadata request must not disable reporting.

### POST /reports · BE-5, BE-7

Only an explicit Report action sends incoming content to this endpoint. Disable the button while pending. Create one submissionId per action. Include the original eventId when available, even if the event request is still pending.

```json
{"submissionId":"rep_456","eventId":"evt_123","source":"comment","username":"demo.author_1","text":"את מטומטמת @demo","matchedRuleIds":["rule_12"]}
```

**200 response**

```json
{"reported":true,"eventId":"evt_123"}
```

1. Resolve the event key as `eventId ?? submissionId`. Omit an unavailable eventId entirely. Reject null.
2. Before any write, replace Israeli and international phone numbers, emails and @handles with `[REDACTED]`. Keep at most 200 characters around the match after masking. Never persist the original. Names, addresses and links may remain. The example saves `את מטומטמת [REDACTED]`.
3. In one transaction, find or create the flag, link its rules and save the first report with reportedAt. If the report arrives first, infer language in memory from the full message before masking using section 2. A later event can supply the authoritative language. Preserve createdAt, reportedAt and excerpt.
4. Confirm only after commit. On failure retain the request in page memory and allow manual retry with the **same submissionId and identical payload**. Return the original confirmation on replay. Never queue raw text to disk.
5. Optional `username` (T22, Eden 23 Dec 2026): sent only when the user reports an item that the AI marked as a severe sexual offense, so the team can review the sender (see `docs/mocks/report.with-username.request.json`). Same format as in /watchlist/incidents. Every other report stays without usernames. The backend accepts the field; storing it is part of the watchlist work.

**Proposed conflict handling.** Enforce uniqueness for eventId and submissionId. Compare retries using a server-keyed digest of canonical request fields, without storing raw text. Reject changed payloads under the same submissionId or conflicting event sources or rule sets with 400. A second submission for an already reported event keeps the first excerpt and counts once.

### Author username on POST /reports

On explicit Report only, include the reported author's bare Instagram handle in the optional username field when available. Use 1–30 ASCII letters, digits and underscores with optional single interior dots. Omit the field when the author is unknown or ambiguous. Reject null, empty, prefixed or malformed values with 400. Never substitute the reporting user, a display name, profile URL or an @mention. Retries reuse the original payload.

The handle is an unverified client observation. Validate it in memory only. Keep it out of SQL, logs, analysis, analytics and the confirmation. No watchlist entry is created by a report. Older clients can omit username. The existing draft exclusion and masking of handles inside text remain unchanged.

## 4. Dashboard · BE-10

Serve the dashboard and admin API on the same HTTPS origin. Every admin route except sign-in requires a valid signed session cookie. Invalid or expired sessions return 401. Never expose the shared password to the extension.

### POST /admin/session and DELETE /admin/session

Sign in with the following body using a nonblank password. The example is a placeholder.

```json
{"password":"<team-password>"}
```

Rate-limit attempts and slow repeated failures. Compare fixed-length digests in constant time. On success return 204 and set a signed, expiring cookie with HttpOnly, Secure, SameSite=Lax and Path=/admin. On DELETE verify the session, expire that cookie with the same path and return 204. Wrong credentials return 401.

### GET /admin/session

Lets the dashboard learn, for example after a page reload, whether the browser still holds a valid session cookie. It needs no body or query. Return 204 with no body for a valid session and 401 with the standard error for a missing, altered or expired one. It is never cached, never sets or renews a cookie and is not a sign-in attempt.

### GET /admin/reports · ADM-3

Example request — `GET /admin/reports?reportedOnly=false&source=comment&limit=20&offset=0`

| Optional query | Meaning |
|---|---|
| reportedOnly | Boolean text true (default) or false (all flags) |
| ruleId, severity, source | Exact values from section 2. Match ruleId against any linked rule. |
| from, to | UTC timestamps on createdAt, inclusive start and exclusive end. Omitted bounds are open. Reject from ≥ to. |
| limit, offset | Integer page size 1–100 (default 20) and nonnegative integer offset (default 0) |

Combine filters with AND. Sort by createdAt descending, then eventId ascending. Count distinct events before pagination. Return an empty items array for an empty page. Only reported rows include excerpt.

```json
{
  "total": 2,
  "items": [
    {"eventId":"evt_123","createdAt":"2026-12-13T09:00:00Z","source":"comment","language":"he","severity":"medium","matchedRuleIds":["rule_12"],"reportedAt":"2026-12-13T09:01:00Z","excerpt":"את מטומטמת [REDACTED]"},
    {"eventId":"evt_122","createdAt":"2026-12-13T08:00:00Z","source":"comment","language":"en","severity":"medium","matchedRuleIds":["rule_12"],"reportedAt":null}
  ]
}
```

### GET /admin/rules and PATCH /admin/rules/{ruleId} · BE-8

GET returns 200 with `{"items":[...]}` containing all seeded rules, including disabled ones. Each item has the public rule fields plus boolean active. No create or delete operation. Test drafts locally without sending an event.

**Example PATCH /admin/rules/rule_12**

```json
{"active":false}
```

Accept a nonempty subset of active, category, severity and the three localized fields. Replace each supplied map in full. Reject ruleId changes. Treat patterns as literal words or phrases and escape regex syntax when compiling. Validate the merged rule before saving. For self_harm require empty alternatives and supportive explanations.

**200 response** — the complete updated rule, also an example of one GET item.

```json
{
  "ruleId":"rule_12","active":false,"category":"harassment","severity":"medium",
  "patternsByLanguage":{"he":["מטומטם"],"en":["idiot"]},
  "explanationsByLanguage":{"he":"התגובה כוללת עלבון אישי.","en":"This contains a personal insult."},
  "alternativesByLanguage":{"he":["אני לא מסכימה עם מה שכתבת."],"en":["I disagree with what you wrote."]}
}
```

Commit the change and increment the integer rulesVersion together. In the example, version 18 excludes rule_12 from GET /rules. Refresh the dashboard list after success. On failure preserve the editor draft and leave the version unchanged.

### GET /admin/stats · BE-9

Accept only the optional from and to filters defined for reports. Count distinct event IDs, including unreported flags. reportCount counts reported events in the same creation window. Each linked rule earns one hit per event. Break ties by ascending ruleId. For the two rows above the response is

```json
{"flagCount":2,"reportCount":1,"bySeverity":{"low":0,"medium":2,"high":0},"topRule":{"ruleId":"rule_12","count":2}}
```

An empty range returns 200 with all counts zero and topRule null.

## 5. Errors

All endpoints return the same error envelope. Branch on code. Never echo input or internal exceptions.

| HTTP | JSON response | Trigger |
|---|---|---|
| 400 | `{"error":{"code":"INVALID_INPUT","message":"Invalid request."}}` | Malformed JSON, invalid fields, filters, limits or conflicting IDs |
| 401 | `{"error":{"code":"UNAUTHENTICATED","message":"Authentication required."}}` | Wrong password or missing, expired or invalid session |
| 404 | `{"error":{"code":"NOT_FOUND","message":"Rule not found."}}` | PATCH targets a missing seeded rule |
| 500 | `{"error":{"code":"INTERNAL_ERROR","message":"Internal server error."}}` | Unexpected backend or storage failure |

## 6. Shared browser interfaces · T06 and UI kit

### Admin extension connection check

undefined

Proposed TypeScript definitions for packages/shared. These calls run locally. DOM references and handlers never enter JSON.

```ts
type Source = "post" | "comment" | "dm_incoming" | "dm_draft"
type Severity = "low" | "medium" | "high"
type Category = "harassment" | "hate_speech" | "threats" | "personal_info"
  | "grooming_signals" | "sexual_content" | "self_harm" | "scam"
type MatchResult = {
  matched: boolean
  language: "he" | "en"
  hasSelfHarm: boolean
  displayCategories: { category: Category; severity: Severity; explanations: string[] }[]
  severity: Severity | null
  category: Category | null
  matchedRuleIds: string[]
  explanations: string[]
  alternatives: string[]
}
declare function matchText(text: string, compiledRules: readonly CompiledRule[],
  source: Source): MatchResult
declare function renderBadge(el: HTMLElement, result: MatchResult,
  handlers: { onReport: () => Promise<void> }): void
declare function renderComposerWarning(anchor: HTMLElement, result: MatchResult,
  handlers: { onCopy: (value: string) => void }): void
```

CompiledRule is internal to the shared matcher. Both clients use the same compiler. Normalize case, repeated letters, common substitutions, Hebrew niqqud and final letters per BE-2. Handle Hebrew prefixes within keyword boundaries. Never strip prefixes globally.

- Always return the detected text language in `language`, including when no rule matches. Use it for localized UI.
- Set `hasSelfHarm` to true if any matching rule has category `self_harm`. Show the support card even when another category wins. Keep `alternatives` empty in this case.
- No match returns `matched: false`, `hasSelfHarm: false`, null severity and category, and empty arrays. Remove stale UI.
- For reporting, order IDs as in section 2. Return one localized explanation per ID in the same order. The first rule determines the top-level severity and category.
- Render `displayCategories[0]` first. For `self_harm`, render the support card once. Each category groups its localized explanations and uses its highest matching severity. Self-harm always comes first regardless of severity. Remaining categories follow their first appearance in ranked matches.
- For incoming items, offer “Show all (N)” when there are at least two explanations. Count every nonblank explanation across groups, including the first. A regular popover shows the first explanation and expands the rest. A support popover shows the support card and expands all explanations, including those for self-harm.
- Incoming items get an accessible icon and Report action. Keep original styling. Return no alternatives.
- Check outgoing DMs after about one second of inactivity. For `dm_draft`, the matcher returns localized alternatives from all matched rules in match order. Preserve each rule's list order and keep only the first occurrence of each distinct string.
- The UI displays at most the first three alternatives via Copy only. Never write to the composer.
- If any matched rule has category `self_harm`, the matcher returns no alternatives. Use hasSelfHarm directly. For drafts show only the support card, without Copy or an expansion toggle.

## 7. Review and verification

**Open questions for Devory and Eden**

1. Confirm the source strings, limits, pagination defaults, full-map PATCH semantics and conflict behavior proposed above against the seeded dataset.
2. Confirm integer rulesVersion with ETag, the stats shape and the topRule tie-break. T01 specifies the version field and BE-1 requires 304.
3. POST /reports carries no match offsets. Confirm how to locate the excerpt if cached patterns have changed. Proposed fallback when the match cannot be located is the first 200 masked characters.

**Implementation checklist for T01**

- [ ] Define strict Zod request, query and response schemas in packages/shared and infer TypeScript types. Export matcher and UI signatures.
- [ ] Under docs/mocks add rules.response.json, event.request.json, report.request.json, report.confirmation.json and error-400/401/404/500 files, one per status. Include dashboard examples and a report without eventId.
- [ ] In CI validate every mock against its mapped schema. Fail on unmapped files. Test bodyless 204 and 304 separately.
- [ ] Verify duplicate events, report-first delivery, retry after lost confirmation, draft rejection, redaction before persistence, unauthorized admin access and version refresh.
- [ ] Verify that a two-rule event contributes one flag, one severity bucket and two rule hits. Confirm that unreported rows omit excerpt.
- [ ] Obtain Devory and Maayan’s PR approval for v1 and every later contract change.

