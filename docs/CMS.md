# CMS

## What it is

The design for the content management system that Phase 3 builds: one admin account, Projects
stored in Postgres and edited at `/admin`, and public pages that render from the API. Phases 4–6
(posts, testimonials, media) reuse the same patterns.

The [Roadmap](Roadmap.md#phase-3--cms) holds scope, order and status. This file holds _how_ each
part is meant to work, so a step can be reviewed against what it set out to do. A section is
written before the step that builds it; when the code and this file disagree, either the code is
wrong or this file is out of date, and the review settles which.

Status: **Phase 3 built.** Anything listed
under [Open questions](#open-questions) is undecided; a step does not settle one silently.

## Key files

Built:

- [../apps/server/src/database.ts](../apps/server/src/database.ts) — the one Postgres config; the `ENTITIES` list
- [../apps/server/src/migrations/index.ts](../apps/server/src/migrations/index.ts) — every migration, in order
- [../apps/server/src/main.ts](../apps/server/src/main.ts) — bootstrap and the `node main.js <command>` CLI
- [../apps/server/src/app/common/api-exception.filter.ts](../apps/server/src/app/common/api-exception.filter.ts) — the `ApiError` response shape
- [../libs/domain/src/lib/errors/api-error.model.ts](../libs/domain/src/lib/errors/api-error.model.ts) — `ApiErrorCode`
- [../apps/server/src/app/configure-app.ts](../apps/server/src/app/configure-app.ts) — global prefix, `trust proxy`, cookies, validation; shared by `main.ts` and the API tests
- [../apps/server/src/app/common/clock.ts](../apps/server/src/app/common/clock.ts) — `Clock`, `SystemClock`, and `FixedClock` for tests
- [../apps/server/src/app/common/data-cipher.ts](../apps/server/src/app/common/data-cipher.ts) — layer-3 encryption
- [../apps/server/src/app/common/stored-data-key.ts](../apps/server/src/app/common/stored-data-key.ts) — refuses a key that cannot read the stored data
- [../apps/server/src/app/common/json-only-writes.guard.ts](../apps/server/src/app/common/json-only-writes.guard.ts) — the CSRF rule
- [../apps/server/src/app/auth/](../apps/server/src/app/auth/) — module, controller, `auth.service.ts` (sessions), `admin-accounts.service.ts` (the account), `access-tokens.ts`, `admin.guard.ts`, `current-user.decorator.ts`, `session-cookies.ts`, `models.ts`, `dto/`
- [../apps/server/src/contact-notice.ts](../apps/server/src/contact-notice.ts) — the `contact-notice:` commands
- [../apps/server/src/create-admin.ts](../apps/server/src/create-admin.ts) — the `create-admin` command
- [../libs/domain/src/lib/auth/auth.model.ts](../libs/domain/src/lib/auth/auth.model.ts) — `LoginPayload`, `AdminProfile`
- [../apps/server/src/app/projects/](../apps/server/src/app/projects/) — module, `projects.controller.ts` (public), `admin-projects.controller.ts`, service, `models.ts`, `dto/` (the field rules both payloads share)
- [../libs/domain/src/lib/projects/project.model.ts](../libs/domain/src/lib/projects/project.model.ts) — `Project`, `AdminProject`, the payloads, the slug and tagline limits
- [../apps/server/src/app/contact/](../apps/server/src/app/contact/) — module, `contact-messages.controller.ts` (public), `admin-contact-messages.controller.ts`, service (the encryption and the spam trap), `models.ts`, `dto/`
- [../libs/domain/src/lib/contact/contact-message.model.ts](../libs/domain/src/lib/contact/contact-message.model.ts) — `ContactMessage`, the payloads, the field limits and the rate limit

- [../apps/web/src/app/core/api.service.ts](../apps/web/src/app/core/api.service.ts) — the only caller of `HttpClient`
- [../apps/web/src/app/core/api-error.interceptor.ts](../apps/web/src/app/core/api-error.interceptor.ts) and [api-request-error.ts](../apps/web/src/app/core/api-request-error.ts) — the one place HTTP errors are handled, and the `ApiRequestError` components see
- [../apps/web/src/app/core/internal-api.backend.ts](../apps/web/src/app/core/internal-api.backend.ts) — sends SSR's `/api` calls to the API container
- [../apps/web/src/app/core/page-data.ts](../apps/web/src/app/core/page-data.ts) and [features/work/project-resolvers.ts](../apps/web/src/app/features/work/project-resolvers.ts) — page data and its status codes
- [../apps/web/src/app/core/auth/](../apps/web/src/app/core/auth/) — `AdminSession`, `adminGuard`, `SessionRefresher`, `admin-paths.ts` (`safeReturnUrl`)
- [../apps/web/src/app/features/admin/](../apps/web/src/app/features/admin/) — `login`, `admin-shell`, `projects/` (list, editor, `project-form.ts`), `messages/`
- [../apps/web/src/app/features/contact/](../apps/web/src/app/features/contact/) — the public contact form

## How it works

### Server layout

Every feature is a folder under `apps/server/src/app/<feature>/` holding `<feature>.module.ts`,
`.controller.ts`, `.service.ts`, `models.ts` (entities, named `…Entity`) and
`dto/<verb>-<noun>.dto.ts`. DTOs `implements` the payload interface from `@wayfinder/domain`.

Database conventions: uuid primary keys (`gen_random_uuid()`), `snake_case` columns mapped with an
explicit `name:`, `timestamptz` only, and named indexes (`ix_projects_slug`). Each new entity is
added to `ENTITIES` and each migration to `migrations/index.ts` by hand.

Commands run in the image as `node main.js <command>`: `migrate:show|run|revert`, `create-admin` and
`contact-notice:waiting|announced`, which only the host's timer runs. Each deploy runs `migrate:run` itself ([Deployment](Deployment.md#deploying-the-site));
`create-admin` is only ever run by hand.

### Sensitive data

Anything sensitive in the database is protected so that a copy of the database, or of a backup, is
not enough to read it or to sign in. There are three layers, and every new column is put in one:

1. **Every disk and backup is encrypted at rest.** The host's root volume already is; the Postgres
   data volume (3.1) is too, and the S3 backups use server-side encryption. This covers
   everything, but only against someone holding the raw disk.
2. **What only needs verifying is hashed, not encrypted:** passwords (argon2id) and refresh tokens
   (SHA-256). Anything that can be decrypted can leak; a hash cannot be turned back.
3. **What must be read back is encrypted by the API before it is stored:** AES-256-GCM through
   `DataCipher` in `common/data-cipher.ts`, called by the service that owns the column, which is
   named `encrypted_<field>`. The key, `DATA_ENCRYPTION_KEY`, is an SSM SecureString, so it is
   never in the database or its backups. Each value is stored with the id of the key that
   encrypted it (a prefix of the key's SHA-256), so a value under a rotated-out key fails loudly
   instead of decrypting to garbage.

| Data                                                       | Layer | Lands         |
| ---------------------------------------------------------- | ----- | ------------- |
| Admin password, refresh tokens                             | 2     | 3.2           |
| Admin email                                                | 3     | 3.2           |
| Two-factor secret                                          | 3     | Later         |
| Contact messages: name, email, phone and message           | 3     | Built         |
| Testimonial submitters' emails                             | 3     | Phase 5       |
| Published content (projects, posts, approved testimonials) | 1     | Public anyway |

An encrypted column cannot be searched or indexed, so the design avoids needing to. Login, for
example, loads the single admin row and compares the email after decrypting it; there is never a
second admin to look up.

**The key is part of the backup plan.** A restored dump is unreadable without
`DATA_ENCRYPTION_KEY`, so the restore drill (3.1) proves the key is recoverable as well as the
data. Losing the key loses every layer-3 value.

**A key that cannot read the stored data stops the API** (`common/stored-data-key.ts`). `migrate:run`
checks it before migrating, so a release with a wrong key ends while the old one still serves, and
the API checks it again before it listens. The check compares key ids and decrypts nothing:

| Stored values                             | Result                                                       |
| ----------------------------------------- | ------------------------------------------------------------ |
| None, or no tables yet                    | Passes: there is nothing to read                             |
| At least one names the current key        | Passes, however many others are damaged or name another key  |
| They name only other keys                 | Refused; the log gives a few key ids, never a key or a value |
| Only damaged ones that name no key        | Passes: damage is not a wrong key                            |
| The check fails or runs out of time       | Passes with a warning that the key was not checked           |
| The database cannot be reached at startup | The connection error, as without the check                   |

It reads every `text` column named `encrypted_<field>`, so a new encrypted column is covered by its
name alone. **When in doubt it passes**, on purpose: a stricter rule would let one damaged row, or
messages stored under a wrong key, keep the right key out.

**It must stay cheap, because anyone can add messages.** It reads only the first characters of each
value, starts with the smallest table (the single admin row) and stops at the first value under the
current key. Only when there is none does it look at what the values do name, from the first 1,000.
Each query is stopped after 3 seconds at startup, and after a minute in `migrate:run`.

When the stored data can no longer be read at all, see
[Deployment](Deployment.md#when-the-earlier-key-is-gone).

### 3.2 Auth

One admin account, and nothing else: no sign-up, no roles. Every write except the public contact
form and the later testimonial form needs it.

**Tables.**

| Table            | Columns                                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------------------------- |
| `admin_users`    | `id`, `encrypted_email` (lowercased first), `password_hash`, `last_login_at`, `created_at`, `updated_at`          |
| `refresh_tokens` | `id`, `admin_user_id` (FK, cascade), `family_id`, `token_hash` (unique), `expires_at`, `revoked_at`, `created_at` |

A unique index on a constant (`ux_admin_users_single_admin`) makes a second admin row impossible,
not just unused.

**Creating the admin.** `node main.js create-admin --email <address>` reads the password from
stdin (without echo, and twice, on a terminal), so it never lands in shell history or `ps`.
Passwords are at least 12 characters. It refuses if an admin already
exists; `--reset-password` replaces the hash and revokes every refresh token. There is no seeded
account and no default password anywhere.

**Passwords.** argon2id at OWASP's minimum: 19 MiB memory, 2 iterations, parallelism 1. Login with
an unknown email still verifies against a fixed dummy hash, so response time does not reveal
whether the account exists.

**Sessions.** Two session cookies, both `HttpOnly` and `Secure`, and a hint the page can read:

| Cookie         | Holds                                                 | Lifetime   | `SameSite` | `Path`      |
| -------------- | ----------------------------------------------------- | ---------- | ---------- | ----------- |
| `wf_access`    | JWT (HS256, `sub` = admin id), signed by `JWT_SECRET` | 15 minutes | `Lax`      | `/api`      |
| `wf_refresh`   | 32 random bytes; only the SHA-256 is stored           | 14 days    | `Strict`   | `/api/auth` |
| `wf_signed_in` | `1`; not `HttpOnly`, and grants nothing               | 14 days    | `Lax`      | `/`         |

`wf_refresh` is scoped to `/api/auth` rather than `/api/auth/refresh` because logout needs it too,
to revoke its family. `wf_signed_in` exists because the session cookies are invisible to a public
page; it only tells the page whether asking `/api/auth/me` is worth a request (see 3.4).

A refresh rotates: the presented token is revoked and a new one is issued in the same
`family_id`. Presenting a token that was already revoked means it was copied, so the whole family
is revoked and the admin must sign in again. Logout revokes the current family and clears all three
cookies, and so does a refused refresh, so a dead session stops being checked. A refresh that fails
for any other reason, such as the database being down, leaves them alone.

Locally the API is plain HTTP behind the dev proxy, and browsers drop `Secure` cookies there except
on `localhost`, which they treat as secure. Use `localhost`, not `127.0.0.1`.

**CSRF.** No CORS is enabled; the admin is same-origin. `SameSite` stops cross-site requests
carrying the cookies, and every state-changing route requires `Content-Type: application/json`,
which a cross-site HTML form cannot send without a preflight that will fail.

**Endpoints.**

| Method and path          | Body                  | Success                  | Failure                                     |
| ------------------------ | --------------------- | ------------------------ | ------------------------------------------- |
| `POST /api/auth/login`   | `{ email, password }` | 204, sets the cookies    | 401 `InvalidCredentials`; 429 `RateLimited` |
| `POST /api/auth/refresh` | none                  | 204, rotates the cookies | 401 `Unauthorized`, clearing them           |
| `POST /api/auth/logout`  | none                  | 204, clears the cookies  | none                                        |
| `GET /api/auth/me`       | none                  | 200 `AdminProfile`       | 401 `Unauthorized`                          |

**Guarding.** `AdminGuard` verifies `wf_access` itself through `AccessTokens`; with one cookie and
one pinned algorithm, a Passport strategy would add a dependency and nothing else. It applies at
controller level to everything under `/api/admin/*`, and `@CurrentUser()` injects the signed-in
admin's id. Public controllers
never use the guard, and admin controllers never skip it.

**Rate limits.** `@nestjs/throttler`: login 5 per minute per client IP, refresh 30 per minute, and
a global ceiling of 300 per minute. Nest must trust exactly one proxy hop (Caddy) to see the real
IP; see [Pitfalls](#pitfalls).

**Two-factor sign-in comes after cutover.** It is not in Phase 3. When it lands, the secret is a
layer-3 encrypted column, and a correct password without a valid code answers 401
`TotpRequired`.

**Time.** Token expiry, rotation, revocation and sign-in times read an injected `Clock`. Tests use
`FixedClock`; no decision calls `new Date()`. Rate windows are the throttler's own.

**Coverage.** `src/app/auth/**` at 90/90/85/90, already configured in
[`vitest.config.ts`](../apps/server/vitest.config.ts).

### 3.3 Projects API

**Contract changes in `@wayfinder/domain`.** `Project` stays the public read shape and gains
nothing that a visitor should not see. New:

- `ProjectStatus` enum: `draft`, `published`.
- `AdminProject` — `Project` plus `id`, `status`, `publishedAt`, `createdAt`, `updatedAt` (ISO
  strings).
- `CreateProjectPayload` (every editable field, `status` included, so publishing is an edit like
  any other), `UpdateProjectPayload` (all optional). In an update a missing field is left alone
  and a company or link set to `null` is removed; any other field set to `null` is a 400.
- `PROJECT_SLUG_PATTERN` and `PROJECT_TAGLINE_MAX_LENGTH`, so the admin form checks the same rules
  the API does.

**Table `projects`.** `id`, `slug` (unique, `ux_projects_slug`), `name`, `company`, `tagline`,
`kind`, `role`, `period`, `stack` (`text[]`), `body_markdown`, `live_url`, `repo_url`, `docs_url`, `featured`,
`sort_order`, `status`, `published_at`, `created_at`, `updated_at`. `kind` and `status` are
`text` with a `CHECK`, not Postgres enums, which cannot lose a value in a migration. Every field
and limit in `project.model.ts` and `content.spec.ts` carries over; for example a tagline over 160
characters is a 400. Links must be `http` or `https`, so a `javascript:` URL never reaches a page.

**Views by kind.** `/work` lists every project, and `/work/professional`, `/work/volunteer` and
`/work/personal` list one kind each, in `features/work/work-views.ts`. A project's `kind` alone
decides its view. The API and the admin form refuse those three words as a slug
(`RESERVED_PROJECT_SLUGS`), because the view's page would hide the project's.

**Endpoints.**

| Method and path                         | Who    | Returns                                                          |
| --------------------------------------- | ------ | ---------------------------------------------------------------- |
| `GET /api/projects`                     | Public | Published projects, in `sort_order`                              |
| `GET /api/projects/:slug`               | Public | One published project; a draft or a missing slug is the same 404 |
| `GET /api/admin/projects`               | Admin  | Every project, as `AdminProject`                                 |
| `GET /api/admin/projects/:id`           | Admin  | One project, draft or published; 404 for an unknown id           |
| `GET /api/admin/projects/by-slug/:slug` | Admin  | The same, by slug, for a public page's edit link                 |
| `POST /api/admin/projects`              | Admin  | 201; 409 `SlugTaken`                                             |
| `PATCH /api/admin/projects/:id`         | Admin  | 200; 409 `SlugTaken`; 404 for an unknown id                      |
| `DELETE /api/admin/projects/:id`        | Admin  | 204; 404 for an unknown id                                       |

An `:id` that is not a UUID is a 400 before the database is asked. Both lists are in `sort_order`,
then slug.

**Rules.**

- **A draft never leaves through a public endpoint.** The published filter lives in one
  repository query used by both public routes, not in each controller.
- **A published slug is a URL.** Renaming it is rejected with a 400 `SlugLocked` while the project is
  published; unpublish first, knowing old links will 404. Redirects from old slugs are not
  planned; they get built if a rename is ever needed.
- **The slug's uniqueness is the database's job.** The service checks first so the common case
  gets a clean `SlugTaken`, but the unique index is the guarantee, and a constraint violation maps
  to the same 409.
- `published_at` is set the first time a project is published and kept on later edits.

**Seed.** Today's projects arrive through a data migration, `SeedProjects1793340727145`, separate
from the one that creates the table, so every environment gets the same rows through the same
reviewed path. The server cannot import `apps/web/.../content/projects.ts` (apps never import each
other), so a one-off script generated the migration from that file, and was checked against it
field by field; the generated migration is what is committed and reviewed, and the script is not
kept. The rows are inserted as published, with parameters rather than quoted SQL. Reverting it
deletes those four slugs and nothing else. The database is the source of truth, and
`projects.ts` was deleted in 3.5.

**Rewriting published text in a migration.** `RefreshProjects1798488699579` changed rows that can
also be edited in the admin, so it could not know their previous text when it was written. Its `up`
first copies every row it will touch into `projects_before_refresh`, and its `down` puts those
copies back whole, ids and timestamps included, then drops the table. Rows it does not touch, such
as Gateway, are never read or written. Reverting also discards any edit made to a touched row after
the migration ran, so before reverting by hand, take a backup
([Deployment](Deployment.md#the-database)). Restoring a backup from before the migration leaves the
table behind, so `up` replaces a leftover copy: the restored rows are the originals.

**The earlier text can no longer be reverted to.** Once the new pages were accepted,
`DropProjectsBeforeRefresh1798509900000` dropped the copy. Its `down` makes one of the rows as they
are now, so reverting it, and then the refresh, changes no project. The only way back to the earlier
text is a database backup from before the refresh, and those expire after 30 days
([Deployment](Deployment.md#the-database)).

**Adding projects beside published ones.** `AddCompanyProjects1798669500001` adds nine projects and
moves the existing ones below them. Its `up` first copies every project's name, order and place on
the home page into `project_places_before`; its `down` puts the order and places back, and Gateway's
name only if `up` had changed it. So reverting discards any later change to a project's order or
whether it is featured, and deletes the nine with any edits made to them. Every other edit stays.

**Tests.** Every rule above is tested against real Postgres (see
[Testing](Testing.md#the-test-database)), so the unique index and the published filter are
exercised as they run in production, including two writes racing for one slug. Routes, the guard
and validation are tested through HTTP with `useTestApp()`. `src/app/projects/**` joins the
coverage `include` list.

### 3.3 Admin UI

**Routes.**

| Path                  | Shows                          |
| --------------------- | ------------------------------ |
| `/admin/login`        | Email and password             |
| `/admin`              | Redirects to `/admin/projects` |
| `/admin/projects`     | Every project, with status     |
| `/admin/projects/new` | Editor                         |
| `/admin/projects/:id` | Editor                         |
| `/admin/messages`     | Contact messages, newest first |

All are `RenderMode.Client` in `app.routes.server.ts`, listed before the `**` catch-all, never
prerendered and never in the sitemap. They carry a `noindex` meta tag, Caddy adds
`X-Robots-Tag: noindex` for `/admin/*`. `robots.txt` deliberately does not disallow `/admin`: a
crawler that may not fetch a page never sees its `noindex`, and can still index the bare URL. The admin feature is
lazy-loaded, so none of its code reaches a public page's bundle.

**Plumbing.**

- `core/api.service.ts` is the only class that calls `HttpClient`. Every method is typed from
  `@wayfinder/domain` and returns a Promise. Every write sends a JSON body, `{}` when there is
  nothing to send, because the API refuses a write that is not JSON and `HttpClient` only sets
  the type when there is a body.
- `core/api-error.interceptor.ts` is the only place HTTP errors are handled. On 401 `Unauthorized`
  it calls `/api/auth/refresh` once and retries; if that fails it forgets the signed-in admin and
  routes to `/admin/login` with a return URL. Components see a typed `ApiError`, never an `HttpErrorResponse`.
  Requests that fail together share one refresh, because the refresh token rotates on use; other
  tabs take turns under a Web Lock (`SessionRefresher`), so each presents the token the last one
  issued instead of a revoked one, which would sign the admin out everywhere. A call
  marked `REDIRECT_TO_SIGN_IN: false` (the guard's `/me`) is refreshed but not redirected.
- `core/auth/` holds a signal of the current admin, loaded from `/api/auth/me`, and an `adminGuard`
  (`CanMatch`) on the `/admin` subtree. Anything short of a confirmed session, an unreachable API
  included, goes to sign-in. `/admin/login` is its own route, listed before it. The
  guard builds the return URL from the URL it is matching; after sign-in only a path inside
  `/admin` is followed (`safeReturnUrl`), so a crafted link cannot redirect off the site.

**Editor.** A strictly typed reactive form (`FormGroup<ProjectForm>`), with the mapping to and
from the payload as pure functions in `project-form.ts`. The markdown preview uses the same
`core/markdown.ts` renderer, and Angular's `[innerHTML]` sanitising, as the public page, so the
preview cannot differ from what is published. A 400's `details.errors` show above the form; a 409
`SlugTaken` shows on the slug field. The slug field is disabled while the project is published,
saying why. Stack is one comma-separated field; an emptied link is sent as `null`, which removes
it. A create moves from the `/new` route to `/:id`, which builds a new editor, so the saved project
is handed over in navigation state rather than fetched again. A load for an id the editor has
since left is ignored.
Delete asks for a second click in the page rather than a browser `confirm()`.

**Styling** uses the site's own tokens, with no component library. The admin's form and table
classes live in `features/admin/admin.scss`, unencapsulated on the shell and the sign-in page, so
they load with the lazy admin chunk and never reach a public page's stylesheet.

Same rules as the rest of the app: standalone, signals, `OnPush`, `inject()`, inline SVG, no
`ngModel`, no browser globals outside `afterNextRender`.

### 3.4 Admin shortcuts on the public site

Signed in and browsing the public site, the admin sees where they are and can get back; signed out,
the footer offers the way in.

**Knowing who is signed in, without costing visitors anything.** After hydration, `AdminSession.restore()`
asks `/api/auth/me` only when the `wf_signed_in` cookie is present. A visitor makes no request, and
the prerendered and server-rendered HTML never changes with the session. With the hint but an expired
access token, the usual one refresh applies; if it is refused, the server clears the hint, so the
next page does not ask again.

| Piece                                                    | Shown                                                           | Where it lives                                                                 |
| -------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Signed-in bar: "Signed in as …", an Admin link, Sign out | Signed in, on public pages (the admin pages have their own bar) | `features/admin/shortcuts/signed-in-bar.ts`, `@defer`red from `App`            |
| "Edit this project" on `/work/:slug`                     | Signed in, and the database has that slug                       | `features/admin/shortcuts/edit-project-link.ts`, `@defer`red from `WorkDetail` |
| "Admin sign in" in the footer, `rel="nofollow"`          | Signed out, on public pages                                     | `App`                                                                          |

Both shortcuts are `@defer`red, so their code downloads only for a signed-in admin. The edit link
finds the project through `GET /api/admin/projects/by-slug/:slug`, because the public `Project`
carries no id. Its request is marked `REDIRECT_TO_SIGN_IN: false`: a session ending on a public
page removes the bar rather than sending the reader to sign in. A slug the database lacks gets no
link.

Signing out from the bar keeps the reader on the page. The Sign out button is shared with the
admin shell (`features/admin/sign-out-button.ts`) and reports a failure in place, leaving the admin
signed in.

### 3.5 Public pages from the API

**Render modes.** `/`, `/work`, its views and `/work/:slug` show projects, so they render per request
(`RenderMode.Server`). `/about`, `/resume`, `/community` and `/contact` are prerendered. `content/projects.ts` is gone;
`PROJECT_KIND_LABELS` moved to `shared/project-kind-labels.ts`.

**Shapes.** `GET /api/projects` returns `ProjectSummary[]`, a `Project` without `bodyMarkdown`,
because a list never shows the body. `GET /api/projects/:slug` returns the full `Project`.

**Fetching.** Route resolvers (`features/work/project-resolvers.ts`) load the data, and
`withComponentInputBinding` hands it to the page as an input. The browser calls `/api`. During
SSR, a server-only `HttpBackend` (`core/internal-api.backend.ts`) sends `/api/...` to
`API_INTERNAL_URL` (`http://api:3000/api` in Compose), so the render does not loop out through
Caddy and TLS.

- **It is a backend, not an interceptor.** Angular's HTTP transfer cache keys each response by
  the URL the app asked for. An interceptor runs before the cache and would key it by the internal
  URL, so the browser would miss and fetch again. Below the cache, the browser finds the server's
  responses and a full page load makes no API call.
- **It matches absolute same-origin URLs too.** Platform-server turns `/api/...` into
  `https://<page origin>/api/...` before the backend sees it.
- **It forwards the visitor's address as `X-Forwarded-For`**, so the API's rate limits count
  visitors rather than the web container.
- **It gives up after 5 seconds**, so a hung API turns into a 503 rather than a render that never
  finishes. The sitemap uses the same limit.
- **A failure travels with the page.** The transfer cache keeps only successful responses, so
  `loadContent` puts a 404 or an outage in `TransferState`. The browser shows what the server
  rendered instead of asking again, and cannot hydrate different content over it.

**Status codes.** Each resolver returns a `PageData<T>`: `ready`, `not-found` or `unavailable`
(`core/page-data.ts`), and sets the status through `RESPONSE_INIT` as it does.

- An unknown or draft slug answers a real 404.
- **The API unreachable answers 503 with `Retry-After: 60`, never a 404.** A 404 tells search
  engines the page is gone; a 503 tells them to come back. The page says it is unavailable and is
  `noindex`.
- **The home page degrades instead.** Without the API it answers 200 and leaves out "Selected
  work", because the rest of the page does not depend on projects.
- `/about` and `/resume` are unaffected by an API outage, and the web container's healthcheck
  fetches `/about`, so an API outage does not mark the web container unhealthy.

**Caching.** Public pages carry no `Cache-Control` header. The design proposed `max-age=60` with
`stale-while-revalidate`, but nothing shared sits in front of the site to absorb a burst, so the
header would only show the admin a stale page after an edit. Revisit if a CDN is added.

**Sitemap.** `server.ts` builds `/sitemap.xml` from `GET /api/projects` plus the static paths. If
the API is down, it answers 503 rather than a sitemap missing every project.

**Verified.** For each page, the server-rendered title, description, canonical, Open Graph tags
and JSON-LD matched the prerendered page on `main`. Lighthouse scores were the same or better,
and CI's container job checks the 404, the 503s and the seeded projects against a real stack.

### Contact messages

A visitor writes to Greg at `/contact`, and he reads the message at `/admin/messages`.

**Table `contact_messages`.** `id`, `encrypted_name`, `encrypted_email`, `encrypted_phone`
(nullable), `encrypted_message`, `is_read`, `is_archived`, `announced_at` (null until Greg has been
emailed about it, or if he handled it first), `created_at`, `updated_at`. Everything
the sender types is layer 3, so the database and its backups say only when a message came, roughly
how long it is and whether it was handled. The visitor's address is not stored.

**Endpoints.**

| Method and path                          | Who    | Returns                                                                |
| ---------------------------------------- | ------ | ---------------------------------------------------------------------- |
| `POST /api/contact-messages`             | Public | 201 with no body; 400 `ValidationFailed`; 429 `RateLimited`            |
| `GET /api/admin/contact-messages`        | Admin  | Every message, archived included, newest first, unreadable ones marked |
| `PATCH /api/admin/contact-messages/:id`  | Admin  | 200; takes `isRead` and `isArchived` only; 404 for an unknown id       |
| `DELETE /api/admin/contact-messages/:id` | Admin  | 204, and the row is gone; 404 for an unknown id                        |

**Nothing typed is ever logged.** Values are encrypted before they reach TypeORM, so a failed
query carries only ciphertext; validation messages name the field and the rule, never the value;
and the exception filter logs only 5xx errors. `contact.api.spec.ts` checks all of it.

**A message that cannot be decrypted** does not hide the others. It is answered with
`isReadable: false` and its arrival time, and none of what was typed; the admin lists it as
unreadable, and it can still be marked, archived and deleted. The API logs its id and the kind of
failure (`DecryptionFailure`), nothing else.

**If the key was changed**, the API refuses to start instead of storing messages under a key that
cannot read the others, unless the check ran out of time ([Sensitive data](#sensitive-data)).

**No response under `/api/admin` may be stored.** `configureApp` puts `Cache-Control: no-store` on
all of them, refusals included, so a browser keeps no copy of a decrypted message on disk.

**Spam.** Five messages per visitor per ten minutes, both numbers shared through
`@wayfinder/domain` so the form can say how long to wait. Refused and trapped attempts count too.
The trap is `subject`, a field inside a `hidden` element: not shown, not reachable by keyboard,
absent from the accessibility tree, and named and marked so autofill and password managers leave
it alone. A message with it filled is answered as a success and dropped.

**Greg is emailed when a message arrives**, with a count and a link and nothing the sender typed. A
timer on the host sends it, through the `contact-notice:waiting` and `contact-notice:announced`
commands; `ContactNoticesService` decides what is waiting and holds back a flood. See
[Deployment](Deployment.md#contact-notices).

**The form** is prerendered. Its button stays disabled until Angular takes over, so the browser
never submits it natively, and what was typed before then is carried into the form. Errors
appear only after the first attempt to send, because one appearing on blur would move the button
from under a tap. After a failure the form keeps what was typed.

**The admin** shows a message as plain text, with interpolation and `white-space: pre-wrap`, never
`[innerHTML]` or the Markdown renderer. The address in the `mailto:` link is encoded, because a
legal address can hold `?` and would otherwise add recipients to the reply.

**Messages are deleted 12 months after they arrive**, archived or not, and the form says so from the
same constant (`CONTACT_RETENTION_MONTHS`). `ContactMessageRetention` sweeps when the API starts and
every hour after. Each sweep compares the stored arrival time with the clock, so a restart or a
failed sweep loses nothing, and it logs only how many messages it deleted. **Any deleted message,
swept or by hand, stays in the encrypted backups** until those expire, up to 30 days later.

## Patterns to follow

### ✅ The published filter lives in one query

```ts
// projects.service.ts: both public routes go through this
private publishedQuery(): SelectQueryBuilder<ProjectEntity> {
  return this.projects.createQueryBuilder('p').where('p.status = :status', {
    status: ProjectStatus.Published,
  });
}
```

### ✅ Guard admin controllers as a whole

```ts
@Controller('admin/projects')
@UseGuards(AdminGuard)
export class AdminProjectsController {}
```

### ❌ Don't put a guard on individual admin methods

A method added later without its decorator is a public write.

### ❌ Don't return an entity from a controller

Map to the domain type. An entity carries every column, including the ones that must never leave
the server (`password_hash`, `token_hash`), and serialises `Date`s that the contract types as
strings.

### ❌ Don't store a token, only its hash

A copy of the `refresh_tokens` table, or a backup of it, must not be enough to sign in.

## Pitfalls

- **Behind Caddy, every request comes from Caddy's IP.** Without `app.set('trust proxy', 1)` the
  login rate limit counts every visitor as one client, so one attacker locks everyone out. Trust
  more than one hop and `X-Forwarded-For` can be forged to dodge the limit.
- **argon2 is a native module.** Verify that the runtime image (Alpine, arm64 on the host) loads
  it, not just the dev box: the CI container job runs `create-admin` inside the built image.
- **`Secure` cookies are dropped on `http://127.0.0.1`.** Use `http://localhost` locally.
- **A `RenderMode.Client` route listed after `**` never matches.** Admin entries go before the
  catch-all in `app.routes.server.ts`.
- **SSR with a relative `/api` URL fails in Node,** which has no origin to resolve against. That is
  what `InternalApiBackend` is for.
- **An entity or migration missing from its hand-written list** works from source and is absent
  from the image. CI migrates with `release.sh` from the built image, not from source, to catch it.

## Open questions

None. A new one goes here, and is decided by the owner before the step that needs it.

## When to update this file

- Before starting a step: its section must describe what the step will build
- A design choice changes during a step, or an open question is answered
- An endpoint, table, cookie or render mode differs from what is written here
