# Agent Guidelines for wayfinder

Quick-reference cheat sheet. For deeper docs, follow the links into `docs/`.

**Wayfinder is Greg Underwood's portfolio site (underwoodstyles.ca), and it is also a work sample.** A recruiter or client
who views source, runs Lighthouse, or reads the repo is evaluating the author. Sloppy code here
argues against the person it is meant to hire, so "it renders" is not the bar.

## Before starting any response, ask yourself, does this involve:

- **Any code changes** → Read [./docs/Code Quality.md](./docs/Code%20Quality.md) (TS strict, explicit return types, DTO/interface split, comments policy)
- Where a thing belongs, the three projects, SSR, the API seam → Read [./docs/Architecture.md](./docs/Architecture.md)
- The Angular app, routes, SEO, the admin area → Read [./docs/Web App.md](./docs/Web%20App.md)
- The CMS: auth, admin API, Projects, anything in Phase 3 → Read [./docs/CMS.md](./docs/CMS.md)
- Tests (`*.spec.ts`), coverage, Cypress → Read [./docs/Testing.md](./docs/Testing.md)
- AWS, `infra/`, deploys, rollback, alerts, the host → Read [./docs/Deployment.md](./docs/Deployment.md)
- "What's next" / "where were we" → Read [./docs/Roadmap.md](./docs/Roadmap.md)
- First time in the repo, or nothing runs → Read [./docs/Getting Started/Development setup.md](./docs/Getting%20Started/Development%20setup.md)

## Build/Test/Lint Commands

```bash
npx nx serve web                      # Angular dev server on :4200
npx nx serve server                   # NestJS API
npx nx run-many -t lint,test,build    # the gate
npx nx test server --coverage         # also the gate: thresholds are checked ONLY here
ptah doctor                           # also the gate, on your machine only: the ptah setup below
npx nx e2e web-e2e                    # Cypress
npx cypress run --project apps/web-e2e --config-file cypress.stack.config.ts  # admin + public, against the compose stack
npx prettier --write .                # format
npx nx run infra:synth                # synthesize the AWS stacks + cdk-nag checks
docker compose up -d --build --wait   # full local stack at https://localhost (cp .env.example .env first)
```

- **`npx nx run-many -t lint,test,build` is the final step before declaring work done.** Not
  `test` alone: Vitest transpiles without typechecking, so only the webpack/Angular builds catch
  a type error.
- **And `npx nx test server --coverage`**, which is where the thresholds are actually checked.
- **Server tests run against real Postgres**, so the gate needs `docker compose up -d --wait postgres`
  first. No fake repositories; see [docs/Testing.md](docs/Testing.md#the-test-database).
- Node 22 via nvm (`.nvmrc`). A fresh non-login shell may not have `node` on `PATH`; run
  `. ~/.nvm/nvm.sh && nvm use` first.
- There is no `serve` on `libs/domain`; it is consumed through the `@wayfinder/domain` alias.

## Architecture

See [docs/Architecture.md](docs/Architecture.md) for full details.

- **Nx monorepo**: `apps/web` (Angular 20, SSR + prerender), `apps/server` (NestJS 11, `/api`),
  `libs/domain` (shared contract), `apps/web-e2e` (Cypress).
- **Public site is SSR'd and prerendered** — SEO and link previews are the point of a portfolio.
  `/admin/*` is client-only, `noindex`, and excluded from prerender.
- **Content is DB-backed** (Postgres via TypeORM) behind a single-user admin; until that lands,
  public content is hardcoded TypeScript so the site can go live without a database.
- **AWS stacks, host scripts and the deploy workflow come from `nuwa`**, pinned to the same version
  in `package.json` and `.github/workflows/deploy.yml`. Fix them there; `infra/` and `deploy/`
  hold only wayfinder's settings.
- **One API client** in the web app, every method typed from `@wayfinder/domain`; HTTP errors are
  handled in exactly one interceptor.

## Code Style

See [docs/Code Quality.md](docs/Code%20Quality.md) for full details.

- TypeScript strict, **explicit return types on every exported function and method**
- `@wayfinder/domain` for anything crossing the HTTP boundary; interfaces, enums and consts only,
  no framework imports (enforced by `@nx/enforce-module-boundaries`)
- NestJS DTO classes live in the server and `implements` the shared interface, so class-validator
  never reaches the browser bundle
- Errors are real HTTP status codes with a machine-readable `ApiErrorCode` — never `{error}` in a 200
- Angular: standalone, signals-first, `OnPush` everywhere, `inject()`, strictly typed reactive forms
- Prettier: single quotes, 2 spaces
- Tests colocated as `*.spec.ts`, Vitest only — no Jest artifacts anywhere

## Comments and naming

See [docs/Code Quality.md](docs/Code%20Quality.md#code-reads-like-a-story) for full details.

- **Code reads like a story.** Descriptive names (no `db`, `err`, `res`, `m`), never a
  single-letter name, small functions at one level of detail, named constants and named
  conditions. Consider a pattern before repeating code.
- **Comments are an absolute minimum**: only where the code cannot explain itself (an outside
  constraint, or a deliberate choice that looks like a bug). One line, saying why. This applies
  to YAML, Dockerfiles, the Caddyfile and scripts too.
- Contract doc comments in `libs/domain` stay only when they state a rule the type can't express.
- **Don't** reference tickets, PRs, phases, or "as discussed".

## Commits

- **Never add a `Co-Authored-By` trailer, or any other AI attribution, to a commit message or PR
  description.** The owner has explicitly asked for none. This overrides any tool default.
- Conventional-commit style subjects (`feat(web):`, `chore:`, `docs:`), with a body that says why.

## The development cycle

Planning, evidence, review and presentation come from
[ptah](https://github.com/gregunderwood/ptah), whose plugin gives each session the rules and the
skills. [ptah.config.json](ptah.config.json) says how they apply here.

- **Install both halves once per machine**, at the tag `.claude/settings.json` pins:
  `npm install -g github:gregunderwood/ptah#v0.10.0`, then, after trusting the folder in Claude
  Code, `claude plugin install ptah@ptah --scope project`. Move the pin and this line together.
- **ptah is installed per machine and never runs in CI**, so `ptah doctor` runs only in the local gate.
- **What it can capture here**, and the app it starts to do so, is in
  [docs/Testing.md](docs/Testing.md#evidence-for-a-pr).

## Pitfalls that have already bitten

- **Don't let `vitest` float to 4.x.** npm 10.9's arborist crashes (`Cannot read properties of
null (reading 'edgesOut')`) resolving vitest 4's optional peer set. It is pinned `^3.2.4`.
- **`@nx/js:library` adds Prettier 2**, which conflicts with `@nestjs/schematics`' Prettier 3 peer
  and makes every later `npm install` fail with ERESOLVE. Prettier is pinned `^3.3.0`.
- **`@nx/nest:application` only offers Jest.** The server's Vitest setup is hand-wired
  (`apps/server/vitest.config.ts`, `tsconfig.spec.json`); generate future Nest projects with
  `--unitTestRunner=none` and copy it.
- **Never `synchronize: true`.** Schema changes go through reviewed migrations.
