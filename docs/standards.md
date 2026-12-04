# Standards

The conventions, and the review checklist.

## Layout

- `server/src/<domain>/`: `types.ts`, `errors.ts`, `rules.ts`, `controllers/`, `models/http.ts`, `service.ts`, `repository.ts`, `module.ts`, `index.ts`.
- `server/src/records/` serves accounts and transactions from definitions in one engine (R55). `definitions/` holds one file per record, and `engine/` builds the SQL and checks every definition at start.
- `server/src/ports/` for ports, `server/src/adapters/<name>/` for adapters.
- `server/src/platform/` for config, logging, errors and `hardenApp()`.
- `server/src/database/` is the only code that touches TypeORM or better-sqlite3.
- `server/migrations/` holds `<14-digit timestamp>_<lowercase_name>.sql`.
- `web/src/pages/` for page routes, each lazy-loaded.
- `shared/` for code that both the server and the web tooling import. It is TypeScript source with no build step.

## Enforced by lint

- `typeorm` and `better-sqlite3` only inside `server/src/database/`.
- The database module only from a `repository.ts` and `app.module.ts`.
- A repository only from its own module's `service.ts` and `module.ts`, as `./repository.js`.
- No `any`, no `as` except `as const`, no non-null `!`, no floating promises, strict equality, no `console`.
- `process.env` only in `platform/config.ts`. No importing `node:process`.
- No global `Date` or `fetch`, directly or through `globalThis`, `global`, `window` or `self`. The system clock adapter may read `Date`, and the Redbark and Yahoo clients may call `fetch`.
- No `localStorage` or `sessionStorage`, directly or through `window`, `globalThis`, `self` or `global`. A setting a person expects to keep lives on the server.
- No raw HTML: `v-html`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`.
- At most three positional parameters; more go in one named object. The one exception: a Nest-injected class, which is a class with a decorator, takes positional constructor parameters, because Nest injects by position. More than five constructor parameters is a warning, never a failure (R52).
- No HTTP exception from `@nestjs/common`, such as `HttpException` or `NotFoundException`, outside `server/src/platform/`. A service throws `AppError`.
- Each table has one owner module, listed under `sentinel/table-ownership` in `.oxlintrc.json`. See "Module data".
- Line count never fails a build (R53). The one count that warns is a `.vue` script block over 30 lines, blank lines not counted, in `scripts/lint-templates.ts`: a review prompt that logic belongs in a `.ts` file.

## Module data (R50)

Code in one module that reads or writes another module's data fails lint, because three rules close the routes in turn:

1. Only a repository reaches the database. `typeorm` and `better-sqlite3` stay inside `server/src/database/`, and the database module is imported only from a `repository.ts` and `app.module.ts`.
2. Only a module's own `service.ts` and `module.ts` import its repository. Another module gets that data through the owner's `index.ts`.
3. `sentinel/table-ownership` stops a module reaching out. Under any `server/src/<module>/`, it fails:
   - SQL text that names a table another module owns, after `FROM`, `JOIN`, `INTO`, `UPDATE`, `TABLE` or `REFERENCES`, including `main.name`, `(name)` and quoted or bracketed forms;
   - a definition whose `table` is another module's;
   - an import of another module's entity, a path through `entities/` or a `.entity` file.

   It also fails a migration that creates a table with no owner, and an owner listed for a table no migration creates. That check is reported on `server/src/database/migrations.ts`.

Rules 1 and 2 stop another module calling in to a repository. Rule 3 stops a module's own repository reaching into another's table. A cross-module read or write has no direct route.

## Routes

- Every route carries `@Reads()` or `@Writes()` (R43). A GET is a read. A POST, PUT, PATCH or DELETE is a write.
- A route with no declaration, or one that disagrees with its HTTP method, stops the app starting. `checkRouteDeclarations` in `server/src/platform/check-routes.ts` runs at boot.

## Known gaps

- Type-aware rules do not run inside `.vue` files, because tsgolint cannot parse them. That is why a `.vue` script block stays at wiring and logic goes in `.ts`. vue-tsc still typechecks `.vue` files.
- Description search and rule-pattern uniqueness ignore capitals for ASCII only, because SQLite's `lower()` and `NOCASE` fold only ASCII. Rule matching ignores capitals in Unicode, in code.
- The table-ownership rule reads the text of string and template literals. A table name built at run time is not seen. The records engine builds SQL only from names in definitions, and the rule checks each definition's `table`.

## Errors

- One body for every error: `{code, message, statusCode, detail?}`.
- A code is `resource:condition`, declared once in its area's `errors.ts` with its status (R54).
- A code exists only where the app produces it: one per condition a caller acts on, each with one status.
- A service throws `AppError` with a declared code, never an HTTP exception.
- A repository recognises a database refusal through `ConstraintViolation` from the database module, and throws the matching declared error. A service never catches a database error.
- An HttpException whose status has no declared code becomes 500 `server:unexpected`. It means a declaration is missing.
- An unexpected error answers with an error id only. Its log line carries the stack.

## Comments

- None by default (R48).
- A warning no test can express needs Vince's approval before it is committed.

## Tests

- Each test names its requirement in its title, like `[R22]` (R60, R80).
- Code first, then its tests. A feature's test lands before the feature is called done (R69, R84).
- Data tests use a real SQLite file with the real migrations (R73).
- Property tests (R77) use Hegel's `ci` profile through `server/test/support/property.ts`: 100 cases, seeded from the test's name, so a failure replays.
- A property on pure logic sits beside its file as `<file>.property.test.ts`. A property that needs data lives in `server/test/<domain>/` and runs the whole app on a fresh SQLite file through `server/test/support/services.ts`.

## Review checklist

- Does the change trace to a requirement? If not, it is drift.
- One concern per PR. The PR body gives the problem, the change, why, and test counts per layer.
- Does `npm run check` pass? A merge waits for it.
- Does each new module have one job, describable in one sentence without "and" (R49)?
- More than about five injected collaborators: should it split (R52)?
- Is every route thin: check the caller, read the input, call one service, shape the reply (R51)?
- Does every route declare `@Reads()` or `@Writes()` (R43)?
- Does any money travel as a float?
- Is every schema change, access change, product decision and new comment raised to Vince?
- Is every document still true?
