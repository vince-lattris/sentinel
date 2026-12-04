# Technology

The decisions a rewrite must keep.

## Stack

- Node 26 LTS, pinned in `.nvmrc`; `engines` holds the same minimum.
- pnpm 12, pinned with its hash in `packageManager`.
- TypeScript 6.0, not 7. vue-tsc runs on the TypeScript JS API, and TypeScript 7 ships none.
- NestJS 12 on Express for the server and the local API.
- Vue 3 with Vite and vue-router for the screens.
- SQLite through better-sqlite3, wrapped by TypeORM.
- Vitest, Hegel (`@hegeldev/hegel`) for property tests, oxlint (type-aware through oxlint-tsgolint), oxfmt, secretlint.

## One port

- `npm start` builds both apps and runs one Nest process on `127.0.0.1:4310`.
- Nest serves the built web app and `/api` behind one `hardenApp()`.
- An API path is `/api` and everything below it, matched case-insensitively the way Express matches.
- The Vite dev server is for development only. It applies the same request rule as the server.
- `shared/` is a workspace package, `@sentinel/shared`, imported as TypeScript source by the server and by the Vite config. It holds the API path and the request rule.

## Requests

In order, before any route:

1. Security headers, with the CSP written in `platform/harden-app.ts`.
2. Host must be `127.0.0.1:4310` or `localhost:4310`.
3. `Origin`, when sent, must be one of the server's own origins.
4. `Sec-Fetch-Site`, when sent, must be `same-origin` or `none`. The one exception is a top-level page navigation outside `/api`.
5. Every method except GET and HEAD must send `application/json`.
6. JSON body limit of 100 kB.

Steps 2 to 4 are one rule, in `shared/`.

## Data

- One SQLite file, `data/sentinel.sqlite`. The folder is 0700 and the file 0600.
- TypeORM never syncs the schema.
- Every query on the shared database runs through one in-order `DatabaseQueue`. Inside a transaction callback, use only the repositories bound to that transaction. Calling a repository backed by the shared database from the callback would wait on the transaction itself.
- Migrations run at start on their own better-sqlite3 connection, before TypeORM opens. TypeORM's `query()` runs one statement, and a migration file holds many.
- Migrations are forward-only and checksummed. Each runs in one transaction with foreign keys off, so a table can be rebuilt. A delete in a migration therefore neither cascades nor restricts.
- A rebuild sets `legacy_alter_table` on, renames the old table aside, creates the new table under the real name, copies the rows and the `sqlite_sequence` counter, drops the old table, then sets `legacy_alter_table` off. With it on, a rename leaves other tables' foreign keys naming the real table. See `20261204060000_synced_holding_source.sql`.
- Before its commit, each migration must pass `foreign_key_check`, and every foreign key must name a table that exists. Otherwise it rolls back. An empty child table passes `foreign_key_check` even when its parent is gone, so the second check catches that.
- Each table belongs to one module, and a migration names every constraint.
- A repository recognises a database refusal as a `ConstraintViolation`. A restrict on delete arrives as SQLite's `SQLITE_CONSTRAINT_TRIGGER` with the message "FOREIGN KEY constraint failed", and the database module maps it to a foreign-key violation.

## Records (R55)

- Accounts and transactions are definitions in one engine, `server/src/records/`. A definition declares fields, identity, source key, page order, filters, limits, references and rules. The engine checks every definition at start, and a broken one stops the app.
- A field's origin says what a re-sync touches. A `source` field is overwritten from the bank. A `user` field is never changed by a sync.
- An amount is a signed integer of cents (R10), negative for money out. A date is `YYYY-MM-DD` text and an instant is UTC ISO text. An id is an integer that is never reused.
- Ingest refuses a transaction amount or an account balance beyond 100,000,000,000 cents ($1 billion) either way, with `ingest:invalid-bank-data`. A merchant then needs over 90,000 transactions to reach 2^53, so the review's sums stay exact.
- An account stores its last available balance as one integer of cents (R9). `last_synced_at` records the latest successful sync. A sync merges overlapping or adjacent ranges and replaces a disjoint range.
- A list of records is a page: `{items, total, page, pageSize}`. Categories and rules are lists the user writes and stay short, so they are not paged.
- The sync enters through `IngestService.ingest`. One database transaction upserts the accounts and transactions by source id, and gives each new transaction its category, impact tag, tax flag and note from the longest matching rule. A failed ingest saves nothing. The clock port stamps the sync time.
- A rule pattern is trimmed on save and unique ignoring capitals. A duplicate answers `rule:pattern-taken` (409).
- A rule matches ignoring capitals and the spaces around both the pattern and the description.
- A category is deleted only when nothing uses it, and the database enforces that: `transactions` and `rules` reference `categories` with `ON DELETE RESTRICT` (R21).
- Time and rate-limit waits go through the clock port in `server/src/ports/clock.ts`. Its one adapter, `server/src/adapters/system-clock/`, is the only code that reads `Date`.

## Settings and credentials

- All bank data comes from Redbark's REST API, called with the user's own API key.
- Sync and backfill fetch transactions in consecutive inclusive windows of up to 90 days, oldest first. A truncated window or one requiring more than 51 pages fails the sync.
- Redbark retry waits are capped at 120 seconds. A longer `Retry-After` fails the request immediately.
- `settings.env` at the repo root holds that key, `REDBARK_API_KEY`, as plaintext (R4).
- A malformed file, or one readable by group or others, stops boot.
- Code asks for a credential through the port in `server/src/ports/credentials.ts`.
- The adapter in `server/src/adapters/settings-file/` reads the file on each request and returns a `Secret`, which prints as `[secret]`.

## Install

- `npm start` gets pnpm from `tools/pnpm/package-lock.json` with `npm ci`, so npm checks the hash of pnpm and its platform binary.
- Hegel loads its engine through `koffi`. `koffi` is listed in `allowBuilds` as false: its native binary ships prebuilt in an optional package, so its install script never runs.
- Every root script reaches that pnpm through `scripts/pnpm.ts`, so a person needs only Node.

## Departures from "Pattern: starting a new codebase"

- SQLite instead of Postgres (R47).
- No separate migrate and app database roles. A SQLite file has none (R47).
- Tests run on a real SQLite file with the real migrations, not Postgres in a container (R73).
- No rate limits. There is one user, and only localhost can connect (R2, R3).
- No access gate, because there is no caller to check (R2). A route declares only whether it reads or writes (R43), and the app refuses to start if one does not.
- The engine is built at the second record type, not the pattern's third (R55).
- No login, callers or owner scoping (R2).
- Credentials sit in a plaintext local file, not encrypted per owner (R4).
- Nest-injected classes take positional constructor parameters, because Nest's injector resolves by position; every other function and class takes at most three positional parameters, and more go in one named object.
- No container image scan, because nothing ships as a container.
- No separate static-analysis scanner. Type-aware oxlint, the secret scan and the dependency audit are the checks.
- No `jobs/` folder. Nothing runs on a schedule (R12, R39).
- No CI on GitHub. The pre-commit hook and the local pre-merge check run every check; merges happen only after the pre-merge check passes.
