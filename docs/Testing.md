# Testing

## What it is

Vitest, colocated `*.spec.ts`. Server tests run against real Postgres, with coverage
**thresholds** on the server paths where a bug costs the most: `src/app/auth/**` (a hole in admin
login), `src/app/projects/**` (a draft leaking to the public, or a lost edit),
`src/app/contact/**` (a sender's details leaking, or a lost message) and
`src/app/posts/**` (lost or prematurely published writing), at 90% lines / 90% functions / 85%
branches / 90% statements.
Cypress covers route visibility end to end.

## Key files

- [../vitest.workspace.ts](../vitest.workspace.ts) — discovers each project's own vitest config
- [../apps/server/vitest.config.ts](../apps/server/vitest.config.ts) — the coverage `include` list and thresholds
- [../apps/web/vite.config.mts](../apps/web/vite.config.mts) — Angular tests via Analog's Vitest plugin
- [../apps/server/src/testing/](../apps/server/src/testing/) — the test database (global setup, `useTestDatabase()`) and the running API (`useTestApp()`)
- [../apps/web-e2e/](../apps/web-e2e/) — Cypress
- [../ptah.config.json](../ptah.config.json) and [../tools/showcase-app.sh](../tools/showcase-app.sh) — the evidence a PR shows, and the app it is captured from

## How it works

```bash
npx nx run-many -t lint,test,build     # the gate
npx nx test server --coverage          # where thresholds are checked
npx nx test server -- posts            # one file, by substring
npx nx e2e web-e2e                     # Cypress against a served build; needs `npx nx serve server`
npx cypress run --project apps/web-e2e --config-file cypress.stack.config.ts   # public and admin, against `docker compose up`
```

The stack suite needs an admin: `docker compose exec api node main.js create-admin --email
admin@example.com`, with the password in `cypress.stack.config.ts`. CI runs it on every PR, after
releasing onto an empty database and exercising both rollback paths. Some GitHub runners hold
`127.0.0.2:443` with their own outbound proxy
([actions/runner-images#15496](https://github.com/actions/runner-images/issues/15496)), so CI layers
[docker-compose.hosted-runner.yml](../.github/docker-compose.hosted-runner.yml) to publish 443 on
`127.0.0.1` only, and checks separately that production still publishes it on every address.

Vitest globals are on: `describe`, `it`, `expect` and `vi` need no import.

### Four kinds of test, in descending order of value

1. **Pure decision functions** — slug generation, publish/schedule state, token expiry, reading
   time. No mocks; time is a parameter.
2. **Service tests against real Postgres.**
   `new PostsService(db.repository(PostEntity), new FixedClock(NOW))`: a real repository on the
   test database, no fake repositories or data sources, and no `@nestjs/testing` module
   compilation. A fake cannot fail a unique index, a foreign key or a migration, and those are
   where persistence bugs live.
3. **API tests through HTTP.** `useTestApp(database)` boots the real `AppModule` on a free port
   against the spec's own database, and `send()` makes real requests. For what only the HTTP
   layer decides: guards, validation, status codes, cookies and rate limits.
4. **Cypress route visibility.** Every route asserted for three cases: unauthenticated visitor,
   authenticated admin, and admin-only route hit while logged out.

Angular component tests use `provideZonelessChangeDetection()`.

### The test database

`npx nx test server` needs Postgres running (`docker compose up -d --wait postgres`); CI's `main`
job starts it as a service. A Vitest global setup creates a template database
(`wayfinder_test_template`), runs every migration into it from the same `migrations/index.ts`
list the image uses. Each spec file that calls `useTestDatabase()` gets its own copy
(`CREATE DATABASE … TEMPLATE`), so files run in parallel without sharing rows. Tables are truncated before each test, so the rows the seed migrations put in the template never reach one. Test databases
are dropped at the end, and the development database is never touched.

A case that needs the database _unreachable_ points a real connection at a port with nothing
listening, rather than faking the failure.

## Evidence for a PR

[ptah](https://github.com/gregunderwood/ptah) captures what a PR shows: screenshots, API examples,
red-green proofs and terminal sessions, with `docs/Deployment.md` as the safety doc. For the first
two it runs `tools/showcase-app.sh` on the PR and on the commit it branched from. The script builds
that checkout, migrates an empty Postgres in a Compose project of its own, and serves the API and
the server-rendered site. The database lives in memory and goes when the script stops; the
development database is never touched.

- **A sign-in change also follows [CMS.md](CMS.md#32-auth)**, which holds the session, cookie and
  rate-limit rules. The safety doc covers only creating the admin account and the secrets.
- **Only the seeded projects are there**, and no admin account.
- **Nothing routes `/api` on the site's port**, as Caddy does in production, so pages behind
  sign-in are captured from stubbed answers instead (below).
- **A red-green proof of a server spec needs Postgres and `DATABASE_PASSWORD` exported**, because
  the checkout it compares against has no `.env`.
- **`details.clock` sets the browser's clock only.** The server keeps the real time, and with it
  whatever it works out from the date, such as whether the community meeting on the home page is over.
- **Walkthroughs are not set up.** They are Playwright tests, and the end-to-end suite is Cypress.

### Signed-in pages, from stubbed answers

The specs in `apps/web-e2e/src/stubbed/` stand in for the API with a signed-in admin and invented
people, check the page and save a full-page screenshot at desktop and phone width. A plan item
whose setup starts with `Stub:` is shot from them. They need only the built site, on any port:

```bash
npx nx build web && PORT=4000 node dist/apps/web/server/server.mjs
npx cypress run --project apps/web-e2e --config-file cypress.stubbed.config.ts
```

The screenshots land in `dist/cypress/web-e2e/stubbed/screenshots/`. CI runs the same specs with
the stack suite.

`ptah screenshots <pr>` leaves a `Stub:` item out, so post its images by name. Copy them into a folder
of their own, called `<page>-<desktop|phone>-<before|after>.png` with the page's slashes as dashes,
such as `admin-messages-phone-after.png`. An item whose `mode` is `after-only` needs no `before`:

```bash
ptah screenshots --images <folder> --item <item id> <pr>
```

## Patterns to follow

### ✅ Name the behaviour and the reason, not the method

```ts
it('does not list a scheduled post before its publish time', ...)
```

### ✅ Real collaborators over mocks

The database is real. Something outside the system (the clock, email delivery, an S3 client) is
replaced by a small hand-written class, never a deep `vi.fn()` chain.

### ❌ Don't let a spec depend on wall-clock time

### ❌ Don't leave a `jest` artifact anywhere

## Pitfalls

- **`connect ECONNREFUSED 127.0.0.1:5432` in the server tests.** Postgres is not running; start
  it with `docker compose up -d --wait postgres`.
- **Two server test runs at once break each other.** Each run's setup and teardown drop every
  `wayfinder_test_*` database, including the other run's.
- **A migration missing from `migrations/index.ts` fails the tests,** because the test database
  is built from that list. That is deliberate: the image uses the same list.
- **Coverage thresholds only run under `--coverage`.** That is why it is part of the gate.
- **Cypress fails with `bad option: --no-sandbox` from a VS Code terminal.** VS Code sets
  `ELECTRON_RUN_AS_NODE=1`, which makes Cypress's Electron start as plain Node. Run it with
  `env -u ELECTRON_RUN_AS_NODE npx nx e2e web-e2e`.
- **Cypress fails on `/work` with "This page is unavailable".** Project pages render from the API,
  so the suite needs `npx nx serve server` running against a migrated database.

## When to update this file

- The coverage `include` list or thresholds change
- A new kind of test is introduced (e.g. API integration against a real database)
- `ptah.config.json` gains an evidence kind, or `tools/showcase-app.sh` serves something new
