import type { MigrationInterface, QueryRunner } from 'typeorm';

const DROPPED_SLUG = 'lvcc';

const CURRENT_PROJECTS = [
  {
    slug: 'tempestas',
    name: 'Tempestas',
    tagline:
      'A greenhouse control system that watches the air, built to run the lights, fans and heat on the assumption that something will fail.',
    kind: 'personal',
    role: 'Sole developer',
    period: '2026 – present',
    stack: [
      'NestJS',
      'Angular 20',
      'PostgreSQL',
      'MQTT',
      'Python',
      'MicroPython',
      'Raspberry Pi',
      'socket.io',
    ],
    repoUrl: 'https://github.com/gregunderwood/tempestas',
    featured: true,
    sortOrder: 2,
    bodyMarkdown: `A greenhouse can lose its crop in one cold night. Tempestas watches the temperature, humidity and
CO₂, and is built to switch the grow lights, the exhaust fans and a propane CO₂ generator that
doubles as the night heater. Everything shows on a web page I can open on my phone. When a sensor
goes quiet, a warning stays on every page until it is dealt with.

The decisions are made by small computers in the greenhouse, not by somebody else's cloud. It
replaces three years of accumulated fixes on a single Raspberry Pi.

## What it does

- **Runs each space by its own rules.** A **zone** is one body of air. A sensor at one end of the
  greenhouse can decide what a fan at the other end does.
- **Grows without new code.** Another box of sensors or relays is added as data. It is ignored
  until I approve it, so a stray gadget on the network cannot start a burner.
- **Shows what happened.** Reports cover how hard the equipment worked, how long each zone stayed in
  range, and which boxes went quiet.
- **Lets people look without touching.** A separate, invitation-only website shows a greenhouse to
  the people I choose, and refuses every request that could change something.

## Engineering for something that can burn

A bug here is not a broken page. It is a lost crop or a fire.

- **Old commands cannot come back.** A command is never stored for later, so a box that reconnects
  is not handed an old "burner on".
- **"Unknown" is an answer.** When a box drops off the network, its equipment shows as *unknown*,
  not *off*. A missing CO₂ reading is never treated as zero, which would keep the burner running.
- **Every relay has a safe position.** A box that loses its controller goes there by itself after a
  set time. "Off" is not always the safe one: a heater that guards against frost can be set to
  fail on.
- **The hardware has the last word.** The database records a switch only after the box
  confirms it. The old system logged a failure and carried on, so the page could show a heater running when
  it was not.

## Where it stands

As of December 2026 the growing season is over, and I am setting the greenhouse up again from
scratch, box by box, the way a new user would. For now Tempestas reads the greenhouse and does not
switch anything in it. A second controller that can take over from the first is designed, but not
finished.

## How it is built

An Nx monorepo: a NestJS API on PostgreSQL, an Angular dashboard with live updates over socket.io,
and a shared library of types. Each Raspberry Pi runs a small Python agent, a Pico W runs a
MicroPython one, and they talk to the API over MQTT. A simulator models the air responding to the
burner and the fans, so the whole system can be developed with no greenhouse attached. The website
for invited people runs on [nuwa](/work/nuwa).

The source is public. You can read it, change it and run your own greenhouses on it for free, but
it is source available rather than open source: the Business Source License 1.1 limits selling
Tempestas itself.`,
  },
  {
    slug: 'nuwa',
    name: 'nuwa',
    tagline:
      'Puts a web app online on its own small AWS server, with backups, alerts and releases that undo themselves when something breaks.',
    kind: 'personal',
    role: 'Sole developer',
    period: '2026 – present',
    stack: [
      'AWS CDK',
      'TypeScript',
      'Bash',
      'Docker',
      'GitHub Actions',
      'Caddy',
      'PostgreSQL',
    ],
    repoUrl: 'https://github.com/gregunderwood/nuwa',
    featured: true,
    sortOrder: 3,
    bodyMarkdown: `An app that works on a laptop still has a long way to go before anyone else can use it. It needs a
server, a domain, a secure connection, backups, and a plan for the day an update goes wrong. nuwa
is one blueprint for all of that, so I solve it once instead of once per app.

It is named for the goddess who shaped new beings from clay and mended the sky: it brings a new app
into the world, and repairs it when a release breaks.

## What an app gets

- **Its own server, data and backups**, never shared with another app.
- **A backup every night, and one before every release.**
- **Releases that undo themselves.** A new version has to report that it is healthy. If it does not,
  the previous version goes back and the database changes are reversed. Anything that could not be
  undone is named in the log.
- **Someone watching.** AWS checks the site from outside every 30 seconds. I am alerted when the
  site is down, when a nightly backup fails, or when the month's spending nears its limit.
- **Few ways in.** Only the web ports are open. There is no remote login port, and no AWS key is
  stored in GitHub.
- **A say in when.** An app can release every change as it is merged, or hold each version until its
  owner asks for it.

## How it is built

AWS CDK constructs in TypeScript describe the server and everything around it. Shell scripts on the
server run each release, and a shared GitHub Actions workflow builds the Docker images and sends
them there. An app starts from a set of template files and pins one version of nuwa.

I extracted it from the way this site is deployed. Every change to nuwa is tested by releasing a toy
app, breaking it, and checking that it rolls back and that its backup restores.

## Where it stands

nuwa is young. It is below version 1.0, so what an app relies on can still change. It runs the
website that shows [Tempestas](/work/tempestas) to invited people. It is meant for small apps: one
server each, so replacing that server means a short outage. It is open source under the MIT
license.`,
  },
  {
    slug: 'ptah',
    name: 'ptah',
    tagline:
      'How I build software, turned into tools: plan the proof first, review in rounds, and show each change working before it is merged.',
    kind: 'personal',
    role: 'Sole developer',
    period: '2026 – present',
    stack: ['Claude Code', 'Node.js', 'Playwright', 'FFmpeg', 'AWS', 'Bash'],
    repoUrl: 'https://github.com/gregunderwood/ptah',
    featured: true,
    sortOrder: 4,
    bodyMarkdown: `When someone builds software for you, how do you know it works? With ptah, a change that affects
what an app does comes with evidence: pictures of the page before and after, a short video of the
feature being used, or a test that failed before the fix and passes after it.

I decide what that evidence will be before the work starts. That way the proof is part of the job
rather than something to find afterwards.

I build with AI coding agents, which makes this matter more. ptah, named for the patron god of
craftsmen and builders, gives them the same rules and the same steps in every project.

## What a change goes through

1. **An issue** says what is wanted, why, and how we will know it is done.
2. **A plan** lists the evidence the finished change must show.
3. **The work** is done on its own branch.
4. **The evidence** is captured and posted with the change. Anything missing is named, with the
   reason.
5. **Review** is done by someone other than the author, usually another AI agent. Findings are rated
   by how serious they are, and there are at most three rounds.
6. **A short presentation** explains the result to people who do not read code.
7. **I decide** whether it goes in.

## Rules that hold

Some rules are too important to rely on an agent remembering them. ptah checks each command before
it runs, and refuses one that merges a change or pushes straight to the main branch. Another check
stops a project from keeping its own copy of the process, so an improvement reaches all of them.

## How it is built

A Claude Code plugin carries the rules and the steps. A Node.js command-line tool captures the
evidence: it runs the app as it was and as it is now, drives a real browser, records terminal
sessions, and builds the narrated presentation. Each project describes itself in one small config
file.

## Where it stands

ptah is built for how I work: GitHub, Claude Code, and AWS to hold the pictures and videos. It is
below version 1.0. [Tempestas](/work/tempestas), [nuwa](/work/nuwa) and ptah itself are built with
it. The source is public under the Business Source License 1.1, which makes it source available
rather than open source.`,
  },
  {
    slug: 'wayfinder',
    name: 'Wayfinder',
    tagline:
      'This site: a portfolio I can edit without a developer’s tools, built in the open as a sample of how I work.',
    kind: 'personal',
    role: 'Sole developer',
    period: '2026 – present',
    stack: [
      'Angular 20 (SSR)',
      'NestJS',
      'PostgreSQL',
      'Nx',
      'Vitest',
      'Docker',
      'AWS',
    ],
    repoUrl: 'https://github.com/gregunderwood/wayfinder',
    featured: false,
    sortOrder: 5,
    bodyMarkdown: `The site you are reading. It is here to tell you what I do, and to show it too: the code is public,
so anyone deciding whether to work with me can look at how it is made.

## What it does

- **I edit the projects myself, in the browser.** A private admin area has an editor with a preview.
  A saved change is live straight away, with nothing to rebuild.
- **Pages arrive complete.** They are put together on the server, so search engines and link previews
  see the whole page.
- **Drafts stay private.** Only published projects are ever sent to a visitor.
- **A bad update undoes itself.** Every release backs up the database first. If the new version does
  not come up healthy, the old one is put back.

## Built with AI agents, held to a human bar

Wayfinder is built the way I now build everything: AI coding agents do much of the typing, and
the repository is set up so they do it well. An \`AGENTS.md\` routes each kind of change to the
document that governs it; lint rules make the architecture impossible to violate quietly; and
nothing is done until lint, tests and production builds all pass.

## How it is built

An Nx monorepo: an Angular front end rendered on the server, a NestJS API on PostgreSQL, and a
shared library of types that keeps the two in agreement. It runs in Docker containers on one small
AWS server. The tests run against a real database, and every pull request rehearses a failed
release, with a version broken on purpose, to prove that it rolls back.

## What is next

A blog with scheduled publishing, then testimonials that I approve before they appear.`,
  },
];

const TOUCHED_SLUGS = [
  DROPPED_SLUG,
  ...CURRENT_PROJECTS.map((project) => project.slug),
];

const PROJECT_COLUMNS = `id, slug, name, tagline, kind, role, period, stack, body_markdown,
  live_url, repo_url, docs_url, featured, sort_order, status, published_at, created_at, updated_at`;

export class RefreshProjects1798488699579 implements MigrationInterface {
  name = 'RefreshProjects1798488699579';

  async up(queryRunner: QueryRunner): Promise<void> {
    // The previous release still serves during a migration, so an admin could save between the copy and the update.
    await queryRunner.query('LOCK TABLE projects IN SHARE ROW EXCLUSIVE MODE');
    await refuseIfAnotherRunAppliedThis(queryRunner, this.name);
    await dropCopyLeftByARestoredBackup(queryRunner);
    await keepProjectsAsTheyAre(queryRunner);
    await unpublishDroppedProject(queryRunner);
    for (const project of CURRENT_PROJECTS) {
      await publishProject(queryRunner, project);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM projects
       WHERE slug = ANY($1) OR id IN (SELECT id FROM projects_before_refresh)`,
      [TOUCHED_SLUGS],
    );
    await queryRunner.query(
      `INSERT INTO projects (${PROJECT_COLUMNS})
       SELECT ${PROJECT_COLUMNS} FROM projects_before_refresh`,
    );
    await queryRunner.query('DROP TABLE projects_before_refresh');
  }
}

// A run that waited for the lock would otherwise replace the only copy of the earlier rows with the refreshed ones.
async function refuseIfAnotherRunAppliedThis(
  queryRunner: QueryRunner,
  migrationName: string,
): Promise<void> {
  const appliedRecords: unknown[] = await queryRunner.query(
    'SELECT name FROM migrations WHERE name = $1',
    [migrationName],
  );
  if (appliedRecords.length > 0) {
    throw new Error(`${migrationName} was already applied by another run`);
  }
}

// pg_restore --clean drops only what the backup holds, so restoring an older one keeps this table.
async function dropCopyLeftByARestoredBackup(
  queryRunner: QueryRunner,
): Promise<void> {
  await queryRunner.query('DROP TABLE IF EXISTS projects_before_refresh');
}

export async function keepProjectsAsTheyAre(
  queryRunner: QueryRunner,
): Promise<void> {
  await queryRunner.query(
    'CREATE TABLE projects_before_refresh (LIKE projects)',
  );
  await queryRunner.query(
    `INSERT INTO projects_before_refresh (${PROJECT_COLUMNS})
     SELECT ${PROJECT_COLUMNS} FROM projects WHERE slug = ANY($1)`,
    [TOUCHED_SLUGS],
  );
}

async function unpublishDroppedProject(
  queryRunner: QueryRunner,
): Promise<void> {
  await queryRunner.query(
    "UPDATE projects SET status = 'draft', updated_at = now() WHERE slug = $1",
    [DROPPED_SLUG],
  );
}

async function publishProject(
  queryRunner: QueryRunner,
  project: (typeof CURRENT_PROJECTS)[number],
): Promise<void> {
  await queryRunner.query(
    `INSERT INTO projects (slug, name, tagline, kind, role, period, stack, body_markdown,
       repo_url, featured, sort_order, status, published_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'published', now())
     ON CONFLICT (slug) DO UPDATE SET
       name = excluded.name,
       tagline = excluded.tagline,
       kind = excluded.kind,
       role = excluded.role,
       period = excluded.period,
       stack = excluded.stack,
       body_markdown = excluded.body_markdown,
       repo_url = excluded.repo_url,
       featured = excluded.featured,
       sort_order = excluded.sort_order,
       status = excluded.status,
       published_at = coalesce(projects.published_at, excluded.published_at),
       updated_at = now()`,
    [
      project.slug,
      project.name,
      project.tagline,
      project.kind,
      project.role,
      project.period,
      project.stack,
      project.bodyMarkdown,
      project.repoUrl,
      project.featured,
      project.sortOrder,
    ],
  );
}
