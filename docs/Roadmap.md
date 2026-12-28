# Roadmap

## What it is

Phases are ordered so the site is live as early as possible: Phase 1 is deliberately
database-free, Phase 2 deploys it, and the CMS arrives underneath a site that is already public.

## Status

| Phase | Outcome                                                                                                            | State    |
| ----- | ------------------------------------------------------------------------------------------------------------------ | -------- |
| 0     | Nx workspace, `libs/domain`, lint boundaries, Prettier, CI, AGENTS.md + docs                                       | **Done** |
| 1     | **Publishable.** Public shell, Home/About/Resume/Skills, SSR + prerender, SEO, a11y. Content hardcoded in TS       | **Done** |
| 2     | **Live on AWS.** Account foundation, infrastructure as code, container, CI/CD, DNS + TLS                           | **Done** |
| 3     | Postgres + TypeORM + migrate CLI; auth + admin shell; Projects end to end                                          | **Done** |
| 4     | Blog: posts, tags, drafts/scheduling, markdown editor with preview, RSS                                            |          |
| 5     | Testimonials (submission → moderation) + contact form + email (SES)                                                |          |
| 6     | Media uploads to S3, OG image generation, Lighthouse + a11y budget, analytics                                      |          |
| 7     | **Starter.** Extract a reusable "your site on your AWS" template: one config file, a setup script, example content |          |

Deployment moved up from last to Phase 2: a repo that is public and on a résumé should point at a
live site, and a static, database-free site is the simplest thing this project will ever deploy.

## Phase 2 — Live on AWS

### Shape

```
GitHub Actions ──(OIDC, no stored keys)──► ECR ──► EC2 t4g.small (ca-central-1)
                                                   └─ Docker Compose
                                                      ├─ caddy  :80/:443, Let's Encrypt
                                                      └─ web    Angular SSR (Node 22)
DNS: underwoodstyles.ca + www ──► Elastic IP
```

- **One small Graviton (arm64) EC2 instance running Docker Compose.** Phase 2 needs only the SSR
  container, but the box is sized for what comes next: the NestJS API and Postgres join the same
  compose file in Phase 3. A managed stack (ECS + ALB + RDS) costs roughly 3–4× as much for a
  single-owner site and buys nothing yet; the containers move to it unchanged if that changes.
- **Caddy** terminates TLS and renews certificates itself. Security group opens 80 and 443 only.
- **No SSH.** Shell access and deploys go through SSM (Session Manager / Run Command), so port 22
  is never open and there is no key to lose.
- **No long-lived AWS keys anywhere.** Greg signs in as an MFA-protected IAM user, and the CLI uses `aws login` short-lived credentials; GitHub
  Actions assumes a role through OIDC, scoped to this repo's `production` environment (which accepts only `main`); the
  instance pulls from ECR through its instance role.
- **Images build in CI, not on the dev box** — on GitHub's arm64 runners, tagged by git SHA.
  Rollback is redeploying the previous SHA.
- **Infrastructure is code** (AWS CDK in TypeScript, `infra/` as an Nx project), so the AWS side
  is reviewable in the repo like everything else.
- **The blueprint is shared.** The stacks, host scripts and deploy workflow built here were
  extracted into [nuwa](https://github.com/gregunderwood/nuwa), and wayfinder now deploys through
  it, so a fix is made once for every app. `infra/` and `deploy/` keep only wayfinder's settings.
- **Rough cost:** ~US$18–22/month (instance, 20 GB gp3, public IPv4, Route 53 zone and HTTPS health check, ECR).

### Steps

| Step   | What                                                                                                                                        | Who                           |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| 2.1 ✅ | **Account foundation:** root MFA, then lock root away; budget alarm; admin IAM user with MFA; region `ca-central-1` (Canada Central)        | Greg in the console, guided   |
| 2.2 ✅ | **Local access:** AWS CLI v2 installed under `/home` (root disk is tight), `aws login`, CDK bootstrap                                       | Greg signs in; Claude scripts |
| 2.3 ✅ | **Container:** `Dockerfile.web` (multi-stage, non-root), `docker-compose.yml`, `Caddyfile` (apex + www → apex, security headers)            | Claude                        |
| 2.4 ✅ | **Infrastructure:** CDK stack — EC2 + Elastic IP + security group, instance role (SSM, ECR pull), ECR repo, GitHub OIDC role, Route 53 zone | Claude writes, Greg approves  |
| 2.5 ✅ | **Deploy pipeline:** `deploy.yml` — after CI passes on `main`: build arm64 image → ECR → SSM `compose pull && up -d` → health check         | Claude                        |
| 2.6 ✅ | **DNS + TLS cutover:** point underwoodstyles.ca at Route 53 (or add records at the registrar), Caddy issues certificates                    | Greg at the registrar         |
| 2.7 ✅ | **Verify + harden:** HTTPS, 404s, sitemap, link previews, Lighthouse; instance auto-recovery + OS auto-updates; `docs/Deployment.md`        | Claude                        |

**Done when:** `https://underwoodstyles.ca` serves the site over HTTPS, a push to `main` deploys
itself, and rolling back is one command.

### Deliberately not in Phase 2

- **S3 / CloudFront for assets.** Every asset today is in the build and served with a one-year
  cache. Uploads arrive in Phase 6 and go to S3 then.
- **A database.** Phase 3.
- **Email.** SES arrives with the contact form in Phase 5.

## Phase 3 — CMS

How each step is designed (tables, endpoints, cookies, render modes) is in [CMS.md](CMS.md);
review a step against it. Open steps are GitHub issues in the
[Phase 3 — CMS milestone](https://github.com/gregunderwood/wayfinder/milestone/1), and each closes from its PR.

### How this phase is built

- **The plumbing ships first.** The API, Postgres, the data volume and backups (3.1)
  go to production before any table exists, so the pipeline is proven while there is nothing
  to lose.
- **Then one PR per step, each deploying when it merges.** Every step is built and tested
  locally against the same containers production runs (`docker compose` with web, api,
  Postgres and Caddy), then reviewed as a PR against [CMS.md](CMS.md). Admin features stay
  unreachable in production until the step that exposes them is complete.
- **Infrastructure changes are deployed by hand** before the PR that needs them merges.

### Shape

```
caddy :443 ─┬─ /api/*  ──► api :3000 (NestJS) ──► postgres :5432
            └─ else    ──► web :4000 (Angular SSR) ──(server-side fetch)──► api
postgres data ──► EBS volume in WayfinderFoundation (retained; survives host rebuilds)
nightly pg_dump ──► S3 bucket (versioned, 30-day expiry)
secrets ──► SSM Parameter Store (SecureString), read by the host at deploy time
```

### Decisions

- **Postgres in Compose on a retained EBS volume, not RDS.** RDS would roughly double the
  monthly bill for one admin user. The data volume lives in the foundation stack, so replacing
  the host re-attaches it instead of losing it. Caddy's certificates move onto it too.
  Backups: nightly `pg_dump` to S3, plus a restore drill that is actually run before cutover.
- **Pages that show CMS data render on request; the rest stay prerendered.** CI has no
  database, so project pages (and anything listing projects) are server-rendered per request
  from the API. Visitors and crawlers still get full HTML, and an admin edit is live without a
  redeploy. Home renders per request because it lists featured projects; About and Resume stay
  prerendered.
- **Secrets never enter the repo or GitHub.** The database password and JWT signing keys are
  SSM SecureString parameters; the deploy script has the host read them into `.env`.
- **Migrations run on deploy, with rollback.** The deploy backs up, migrates with the new image
  before switching, and reverts what it applied if the release never becomes healthy. Every
  migration expands before it contracts, so the previous images can run on the new schema, and
  must pass
  `run → revert → run` in the server tests.

### Steps

| Step   | What                                                                                                                                                                                                                                      |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3.1 ✅ | **Plumbing, local and production:** Postgres and the Nest API in Compose behind Caddy's `/api`; TypeORM and the migration CLI; `/api/health` reporting the database; retained data volume, nightly dump to S3, SSM secrets, restore drill |
| 3.2 ✅ | **Auth:** `create-admin` CLI, argon2id, JWT in httpOnly cookies with refresh rotation, encrypted sensitive columns, rate-limited login; 90% coverage on auth                                                                              |
| 3.3 ✅ | **Projects, API and admin:** public read-only endpoints (published only), admin CRUD, a seed from `projects.ts`; `/admin` sign-in and a Projects editor with markdown preview, client-only and `noindex`                                  |
| 3.4 ✅ | **Admin shortcuts on the public site** ([#5](https://github.com/gregunderwood/wayfinder/issues/5)): a signed-in bar, "Edit this project" on project pages, a footer sign-in link when signed out                                          |
| 3.5 ✅ | **Public pages from the API** ([#6](https://github.com/gregunderwood/wayfinder/issues/6)): project pages server-rendered per request; sitemap built from the database                                                                     |
| 3.6 ✅ | **Cutover and button-up** ([#7](https://github.com/gregunderwood/wayfinder/issues/7)): migrations run automatically on deploy with rollback; an admin Cypress suite in CI; `docs/Deployment.md` reviewed; the "Done when" checked live    |

**Done when:** Greg can sign in at `/admin`, edit a project, and see it on the live site without
a deploy; and a deleted database can be restored from last night's backup.

### Changed while building

- **Steps were renumbered.** Production infrastructure shipped with 3.1 rather than as its own
  step, and the admin UI with the Projects API in 3.3. Because every step deployed on merge,
  the cutover's merge, migrate and create-admin already happened, so the last step became a
  button-up.
- **3.4 was added** once the admin existed: there was no way back to it from the public site.
- **The seed is a data migration** generated from `projects.ts`, separate from the schema
  migration, so reverting it removes only the seeded rows.
- **A published project's slug cannot be renamed** (`SlugLocked`), because it is a public URL.
- **The editor reads one project** from `GET /api/admin/projects/:id`, added during review,
  rather than searching the admin list.
- **`/admin` is not disallowed in `robots.txt`.** A crawler that may not fetch a page never sees
  its `noindex`; the meta tag and Caddy's `X-Robots-Tag` do the job.
- **Caddy mounts `caddy/` and deploys run `caddy reload`.** The single-file mount stayed pinned to
  the old file, so Caddyfile changes had never reached production. A reload also refuses an
  invalid config without dropping the site.
- **Lists return a `ProjectSummary`**, a project without its body, since no list shows one.
- **The home page degrades rather than answering 503** when the API is down: it drops "Selected
  work" and keeps the rest. Project pages and the sitemap answer 503.
- **No `Cache-Control` on server-rendered pages.** With no shared cache in front of the site, it
  would only show the admin stale pages after an edit.
- **The web healthcheck fetches `/about`**, a prerendered page, so an API outage does not fail it.
- **Migrations run on deploy.** They were planned as a permanent hand step; 3.6 automated them
  once each step deployed on merge. Every deploy takes a backup first, not only one that
  migrates, because a restore point costs a few kilobytes.
- **CI proves the rollback paths** by releasing a deliberately broken API image onto the compose
  stack: once with a migration that fails, and once with one that applies before the release
  fails its healthcheck.
- **The admin Cypress suite runs against the production images** behind Caddy in CI, with the
  public specs, rather than against the dev server.

### Deliberately not in Phase 3

- **Two-factor sign-in** ([#9](https://github.com/gregunderwood/wayfinder/issues/9)). Planned for after cutover; the design is in
  [CMS.md](CMS.md).
- **A staging environment** ([#10](https://github.com/gregunderwood/wayfinder/issues/10)). Today a merge to `main` goes straight to production, guarded by
  CI, container healthchecks and automatic rollback. Later: deploy every merge to a staging
  host first, then promote that same image to production with an explicit approval (a GitHub
  environment with a required reviewer, or a manual "promote" workflow). Images are already
  tagged by SHA, so promotion is a redeploy of the tested tag, not a rebuild. Worth doing before
  the starter (Phase 7) is offered to anyone else.

## Phase 7 — Starter

The Phase 2 stack (a site on the owner's own AWS account, with no stored keys, self-healing, alerts,
rollback and cdk-nag in CI) is useful beyond this site. `starter/aws-site` is a snapshot of it at
the end of Phase 2. It is scheduled after Phase 3 because a site plus a CMS is what someone would
pay for; a bare site competes with free tiers on Vercel, Netlify and Amplify.

### Steps

| Step | What                                                                                                                                                                                                                                                                   |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7.1  | **One config file** (`site.config.json`): domain, AWS account and region, repo, budget, instance size. Infra, both workflows, Angular `allowedHosts` and the SEO config read it; today the domain alone is set in five places.                                         |
| 7.2  | **`npm run setup`**: asks for the domain and AWS profile; discovers the account ID and the repo's OIDC subject; bootstraps CDK in both regions; deploys; creates the GitHub `production` environment and variable; subscribes the alert email; prints the nameservers. |
| 7.3  | **Example content** in place of Greg's; mark the repo as a GitHub template.                                                                                                                                                                                            |
| 7.4  | **Docs for what AWS will not automate:** account creation, root MFA, registrar nameservers.                                                                                                                                                                            |

**Structure:** the starter becomes the upstream and underwoodstyles.ca a fork of it, so fixes flow
from starter to site and nothing personal leaks the other way. Decide before Phase 3 adds much to
`main`, or the split gets harder.

### Business models (to test, not decided)

| Model                                      | Notes                                                                                 |
| ------------------------------------------ | ------------------------------------------------------------------------------------- |
| One-time boilerplate license, US$99–299    | Most likely first step; low support load                                              |
| Open core: free starter, paid CMS "Pro"    | Keeps the portfolio value of a public repo; pairs with the license                    |
| Done-for-you setup in the client's account | US$500–1,500 per setup; revenue now, and shows what to productize                     |
| Customer-owned plus paid support/updates   | US$10–20/month recurring without hosting other people's sites                         |
| Managed hosting subscription               | Least attractive solo: on call for others' uptime, and competing with Vercel on price |

The repo stays open source while Greg is job hunting; a public, well-built repo is worth more
than early sales.

## Open questions

- **DNS:** underwoodstyles.ca is registered at **Namecheap**; the plan is a Route 53 hosted zone with
  Namecheap pointed at its nameservers (step 2.6).
- **Sign In Solutions end date and title.** The résumé shows "Feb 2019 – 2026" and "Senior
  Full-Stack Software Engineer" — both to confirm in `apps/web/src/app/content/experience.ts`.
  Gateway's period ("2025") is also a placeholder, now edited in `/admin`.
- **GitHub and LinkedIn links**, and an Open Graph share image (Phase 6).

## When to update this file

- A phase starts or finishes
- An open question is answered
