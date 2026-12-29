# Code Quality

## What it is

The quality bar: TypeScript strict everywhere, Nx-enforced module boundaries, a shared contract
library both apps agree on, Vitest for tests, Prettier for formatting.

The repo is itself a work sample, so the aim is twofold: a session opening it cold can tell where
a thing belongs, and a reviewer reading it cold sees deliberate choices rather than generator
leftovers.

## Key files

- [../tsconfig.base.json](../tsconfig.base.json) — the `@wayfinder/domain` path alias
- [../eslint.config.mjs](../eslint.config.mjs) — module boundaries, including the banned imports inside `libs/domain`
- [../.prettierrc](../.prettierrc) — single quotes, 2-space tabs
- [../.nvmrc](../.nvmrc) / `engines` in [../package.json](../package.json) — Node 22, kept in step with CI
- [../libs/domain/src/index.ts](../libs/domain/src/index.ts) — the invariant that governs the library

## How it works

### Final-step commands (always run before declaring work done)

```bash
npx nx run-many -t lint,test,build     # the gate
npx nx test server --coverage          # the thresholds are only checked here
npx prettier --write .                 # format
```

**`test` alone is not enough.** Vitest transpiles without typechecking, so a type error passes a
green test run and only fails in the webpack/Angular builds.

### TypeScript

- **Explicit return types on every exported function and method**, including `: void` and
  `: Promise<void>`. An inferred return type is where an accidental `any` or a widened union
  enters a contract.
- Path alias `@wayfinder/domain` → `libs/domain/src/index.ts`. Populated `paths`, not project
  references.
- `apps/server` builds with `strictNullChecks` and `noImplicitAny`; the Angular app uses the
  generator's strict template and compiler settings.

### Runtime and frameworks

- Node 22 (`.nvmrc`, `engines` pins `>=22 <23`). CI matches.
- NestJS 11, TypeORM 0.3, Postgres. `synchronize: false`, always.
- Angular 20, standalone components, signals-first, `ChangeDetectionStrategy.OnPush` everywhere,
  `inject()` over constructor injection, inline `styles:`. No `mat-icon` / icon fonts — inline SVG.

## Patterns to follow

### The shared contract

#### ✅ Anything crossing the HTTP boundary is typed in `@wayfinder/domain`

```ts
import { ApiErrorCode, type Post } from '@wayfinder/domain';
```

#### ✅ A NestJS DTO class lives in the server and `implements` the shared interface

```ts
// apps/server/src/app/posts/dto/create-post.dto.ts
export class CreatePostDto implements CreatePostPayload {
  @IsString() @MaxLength(200) title!: string;
  @IsString() bodyMarkdown!: string;
}
```

That keeps `class-validator` out of the browser bundle while still failing compilation if the two
sides disagree.

#### ❌ Don't put a decorator, or a framework import, in `libs/domain`

The eslint `bannedExternalImports` list rejects it.

#### ❌ Don't hand-duplicate a type across the two apps

That is exactly what the alias exists to prevent.

### Wire types

#### ✅ Timestamps cross the wire as ISO-8601 `string`, never `Date`

`JSON.stringify` turns a `Date` into a string anyway; typing it as `Date` on the client is a lie
the compiler then trusts.

### Errors

#### ✅ A real HTTP status with a machine-readable code

```ts
throw new ConflictException({
  code: ApiErrorCode.SlugTaken,
  message: `A post with slug "${slug}" already exists`,
});
```

#### ❌ Don't return an error inside a 200

#### ❌ Don't throw a bare `Error` from a request path

It becomes a 500 with no `code`, and the web interceptor has nothing to branch on.

#### ✅ A refusal from Express middleware keeps its status

The body parser throws its own errors, not Nest's. `ApiExceptionFilter` answers the ones marked for
the client with their status and code, so a body over 100 KB is a 413 `PayloadTooLarge` and is not
logged. Any other foreign error stays a logged 500.

### Pure logic

#### ✅ Decisions take time as a parameter

Publishing, scheduling, token expiry and rate limits all depend on "now". Services take an
injected `Clock`; pure functions take `now: Date`. No `new Date()` inside a decision.

### Code reads like a story

A reader should be able to follow a file top to bottom the way they would read prose: the names
say what is happening, the order says why, and nothing needs a comment to be understood.

- **The entry point reads as a summary.** A public method or a `main` is a short sequence of
  well-named calls; the detail lives in the functions it calls, below it.
- **One level of detail per function.** Don't mix "decide what to do" with "format the log line"
  in the same body; extract the second.
- **Extract a condition into a name** when it isn't obvious: `if (isValidationFailure(response))`,
  not `if (Array.isArray(response.message))` with a comment above it.
- **Name a magic value** as a constant: `MIGRATION_USAGE_ERROR_EXIT_CODE`, not `return 2`.
- **Early returns over nesting.** Handle the unusual case first and get out.
- **A pattern before a repeat.** Before writing similar code a second time, consider whether a
  pattern (strategy, factory, a lookup table instead of a switch, a shared helper) removes the
  repetition. Use the simplest one that does, and none where nothing repeats.

### Naming

Names are the main documentation, so they are descriptive even when that makes them long.

#### ✅ Say what the thing is or does, in the reader's words

```ts
const wasDatabaseReachable: boolean | null = null;
function readDatabaseConfig(env: EnvLookup): DatabaseConfig;
const exceptionResponse = exception.getResponse();
```

#### ❌ Don't abbreviate, and don't use placeholder names

`db`, `cfg`, `res`, `err`, `m`, `raw`, `data`, `info`, `tmp`, `fields`. Never use a one-letter
name, including loop variables and one-line arrows: `projects.map((project) => project.slug)`,
not `projects.map((p) => p.slug)`.

#### ✅ Booleans read as a question

`isPublished`, `hasPendingMigrations`, `wasDatabaseReachable`, `shouldRetry`.

#### ✅ Functions start with a verb

`readDatabaseConfig`, `toApiError`, `buildSitemap`. A function returning a boolean starts with
`is`, `has` or `can`.

#### Casing and files

- `camelCase` variables and functions, `PascalCase` types/classes/enums, `SCREAMING_SNAKE_CASE`
  for module constants.
- Files: `kebab-case.ts`; Angular files have no `.component.` infix. The entity file in every
  server feature folder is `models.ts`, entities end in `Entity`.
- DB columns are `snake_case` in SQL and `camelCase` in the entity, mapped with explicit
  `@Column({ name: 'published_at' })`. uuid primary keys, `timestamptz` only, named indexes.

### Migrations

#### ✅ Expand, then contract

A deploy migrates before it switches containers, and a failed deploy can put the previous images
back on the new schema. So every migration must leave a schema the release before it still works
with: add a column, table or index in one release, start using it, and remove the old one in a
later release. A rename is an add, a copy and, a release later, a drop.

#### ✅ Every migration has a `down` that undoes it

A failed deploy reverts the migrations it applied, with the new image. A `down` that cannot undo
its data change says so in the PR, and the pre-deploy backup is the way back.

#### ❌ Never `synchronize: true`

It changes the production schema on boot, unreviewed and with no `down`.

### Logging

Use `new Logger(Class.name)`, never `console.log`. Log on change, not per request.

### Comments

**Keep comments to an absolute minimum.** First try to make the code explain itself: a better
name, an extracted function, a named constant. A comment is left only when that is not possible,
which is almost always one of these:

- **A constraint from outside the code**, such as a library quirk, a protocol rule or a platform
  limit, where the obvious change would break something and nothing in the code shows it:
  `driver: pg, // TypeORM's require('pg') by name is invisible to the bundler`.
- **A deliberate choice that looks like a mistake**, such as returning 200 from a degraded health
  check.

A comment is one line where possible, and it says _why_, never _what_. The same rule applies to
YAML, Dockerfiles, the Caddyfile and shell scripts.

#### ✅ Doc comments on the shared contract state rules the type can't express

```ts
/** Doubles as the meta description; keep it under 160 characters. */
tagline: string;
```

A length limit, a stability promise or a unit stays. A doc comment that restates the property
name goes.

#### ❌ Don't restate the code, or describe what a well-named function does

#### ❌ Don't write a paragraph; if it takes one, simplify the code

#### ❌ Don't reference tickets, phases, PRs, or "as discussed"

The docs and the commit history are the time capsule.

#### ❌ Don't speculate about future problems

## Pitfalls

- **`npx nx run-many -t lint,test,build` is non-negotiable.** `test` cannot see a type error.
- **`libs/domain` bans `rxjs`.** Streams are an app concern, not a contract.
- **`pg` parses `timestamp without time zone` as local time.** Every timestamp column is `timestamptz`.
- **Nx caches `lint` and `test`.** If chasing a flake, `--skip-nx-cache`.
- **Don't add a dependency for one helper.**

## When to update this file

- A compiler flag, lint rule or `depConstraints` entry changes
- Prettier config changes
- A new convention becomes worth enforcing repo-wide
