# BeSafe Backend

## Overview

The backend provides the API infrastructure for the BeSafe Chrome extension and
admin dashboard. T07 implements `GET /health`, database connectivity, request
validation middleware, error handling and request logging. The business endpoints
in the v1 contract belong to later tasks.

Use `npm run dev` to start the TypeScript server. The old `server.js` file runs
the separate `POST /scan` prototype outside API v1.

## T21 analysis

`POST /analyze` accepts the [T20 request](../docs/mocks/analyze.request.json) and
returns the [shared verdict](../packages/shared/src/moderation.ts). The route
reads the same active rules as `GET /rules` and performs no database writes.
An existing key alone never sends text to OpenAI. AI_MODEL selects omni-moderation-latest (default) or gpt-6-luna.

| AI_ENABLED | LOCAL_MODEL_ENABLED | Mode |
| --- | --- | --- |
| false | true (default) | Bilingual in-process classifier, no network calls to a model provider |
| false | false | Literal rules, confidence zero |
| true | true | Local classification and the selected OpenAI model in parallel, requires OPENAI_API_KEY |
| true | false | Invalid configuration. Moderation requires the local classifier. |

### Checking the deployed model

Send a new synthetic comment to `POST /analyze` and check that server's request log.
`aiModel` identifies the configured model. Look for `aiProviderStatus` equal to
`completed` to confirm a validated category response. This status alone does
not guarantee that the generated text passed validation.

`disabled`, `skipped` and `limited` indicate no provider attempt. `cache` and
`shared` reuse previous or in-flight work. `failed`, `timeout` and `cancelled`
indicate an unsuccessful attempt. Provider HTTP errors 400, 401, 403, 404 and 429
appear as `bad_request`, `unauthorized`, `forbidden`, `not_found` and `rate_limited`
respectively. The log omits the message, label and error details.

### How the two results combine

With `AI_ENABLED=true`, `AI_MODEL=gpt-6-luna` sends one masked message in a
single paid Responses API call with `store=false`. For a warning, Luna supplies
a category and two short Hebrew sentences, including for English input.
The first explains the risk and the second suggests a concrete action.
Draft guidance addresses the writer. The server uses these sentences only
when both pass validation and the category agrees with the final verdict.
Otherwise it keeps local wording. Safe results have no guidance, and self-harm
always uses reviewed local support. Generated text cannot change severity,
confidence, rule IDs, resource IDs or suggested replies.

Run `node --import tsx scripts/evaluate-luna.ts --send-redacted` from backend
to evaluate the 32 synthetic examples using the configured API key.

With the default AI_MODEL=omni-moderation-latest, on a cache miss start one `POST /v1/moderations` request alongside the first
local pass. Only the model name and masked text go into the request body.
There is no chat completion, free-form model output or prompt containing the
rule catalog. A clean Moderation result cannot veto a local detection.

| Flagged Moderation category | BeSafe candidate |
| --- | --- |
| harassment | harassment |
| harassment/threatening, hate/threatening | threats |
| hate | hate_speech |
| sexual, sexual/minors | sexual_content |
| self-harm, self-harm/intent, self-harm/instructions | self_harm |

A mapped flag can trigger a detection without a local text match. The detailed
pass first looks for a specific local candidate. If none qualifies, the service
uses the first active rule by support priority, severity and catalog order in
the flagged categories for routing. Its ID does not establish a subtype.
This path returns generic copy, confidence 0.5 and no severe flag or rewrite.
Provider scores are validated but do not override the flags. Only local evidence can match
personal information requests, scams and grooming. Rules and templates
supply the user-facing text. Self-harm takes priority and has no suggested reply.

Both engines share one five-second deadline by default (`AI_TIMEOUT_MS=5000`).
The local classifier completes its own review while Moderation runs. If OpenAI
times out, fails, returns invalid output or reaches its quota, the server
keeps the validated local result, including its confidence and guidance.
An optional combined review that fails or runs out of time also keeps that
result. A timeout cancels the outstanding request without starting a new timer.

If the local model also fails or cannot finish within the deadline, Regex
returns active matches with zero confidence and a false severe flag.
Concurrent requests share work. A degraded result is never cached, so the
next request can retry Moderation. Normal offline mode retains its own cache.

### Try the local model

After building the shared packages, run these commands from the repository root.
The demo uses the seed rules and synthetic examples. It needs no database, key,
external model download or running HTTP service.

```sh
npm run analyze:local --prefix backend
```

To test one T20 JSON request in PowerShell, pass it on standard input.

```powershell
Get-Content docs/mocks/analyze.request.json -Raw | npm.cmd --prefix backend run analyze:local -- --stdin
```

### Training and limits

The local classifier fits a nearest-neighbour model in memory when it first
sees an active rule snapshot. It combines bilingual rule patterns with
[synthetic examples](src/ai/trainingExamples.ts) keyed by active rule ID.
No user messages, reports, or QA rows are ingested as training examples.
The first stage scores word overlap. The second stage reviews uncertain
or serious candidates using word pairs, character trigrams and benign
counterexamples. The model combines its strongest additional match with
literal matches and selects guidance from local templates. Admin edits
replace the snapshot. Only active IDs are eligible.

Confidence is a heuristic similarity score. It is not a probability of
misconduct. This is a small text classifier with curated responses. It can
miss new slang, irony, speaker intent and long-range context. The serious
signal has additional conservative checks for coercion or distribution
threats. Validate and calibrate on independent data before any rollout.

### Verification

For local verification, build both packages from the repository root, then
run the backend suite with the dependencies installed and Prisma Client generated.

```sh
npm run build --prefix packages/shared
npm run build --prefix packages/rule-engine
npm run typecheck --prefix backend
npm test --prefix backend
```

The analysis tests inject a fake provider or an offline HTTP transport into the
OpenAI SDK. The dataset test compares Regex, the local classifier and hybrid
analysis with neutral simulated Moderation responses for the same seed snapshot.
It counts invalid requests separately. The QA set helped tune local thresholds.
These regression checks cannot measure live Moderation accuracy or latency.

An additional [32 synthetic messages](../docs/qa/local-model-check.json)
exercise new wording after threshold selection. Run both evaluations from
`backend/` with `node --import tsx --test test/analysisDataset.test.ts test/localClassifier.test.ts`.

| Initial evaluation | Local detections | Rule detections | Local false alarms | Rule false alarms |
| --- | --- | --- | --- | --- |
| QA development data | 185/185 | 184/185 | 6/99 | 7/99 |
| Additional examples | 9/16 | 4/16 | 0/16 | 0/16 |

Four empty or oversized QA inputs returned 400. The development sample
counts detection of any harm. On the additional examples, eight of the
sixteen harmful messages also had the expected primary category. These
small synthetic samples cannot establish safety on real conversations.

### Enabling Moderation on a server

Confirm the project's privacy settings before sending content. Set
`OPENAI_API_KEY` as a server secret, keep `LOCAL_MODEL_ENABLED=true`, set
`AI_ENABLED=true` and restart the backend. See [.env.example](.env.example)
for the deadline, local review threshold and cache settings. The service
masks email addresses, handles and phone-like numbers. Free text can still
contain personal information. The SDK disables debug logging and automatic
retries. Review the [provider data controls](https://developers.openai.com/api/docs/guides/your-data)
and [Moderation input restrictions](https://developers.openai.com/api/docs/guides/moderation) before rollout.

The default limits are 60 requests per client and 120 external calls per minute
per process. A second instance has its own counters. Verify proxy settings and
restrict access upstream. A cache hit skips the provider. Set `AI_CACHE_TTL_SECONDS=0`
to retain no completed results. In-flight duplicate requests still share work.

## T05 database

Run commands from `backend/` after installing dependencies and building
`../packages/shared`. Run `npx prisma generate` after schema changes.
`npm test` runs the migration and retention checks in an isolated in-memory
PostgreSQL instance (PGlite). These checks do not use Supabase.

For Supabase, use the direct PostgreSQL URL when it is reachable. On IPv4-only
networks, set `DIRECT_URL` to the same project's Session Pooler URL (port 5432)
from the Supabase Connect panel. Use the complete URL including the pooler
username. Avoid the transaction pooler (port 6543) for migrations.
For raw Prisma CLI commands, set `sslmode=require&sslaccept=strict&sslcert=supabase-ca.crt`
on both Supabase URLs as in `.env.example`. The server, deployment wrapper and
maintenance scripts enforce verified TLS for Supabase. The public
[Supabase root CA](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt)
in `prisma/supabase-ca.crt` expires April 26, 2031. Verify and rotate it
before expiry or a provider CA change. Never disable certificate checks.
Check connectivity with `npx prisma migrate status` from `backend/`.
Keep credentials in the local, ignored `.env`.

For a fresh database, verify the target in `DIRECT_URL` and run
`npm run db:deploy` followed by `npm run db:seed`. Review any existing
schema and migration history before deploying to a nonempty project.
Do not reset a shared database. The SQL migration includes privacy checks,
row-level security and a version trigger that a schema push would omit.

The seed reads `docs/rules/seed-rules.json` as an array or rules response.
Until T15 supplies that file it uses three demo rules. Existing IDs are
skipped to preserve edits. A valid nonempty T15 file deactivates the three
reserved demo IDs in the same transaction without removing history. Exceeding
50 active rules rolls the transaction back. The activeRules query in `prisma/data.ts`
provides the order expected by the browser matcher.

The second migration revokes browser role grants on the four application
tables and protects the version counter. Use a backend owner connection.
T08 passes validated IDs through `orderedMatches`. T09 should use the same helper and insert
the links with the event in one transaction. Read links by ascending
`matchOrder`. Legacy links use the ranking available at migration time.
Unique IDs prevent duplicate rows. Retry comparison and masked excerpt
creation belong to the report handler. Never store raw request bodies.

The manual `npm run db:cleanup` command permanently deletes events older
than 720 hours and their rule links. It leaves the detection rules intact.
The report handler must mask text before storing excerpts.

### Extension routes (T08 and T09)

- `GET /rules` loads the active set and version together on first use. Send the
  returned ETag in `If-None-Match` to get a bodyless 304 for an unchanged set.
  After committing an admin edit, await `reloadRules()` exported by `src/app.ts`.
  The cache is process-local. Restart the server after external seed changes.
- `POST /events` accepts only the metadata in `../docs/mocks/event.request.json`.
  Use actual rule IDs from the running server. PostgreSQL records the event
  and ordered links in one statement. Replays return 204 without replacing
  the original event. A late event can fill missing links for a report.
- `POST /reports` accepts an explicit report of incoming content. Omit
  `eventId` to use `submissionId` as the event key. Only the masked excerpt
  (up to 200 Unicode code points) is passed to the database as report content.
  The first report wins. A matching retry returns the same 200 confirmation
  after commit. Reusing a saved submission ID for another event, source or
  rule ranking returns 400. Retries do not compare the original message text.
  If no current pattern matches, the excerpt starts at the masked beginning.
- `npm test` runs the route tests against an in-memory PGlite instance with
  the project migrations. No Supabase credentials are needed for these tests.

### Admin sign-in (`/admin/session`)

- `POST /admin/session` compares SHA-256 digests of the submitted and the team
  password with `crypto.timingSafeEqual`. Success returns 204 and a signed
  `besafe_session` cookie (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/admin`,
  expires after `SESSION_TTL_HOURS`, default 8). `DELETE /admin/session` needs a
  valid session and clears the cookie. `GET /admin/session` answers 204 when the
  cookie is valid (the dashboard uses it after a reload) and the usual 401 otherwise;
  it reads nothing, sets no cookie, does not extend the session and is never counted
  by the sign-in limiter.
- **Everything else under `/admin` needs a session.** A gate mounted in
  `src/app.ts` before the JSON body parser answers `401 UNAUTHENTICATED` (with
  `Cache-Control: no-store`) to any `/admin` or `/admin/*` request without a valid,
  unexpired, untampered cookie, whatever the method, and even for paths that do not
  exist. Only `POST /admin/session` (exactly) passes. Because it runs first, a
  request without a session never has its body read or validated, so broken or
  oversized JSON gets 401 rather than 400. Routes added under `/admin` later are
  protected by default. Public extension routes (`/rules`, `/events`, `/reports`)
  and `/health` are not affected, and CORS preflight is answered before the gate.
- **Rate limit.** Each client address may enter a wrong password **5 times per
  15 minutes**. The window starts at the first failure and later attempts do not
  extend it. From the 5th failure until the window ends, that address gets
  `401 UNAUTHENTICATED` with a `Retry-After` header (seconds) for every sign-in,
  even with the right password, and the body is not read. A correct password
  clears the count. Malformed bodies (400) are not counted. Signing out is never
  limited. The API contract has no 429, so the limiter answers 401; moving to 429
  needs team approval and a contract change.
- **Which address is counted.** `req.ip`. With `TRUST_PROXY=0` (the default) that
  is the TCP peer, so `X-Forwarded-For` is ignored and cannot be used to dodge the
  limit. With `TRUST_PROXY=n` Express trusts the `n` nearest hops and takes the
  first address beyond them from `X-Forwarded-For`; with one proxy that is the
  last entry the proxy added, and anything a client put before it is ignored.
  - Set `n` to the real number of proxies, load balancers and CDNs that each add
    their hop. Too low: every user appears to have the proxy's address, so all
    users share one five-failure limit. Too high: a client can supply its own address.
    Even with the right value, users who really share one public IP (for example an
    office network) share that limit.
  - Only `X-Forwarded-For` is read. A provider that reports the client in another
    header needs a code change.
  - With `n` of 1 or more, the server must be reachable only through the proxy.
    A client that connects directly can send any `X-Forwarded-For` and pick its address.
  - IPv4-mapped IPv6 counts as IPv4, and an IPv6 client is counted by its /64, so
    rotating addresses inside one network does not help.
- **Memory.** Addresses are kept in memory for at most the window, then removed.
  At most 10,000 addresses are tracked; when full, the one that expires first is
  forgotten. No timers run.
- **Limits of an in-memory limiter.** The counts live in the server process: they
  are lost on restart, and each instance counts separately, so N instances allow
  N times as many attempts (run a single instance, as for the rules cache). People
  behind one shared address (an office network) share one count. An attacker who
  controls more than 10,000 networks can push entries out. A signed session
  cookie is stateless: sign-out removes it from the browser but a copy stays valid
  until it expires. The limiter slows guessing; it does not replace a strong
  `ADMIN_PASSWORD`.

### Admin rules (`/admin/rules`)

- `GET /admin/rules` returns every rule, including switched-off ones, ordered by
  `sortOrder` and then ASCII `ruleId` (the order `GET /rules` uses). It exposes
  only the contract fields, and the answer is checked with the shared schema.
- `PATCH /admin/rules/{ruleId}` accepts a nonempty subset of `active`, `category`,
  `severity` and the three language maps (shared `AdminRuleUpdateSchema`; `ruleId`
  and unknown keys are rejected with 400). Each supplied map replaces the stored
  one in full. In one transaction the row is read with `SELECT ... FOR UPDATE`,
  merged with the update, and the **merged** rule is validated again
  (`AdminRuleSchema`: counts, lengths, and a `self_harm` rule must have no
  alternatives). Then exactly one `UPDATE` runs, and the database trigger raises
  `rulesVersion` by 1 (the code never touches the version). An update that changes
  nothing writes nothing, keeps `updatedAt` and the version, and answers 200 with
  the stored rule. An edit that would leave more than 50 active rules (database
  error 23514) is rolled back completely and answers 400. A missing rule is 404.
  A list is compared in order, so reordering patterns is a real change.
- After a committed change `reloadRules()` refreshes the `GET /rules` cache, so the
  next `GET /rules` (with the old ETag) returns 200 with the new rules and ETag.
  The extension picks this up on its next automatic refresh (at start, every 5
  minutes, and when the popup opens); there is no manual refresh button.
- **If the reload fails after the commit** the edit is kept and the answer is 200.
  The failed reload has already dropped the old cache (`cached` is set to the
  pending load, and cleared again on failure), so `GET /rules` never serves stale
  rules: it fails with 500 while the database is unreachable, and the first request
  after it recovers reloads the rules by itself. No retry timer or restart is
  needed. This is covered by tests.
- Limit: PGlite runs one transaction at a time, so the tests check the `FOR UPDATE`
  SQL and that edits are serialized, not the lock itself (see
  [Still to check](#still-to-check)).

### Admin reports and statistics (`/admin/reports`, `/admin/stats`)

Both need a session (401 otherwise), answer `Cache-Control: no-store`, only read
(no write, no `rulesVersion` change) and pass every value to the database as a
parameter. A bad query is 400 and never reaches the database.

- `GET /admin/reports` — query: `reportedOnly` (`true`|`false`, default `true`),
  `ruleId`, `severity`, `source`, `from`, `to` (UTC, ending in `Z`; `from` is
  inclusive, `to` is exclusive, both on the time the flag was created),
  `limit` (1–100, default 20), `offset` (default 0). Filters are combined with AND.
  - Order: `createdAt` newest first, then `eventId` in ASCII order, so paging is stable.
  - `total` counts distinct events that match the filters, not joined rule rows.
  - `matchedRuleIds` keep the order the extension sent (`matchOrder`).
  - Only user-reported events have `excerpt` (already masked when the report was
    stored). An automatic flag has no `excerpt` key at all.
  - The data is what was stored with the event: editing or switching off a rule
    later does not change old events.
- `GET /admin/stats` — query: `from`, `to` (same meaning). Returns `flagCount`
  (each event once), `reportCount`, `bySeverity`, and `topRule`: every event counts
  once for each rule it matched, and a tie goes to the smaller ASCII `ruleId`
  (`topRule` is `null` when there are no flags).
- Limit: the ASCII ordering uses `COLLATE "C"`. PGlite only has that collation, so
  the tests cannot prove the clause (see [Still to check](#still-to-check)).

## Tech Stack

- Node.js, TypeScript and Express for HTTP requests
- Prisma and Supabase-hosted PostgreSQL for database access
- Zod and the local `@besafe/shared` package for API validation
- Node.js test runner, tsx and Supertest for automated tests

## Prerequisites

- Git and a clone of the full repository, including `packages/shared` and `docs/mocks`
- Node.js and npm. The development environment used Node.js 24.22.1 and npm 11.19.1.
- Access to the team's Supabase connection settings for a live health check

## Project Structure

Paths below are relative to the repository root.

```text
backend/
  prisma/schema.prisma   PostgreSQL connection and Prisma Client configuration
  src/
    server.ts            Development entry point and HTTP listener
    app.ts               Express middleware and routes
    config.ts            Environment validation
    db.ts                Shared Prisma client and database check
    middleware/          Request logging, body validation and error handling
  test/                  Backend integration tests
packages/shared/
  src/                   API schemas and TypeScript types
  tests/                 Schema and mock JSON tests
  dist/                  Generated JavaScript and type declarations
```

## Getting Started

Run the steps in order, starting at the repository root. If you only need to
run automated tests, complete steps 1 and 2, then go to [Testing and Type Checking](#testing-and-type-checking).

### 1. Install and build the shared packages

```sh
cd packages/shared
npm ci
npm run build
cd ../rule-engine
npm ci
npm run build
```

The backend links to `@besafe/shared` and `@besafe/rule-engine` locally. Git
ignores their generated `dist/` directories. Rebuild each package after changing
or pulling updates to its source.

**What `dist/` is.** Both packages are written in TypeScript, in `src/`. Node.js
cannot run TypeScript, so `npm run build` turns `src/` into JavaScript and puts it
in `dist/`. The backend loads the packages from `dist/`, never from `src/`. This
means:

- `dist/` is not in Git. Every computer needs to run this step once.
- After you pull changes to a package, `dist/` still has the old code until you
  build again. Nothing warns you.
- The server starts without `packages/rule-engine/dist`. It loads the rule engine
  only when the first report arrives, to make the excerpt, so that report fails
  with 500. See [Troubleshooting](#troubleshooting).

### 2. Install backend dependencies

```sh
cd ../../backend
npm ci
```

Stay in `backend/` for the remaining setup steps.

### 3. Configure environment variables

Create a local `.env` only if it does not already exist. Choose the command
for your shell.

**Windows PowerShell**

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

**macOS or Linux**

```sh
test -e .env || cp .env.example .env
```

Get both database URLs from the team password manager. Check that your local
file contains the settings below and add any missing entries.

| Variable | Required for | Meaning |
| --- | --- | --- |
| `DATABASE_URL` | Server startup | PostgreSQL connection URL starting with `postgresql://` or `postgres://`. |
| `DIRECT_URL` | Prisma migrations, seed and cleanup | Direct PostgreSQL or Supabase Session Pooler URL (5432). |
| `DASHBOARD_ORIGIN` | Server startup | Exact dashboard origin, including the port if needed. Omit paths and trailing slashes. Use HTTPS, or HTTP on `localhost` or `127.0.0.1` for local development. |
| `PORT` | Optional | Integer from 1 to 65535. Omit it to use 3000. |
| `EXTENSION_ID` | Optional | Chrome extension ID with exactly 32 lowercase letters from `a` to `p`. Leave empty or omit to exclude the extension from the CORS allowlist. |
| `ADMIN_PASSWORD` | Server startup | The one password the team shares for dashboard sign-in. Get it from the team password manager. |
| `SESSION_SECRET` | Server startup | At least 32 random characters. Signs the dashboard session cookie. Never reuse a password. |
| `SESSION_TTL_HOURS` | Optional | Whole hours from 1 to 72. Omit it to use 8. |
| `TRUST_PROXY` | Optional | Number of reverse proxies in front of the server (0 to 10). Omit it or use 0 when there is none. Set it to match the hosting setup so the sign-in limiter sees the real client address. |

### 4. Generate Prisma Client

```sh
npx prisma generate
```

This generates the client from `prisma/schema.prisma`. The health check uses
`SELECT 1` and requires no application tables or migrations.

### 5. Start the development server

```sh
npm run dev
```

With the default port, expect `Be Safe server is running on port 3000`.
Keep this terminal open for the health check. Press Ctrl+C to stop the server.

## Health Check

Open [http://localhost:3000/health](http://localhost:3000/health) in a browser
or run the following in a second PowerShell terminal. Replace 3000 if you set
a different `PORT`.

```powershell
Invoke-RestMethod -Uri http://localhost:3000/health
```

**HTTP 200** means the server completed the database query.

```json
{ "status": "ok" }
```

**HTTP 500** indicates that the check failed.

```json
{ "error": { "code": "INTERNAL_ERROR", "message": "Internal server error." } }
```

## Testing and Type Checking

Run both commands in `backend/`, then repeat them in `packages/shared/`.

```sh
npm test
npm run typecheck
```

The backend tests cover request validation, JSON size limits, error responses,
health checks, logging privacy, CORS and environment configuration. They use
synthetic settings and simulated database checks. A running server and live
Supabase credentials are unnecessary. Use the [health check](#health-check)
to verify real connectivity.

The shared tests check the schemas and the JSON examples in `docs/mocks/`.

## API Contract

- [API contract v1](../docs/api-contract.md)
- [Mock JSON files](../docs/mocks/)
- [Shared schemas and types](../packages/shared/src/)

Express limits JSON bodies to 192 KiB (196,608 bytes). Use the shared Zod
schemas to enforce field limits, including the 5,000-character report limit.

## Deployment (provider-neutral)

The team plans to host on Render Free (see below); nothing is deployed yet. The
backend does not depend on the provider, only on these points.

- **Same origin over HTTPS (required by the API contract).** Serve the dashboard and
  `/admin/*` from one origin. `SameSite=Lax` does not provide this: `SameSite` is
  about the *site* (the registrable domain, such as `example.com`), not the
  *origin* (scheme, host and port). `dash.example.com` and `api.example.com` are
  different origins but the same site, so `SameSite` does not stop requests between
  them from carrying cookies. Whether a cookie is actually sent also depends on its
  host and `Path` scope (this cookie has no `Domain`, so only the host that set it
  receives it, and only under `/admin`) and on the request using credentials
  (`fetch` with `credentials: "include"`, plus a matching CORS answer). Lax only
  withholds the cookie from requests that start on a different site; it is not a
  complete CSRF defense and does not replace one origin. (Whether two hosts are the
  same site also depends on the public suffix list.) The cookie is
  `Secure`, so sign-in needs HTTPS; browsers also accept `localhost`.
- **Environment variables.** Configure every variable the table under
  [Configure environment variables](#3-configure-environment-variables) marks as
  required in the provider's secret store, never in Git. Optional variables may keep
  their defaults unless the setup needs a different value. `DASHBOARD_ORIGIN` is the public origin
  without a path. `TRUST_PROXY` is explained under
  [Admin sign-in](#admin-sign-in-adminsession): use the real number of proxies.
- **Dashboard path.** The dashboard cannot sit at `/`, `/rules` or `/reports`: those
  paths belong to the extension API (`GET /rules`, `POST /reports`). A prefix such
  as `/app` avoids this. API calls stay at `/admin/...`, and the cookie
  (`Path=/admin`) does not depend on the page path. The server serves the built
  dashboard under `/app` (see below).
- **One server instance.** The rules cache and the sign-in limiter live in memory.
- **Secrets.** Changing `SESSION_SECRET` ends every session. `ADMIN_PASSWORD` and
  `SESSION_SECRET` are read at startup, so restart after changing them.
- Use `GET /health` for the provider's health check.

### Render Free Web Service (prepared, not deployed)

One service runs the API and serves the dashboard under `/app`. Root Directory is the
repository root.

- Build Command: `bash backend/scripts/render-build.sh` (installs with dev
  dependencies, builds `packages/shared`, `packages/rule-engine`, the Prisma Client and
  `admin-ui`, and fails if `admin-ui/dist/index.html` is missing).
- Start Command: `npm start --prefix backend` (`tsx src/server.ts`; `tsx` is a dev
  dependency, so the install must include dev dependencies).
- Health Check Path: `/health`. Set `NODE_VERSION` to 22.22.2 or newer on 22.x, or to 24.15
  or newer. `admin-ui` needs Node 22.18 or newer, and its test dependency `jsdom` needs
  `^22.22.2 || ^24.15.0 || >=26`; an older Node only prints an `EBADENGINE` warning
  during install.
- `src/dashboard.ts` serves `admin-ui/dist` under `/app` only when that build exists.
  Browser routes (`/app/rules`) get the page, so a reload works; a missing file with an
  extension, or anything under `/app/assets`, is a 404, never the page. The API paths
  are not affected.
- Use the Supabase Session Pooler for `DATABASE_URL` (Render connects over IPv4).
  `DIRECT_URL` is not needed to run the server. Do not run migrations or the seed from the build.
- Free instances sleep after 15 minutes without traffic and need about a minute to wake,
  longer than the extension's 8-second timeout: open `/health` before a demo.
- The production build of `admin-ui` uses this API (relative `/admin/...` calls, router
  basename `/app`); the in-memory mock is only for `npm run dev` and tests.
- The right `TRUST_PROXY` for Render is not verified. Test it after the first deployment
  (see `TRUST_PROXY` above) before relying on the sign-in limit.

### Still to check

- Verified locally (production build served by this server on a local PostgreSQL, with
  curl and a browser): sign-in and sign-out, the session cookie, rule edits with the
  version and ETag, reports, statistics, `/app` routing and reload, and Hebrew and
  English layouts.
- Pending, needs the live deployment: the Render service itself, the session cookie over
  real HTTPS, HTTPS redirect and HSTS, the real `TRUST_PROXY` value, the Supabase
  `DATABASE_URL` (Session Pooler), the cold start against the extension's 8-second
  timeout, and an end-to-end run with the extension.
- On a real PostgreSQL (the tests use PGlite): that `PATCH /admin/rules` locks the
  row under concurrent edits (`SELECT ... FOR UPDATE`), and that `COLLATE "C"` orders
  ties by ASCII when the database collation is not `C`.

## Security and Privacy

- Keep `.env`, credentials and real personal data out of Git. Use synthetic test data.
- Keep CORS restricted to the configured dashboard and extension origins.
  Apply authentication separately to protected routes.
- Log only the timestamp, level, method, approved route template, status code
  and duration. Unrecognized routes appear as `UNKNOWN_ROUTE`.
- Never log request or response bodies, raw URLs, cookies, passwords or tokens.
  Keep internal database errors out of client responses.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Cannot resolve `@besafe/shared` | Repeat steps 1 and 2 in order. Check that `packages/shared/dist/index.js` exists. |
| The server is up, but `POST /reports` returns 500 | Check that `packages/rule-engine/dist/index.js` exists. If not, repeat step 1 and restart the server. |
| Missing or invalid environment variables | Start from `backend/` and check the named settings against the table above. |
| Prisma Client initialization fails | Check the database settings and run `npx prisma generate` from `backend/`. |
| `EADDRINUSE` | Stop the process using the port or set a different `PORT` and restart. |
| `GET /health` returns 500 | Check the network connection, Supabase availability and database URL privately. |
| Browser reports a CORS error | Compare the browser origin with the configured dashboard origin or extension ID. Restart after changing settings. |
| Only `POST /scan` works | Stop the legacy prototype and run `npm run dev` from `backend/`. |
For the original 284 valid rows, run `node --import tsx scripts/evaluate-luna.ts --send-redacted --original`. Without --original the script keeps the 32-example Hebrew benchmark. Both modes send masked text to Luna and reuse its labels for the combined comparison.
