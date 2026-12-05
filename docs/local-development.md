# Local development

## First time

1. Install the Node version in `.nvmrc`.
2. Run `npm start` once. It installs pnpm and the dependencies, builds both apps and serves them. Stop it with Ctrl+C.
3. Run `npm run hooks` to use the pre-commit hook. It sets `core.hooksPath` only when it is unset.
4. Run `npm run doctor` to check Node, the port and `settings.env`.

Every root script reaches the pnpm that `npm start` installs, so a global pnpm is not needed. That pnpm lives at `tools/pnpm/node_modules/@pnpm/exe.*/pnpm`.

## Commands

| Command             | What it does                                                        |
| ------------------- | ------------------------------------------------------------------- |
| `npm start`         | Install, build both apps, serve everything on http://127.0.0.1:4310 |
| `npm run dev`       | Server on 4310 and the Vite dev server on http://127.0.0.1:5173     |
| `npm run doctor`    | Check Node, port 4310 and `settings.env`                            |
| `npm run check`     | Every check a merge needs. See "Before a merge"                     |
| `npm run format`    | Format every file                                                   |
| `npm run lint`      | oxlint, type-aware, then the template check                         |
| `npm run typecheck` | Scripts, shared, server and web                                     |
| `npm run test`      | Every suite                                                         |
| `npm run build`     | Both apps                                                           |
| `npm run secrets`   | Scan the tree for secrets                                           |

`npm run dev` does not watch the server. Restart it after a server change.

## Before a merge

- `npm run check` must pass before a merge. GitHub runs it on every pull request and on `main` (`.github/workflows/check.yml`), and `main` accepts a merge only when it passes.
- It runs, in order: the frozen install, format, lint, typecheck, test, build, the secret scan, and `pnpm audit --audit-level high`. It stops at once if the install fails. Otherwise it runs every step, names each one that failed, and exits non-zero if any did.
- The pre-commit hook runs the fast checks on staged files: the secret scan, lint and format.

## Property tests

- `npm run test` runs every property with Hegel's `ci` profile: 100 cases each, seeded from the test's name.
- A failure prints the smallest failing values and a `.reproduceFailure("...")` blob that replays it.
- To search harder, set `HEGEL_TEST_CASES` and `HEGEL_DERANDOMIZE=false`: `HEGEL_TEST_CASES=3000 HEGEL_DERANDOMIZE=false npm run test`. `HEGEL_SEED` fixes the seed.

## Settings

- Copy `settings.env.example` to `settings.env`, then run `chmod 600 settings.env`.
- Set `REDBARK_API_KEY` to your own Redbark API key. It is the only key the file takes.
- The secret scan flags anything shaped like a Redbark key. `settings.env` is git-ignored, so the scan skips it.
- Boot stops if the file is readable by group or others.

## Data

- The database is `data/sentinel.sqlite`.
- To start fresh, stop the app and delete `data/`. The next start runs every migration.

## A new migration

- Add `server/migrations/<UTC timestamp YYYYMMDDHHMMSS>_<name>.sql`, later than every migration in flight.
- Never edit one after it has run.

## Upgrading pnpm

1. Set the version in `tools/pnpm/package.json`.
2. Run `npm install --package-lock-only --prefix tools/pnpm`.
3. Put the same version in `packageManager`, with `+sha512.` and the hex of the lock's `node_modules/pnpm` integrity.
