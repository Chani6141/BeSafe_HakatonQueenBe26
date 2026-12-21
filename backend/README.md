# BeSafe Backend

## Overview

The backend provides the API infrastructure for the BeSafe Chrome extension and
admin dashboard. T07 implements `GET /health`, database connectivity, request
validation middleware, error handling and request logging. The business endpoints
in the v1 contract belong to later tasks.

Use `npm run dev` to start the TypeScript server. The old `server.js` file runs
the separate `POST /scan` prototype outside API v1.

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
