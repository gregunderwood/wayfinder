import type { MigrationInterface, QueryRunner } from 'typeorm';

const SIGN_IN_SOLUTIONS = 'Sign In Solutions';
const BMC_AND_PARTNERPEDIA = 'BMC Software and Partnerpedia';
const OFFICEPOOLS = 'Officepools';
const XOMO_DIGITAL = 'Xomo Digital';
const RESILIENCE_SOFTWARE = 'Resilience Software';

const GATEWAY_SLUG = 'gateway';
const GATEWAY_NAME_WITH_COMPANY = 'Sign in Solutions - Authentication Gateway';
const GATEWAY_NAME = 'Authentication Gateway';
const GATEWAY_SORT_ORDER = 15;

const NO_LONGER_FEATURED_SLUGS = [GATEWAY_SLUG, 'nuwa', 'ptah'];
const ROOM_FOR_COMPANY_PROJECTS = 100;

const COMPANY_PROJECTS = [
  {
    slug: 'access-control',
    name: 'Access Control Integrations',
    company: SIGN_IN_SOLUTIONS,
    tagline:
      'One interface to many door-access systems, so a badge swipe at the door becomes a sign-in in the visitor system.',
    role: 'Senior engineer on the team',
    period: '2026',
    stack: [],
    featured: true,
    sortOrder: 10,
    bodyMarkdown: `Many buildings already know who is coming and going. Every card swipe or badge tap at a door is
recorded by an access control system. We connected those systems to our visitor management platform,
so that a swipe could appear there as a sign-in or a sign-out and set off everything that normally
follows one.

## The problem

Access control systems are alike in what they model, but their APIs differ in many ways. Building
each integration from scratch would mean solving the same problem again for every vendor.

## What the team built

The work started in early 2025, and I joined the team in 2026.

- **One model for all of them.** It is a separate service built around what the systems have in
  common, so that every product in the company could use it, not only the enterprise one. The
  products talk to that service, not to each vendor.
- **Several vendors behind it**, including LenelS2 OnGuard, Genetec, C•CURE and Paxton.
- **A faster way to add the next one.** The first integrations were mapped by hand. I added C•CURE,
  doing much of the work with AI tools, and used it to work out how to automate the job. Paxton then
  followed the same template. My last work there was on an AI pipeline that studies a new vendor’s
  API and maps ours onto it.`,
  },
  {
    slug: 'angular-migration',
    name: 'AngularJS to Angular Migration',
    company: SIGN_IN_SOLUTIONS,
    tagline:
      'Moving a live admin application of over a dozen parts from AngularJS to Angular, while customers kept using it.',
    role: 'Started it; architect and lead developer',
    period: '2019 – 2026',
    stack: ['Angular', 'AngularJS', 'TypeScript', 'Nx', 'webpack', 'OAuth 2.0'],
    featured: true,
    sortOrder: 20,
    bodyMarkdown: `The admin site was where customers ran their visitor management every day. It was made up of more
than a dozen smaller applications. Two of them were very large: the guestbook, where staff view and
manage sign-ins, and the section for setting up locations and devices.

All of it was built on AngularJS, a framework heading for its end of life, and it was still growing.
It was too big to rewrite in one go, and it could not be switched off while we tried.

## The approach

I started the migration. Planning began when I joined in 2019, and the work itself got going around
2020. I compared the ways forward, proved one with a working prototype, and planned the work so a
small number of developers could do it alongside new features.

- **Two frameworks, one application.** Some pages ran old and new code side by side. Others moved
  over whole. The aim was that customers would not notice which was which.
- **One sign-in.** Both applications shared the same authentication and tokens, so moving between
  them never meant signing in again. This was some of the hardest work in the project.
- **Better tools along the way.** The build moved from Grunt to webpack, and the code into an Nx
  monorepo that could hold several applications.
- **New features went in on the new side.** The first was the editor for Sparks, our workflow
  builder, which needed a design for deeply nested forms that change as you fill them in.

## Where it ended up

About 90% of the application was on Angular when I left. The guestbook and the locations section, the
biggest and most used parts, had moved about two years before that. I designed the foundations of the
migration and guided it through most of the move.

I am a full-stack developer, and this is the main project that led me to focus on the front end.`,
  },
  {
    slug: 'service-messaging',
    name: 'Messaging Between Products',
    company: SIGN_IN_SOLUTIONS,
    tagline:
      'An event system that lets separate products share visitor data, first built to link two of them and since used by many more.',
    role: 'Developer of the receiving side',
    period: '2024 – 2026',
    stack: ['AWS SNS', 'AWS SQS'],
    featured: false,
    sortOrder: 30,
    bodyMarkdown: `Sign In Solutions brought together products that had been built by different companies, and they needed
a way to share data. The first case was between two visitor management products. A sign-in recorded in
Sign In App, made for smaller sites, had to reach Sign In Enterprise, made for large organizations.

In 2024 we built the first prototypes of a protocol for this. I wrote the receiving side.

## How it works

- **Publish and subscribe.** One application publishes its events to an AWS SNS topic. Another
  subscribes with an SQS queue, and works through the events when it is ready.
- **Mapping.** An event describes visitors and other records the way the sending system sees them. I
  built a mapping layer that matches them to the receiving system’s own records.
- **Handlers.** Behind the mapping, handlers act on each event, with the queuing and redundancy needed
  to make sure events get through.

## What it became

It started as a way to move data between two systems. It has been expanded ever since, and many of the
company’s other systems now use it.`,
  },
  {
    slug: 'bmc-marketplace',
    name: 'BMC Marketplace',
    company: BMC_AND_PARTNERPEDIA,
    tagline:
      'Rebuilding BMC’s software storefront from the inside, on a budget meant for maintenance.',
    role: 'Lead developer',
    period: '2014 – 2019',
    stack: [
      'Angular 6',
      'TypeScript',
      'Ruby on Rails',
      'MySQL',
      'Redis',
      'Memcached',
      'JWT',
    ],
    featured: true,
    sortOrder: 40,
    bodyMarkdown: `The BMC Marketplace was where BMC offered its software, integrations and products. When I took it
over in late 2014 it was fast and looked great. Underneath, it was hard to change: a custom
front-end framework and a back end split into more services than it needed meant that a small edit
in one place could break something in another.

There was budget for small features and maintenance, not for a rewrite. So a team of two to three
developers and I did it in steps, while looking after the older marketplaces as well.

- **First, take things away.** We removed the custom framework, then folded the separate services
  back together.
- **Then rebuild.** We rewrote the Rails API, with JWT for authentication, and delivered the
  storefront and the admin area as one modular Angular 6 application.
- **Keep it fast.** Pages were rendered ahead of time, and each part of the application loaded only
  when it was needed.

It grew out of the [partner marketplaces](/work/partner-marketplaces) I was already working on.`,
  },
  {
    slug: 'partner-marketplaces',
    name: 'Partner Marketplaces',
    company: BMC_AND_PARTNERPEDIA,
    tagline:
      'Online marketplaces for VMware, Cisco, Avaya and Citrix, all grown from one Ruby on Rails codebase.',
    role: 'Developer, then lead developer',
    period: '2013 – 2018',
    stack: [
      'Ruby on Rails',
      'MySQL',
      'Backbone.js',
      'AngularJS',
      'Solr',
      'Sphinx',
    ],
    featured: false,
    sortOrder: 50,
    bodyMarkdown: `Partnerpedia built marketplaces that large technology companies ran under their own names. I joined
in 2013, six months before BMC Software bought the company, and grew into the lead developer.

All four started from the same Rails application, but each had been copied and heavily customized
for its owner:

- **VMware:** search built on Solr, and data pulled in from Salesforce.
- **Cisco:** Cisco’s own single sign-on, and an API that let Cisco manage the marketplace from its
  own software.
- **Avaya:** a classic Rails application, kept simple.
- **Citrix:** much of it moved into a single-page application with Backbone.js.

The job was to keep four versions of one product healthy while each customer pulled in a different
direction. The marketplaces were retired between 2016 and 2018. What we learned went into the
[BMC Marketplace](/work/bmc-marketplace).`,
  },
  {
    slug: 'officepools',
    name: 'Officepools',
    company: OFFICEPOOLS,
    tagline:
      'Keeping a busy hockey-pool site fast through the season, with live stats and standings.',
    role: 'Contract developer',
    period: '2010 – 2011',
    stack: ['Django', 'Python', 'PostgreSQL', 'jQuery'],
    featured: false,
    sortOrder: 60,
    bodyMarkdown: `Officepools runs hockey pools online. Its traffic follows the NHL season, so the site is busiest
exactly when people care most about the numbers being right.

I was brought in to get it ready for the season, and stayed through it.

- **Live results.** I worked on how stats were reported and shown, and on calculating pool standings
  from many different factors.
- **Performance, features and fixes** while the site was under its heaviest use.
- **Two sister sites**, including a simpler pool that ran a charity lottery for Sport Chek, Sportmart
  and related stores.`,
  },
  {
    slug: 'vancouver-2010-event-guide',
    name: 'Vancouver 2010 Olympic Event Guide',
    company: XOMO_DIGITAL,
    tagline:
      'The BlackBerry version of the official mobile guide to the Vancouver 2010 Olympic Games.',
    role: 'Designer and developer of the BlackBerry version',
    period: '2009 – 2010',
    stack: ['Java', 'BlackBerry'],
    featured: false,
    sortOrder: 70,
    bodyMarkdown: `Xomo Digital made the official mobile guide to the Vancouver 2010 Olympic Games. I designed and
built the version for BlackBerry.

- **It knew where and when you were**, and showed the schedule to match.
- **It worked on very different phones:** touchscreens, trackballs and trackpads, in many screen
  sizes and shapes.
- **It could update itself**, both the schedule and the application.

Xomo later reported [more than a million downloads](https://www.prnewswire.com/news-releases/xomo-achieves-an-industry-first-with-the-official-2011-sxsw-mobile-app-117585468.html)
of the Games app, and a Canadian New Media Award for it.`,
  },
  {
    slug: 't-res',
    name: 'T-Res',
    company: RESILIENCE_SOFTWARE,
    tagline:
      'Activity tracking for medical residents and physicians, on the web and on the handhelds they carried.',
    role: 'Software developer; project manager for the BlackBerry version',
    period: '2005 – 2009',
    stack: [
      'C#',
      'ASP.NET',
      'SQL Server',
      'Palm OS',
      'Pocket PC',
      'BlackBerry',
    ],
    featured: false,
    sortOrder: 80,
    bodyMarkdown: `Doctors in training have to record what they do. T-Res, by Resilience Software, let residents,
students and physicians log their work on a website or a handheld, using forms each group could
design for itself. Universities in Canada and abroad used it.

- **Two-way sync.** Handhelds could only send data to the server. I brought over the sync protocol
  from our [surgical case log](/work/surgical-case-log), so both products could also share the same
  desktop software.
- **The BlackBerry version.** I designed it and managed the project.
- **The older handhelds.** On Palm I added password protection and made very long lists sort
  quickly, and I maintained the Pocket PC application.`,
  },
  {
    slug: 'surgical-case-log',
    name: 'Surgical Case Log',
    company: RESILIENCE_SOFTWARE,
    tagline:
      'A case log for the American College of Surgeons, filled in on the web or on a handheld and synchronized later.',
    role: 'Software developer',
    period: '2005 – 2009',
    stack: [
      'Python',
      'TurboGears',
      'PostgreSQL',
      'XML-RPC',
      'Palm OS',
      'Pocket PC',
    ],
    featured: false,
    sortOrder: 90,
    bodyMarkdown: `Surgeons used the Case Log to record their cases. They could fill in the form on the website, or on
a Palm or Pocket PC and synchronize when it suited them.

- **Sync for custom lists**, which meant changes on the server and in the desktop software that
  linked each handheld to it.
- **The yearly code update.** I built a tool that loaded each year’s medical diagnosis and procedure
  codes into both the handheld and server databases.
- **A new foundation.** I helped plan and carry out the move from a hand-built Python site to the
  TurboGears framework.
- **Releases.** I automated deployment to the test and live servers.`,
  },
];

export class AddCompanyProjects1798669500001 implements MigrationInterface {
  name = 'AddCompanyProjects1798669500001';

  async up(queryRunner: QueryRunner): Promise<void> {
    // The previous release still serves during a migration, so an admin could save between the copy and the update.
    await queryRunner.query('LOCK TABLE projects IN SHARE ROW EXCLUSIVE MODE');
    await keepPlacesAsTheyAre(queryRunner);
    await makeRoomForCompanyProjects(queryRunner);
    await stopFeaturing(queryRunner, NO_LONGER_FEATURED_SLUGS);
    await placeGatewayUnderItsCompany(queryRunner);
    await takeCompanyOutOfGatewayName(queryRunner);
    for (const project of COMPANY_PROJECTS) {
      await publishProject(queryRunner, project);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DELETE FROM projects WHERE slug = ANY($1)', [
      COMPANY_PROJECTS.map((project) => project.slug),
    ]);
    await putCompanyBackInGatewayName(queryRunner);
    await putPlacesBack(queryRunner);
  }
}

async function keepPlacesAsTheyAre(queryRunner: QueryRunner): Promise<void> {
  // pg_restore --clean drops only what the backup holds, so restoring an older one keeps this table.
  await queryRunner.query('DROP TABLE IF EXISTS project_places_before');
  await queryRunner.query(
    'CREATE TABLE project_places_before AS SELECT id, name, featured, sort_order FROM projects',
  );
}

async function putPlacesBack(queryRunner: QueryRunner): Promise<void> {
  await queryRunner.query(
    `UPDATE projects SET featured = place.featured, sort_order = place.sort_order
     FROM project_places_before AS place WHERE place.id = projects.id`,
  );
  await queryRunner.query('DROP TABLE project_places_before');
}

async function makeRoomForCompanyProjects(
  queryRunner: QueryRunner,
): Promise<void> {
  await queryRunner.query(
    'UPDATE projects SET sort_order = sort_order + $1::integer',
    [ROOM_FOR_COMPANY_PROJECTS],
  );
}

async function stopFeaturing(
  queryRunner: QueryRunner,
  slugs: string[],
): Promise<void> {
  await queryRunner.query(
    'UPDATE projects SET featured = false WHERE slug = ANY($1)',
    [slugs],
  );
}

async function placeGatewayUnderItsCompany(
  queryRunner: QueryRunner,
): Promise<void> {
  await queryRunner.query(
    'UPDATE projects SET company = $2, sort_order = $3 WHERE slug = $1',
    [GATEWAY_SLUG, SIGN_IN_SOLUTIONS, GATEWAY_SORT_ORDER],
  );
}

async function takeCompanyOutOfGatewayName(
  queryRunner: QueryRunner,
): Promise<void> {
  await queryRunner.query(
    'UPDATE projects SET name = $3 WHERE slug = $1 AND name = $2',
    [GATEWAY_SLUG, GATEWAY_NAME_WITH_COMPANY, GATEWAY_NAME],
  );
}

async function putCompanyBackInGatewayName(
  queryRunner: QueryRunner,
): Promise<void> {
  await queryRunner.query(
    `UPDATE projects SET name = place.name FROM project_places_before AS place
     WHERE place.id = projects.id AND projects.slug = $1
       AND place.name = $2 AND projects.name = $3`,
    [GATEWAY_SLUG, GATEWAY_NAME_WITH_COMPANY, GATEWAY_NAME],
  );
}

async function publishProject(
  queryRunner: QueryRunner,
  project: (typeof COMPANY_PROJECTS)[number],
): Promise<void> {
  await queryRunner.query(
    `INSERT INTO projects (slug, name, company, tagline, kind, role, period, stack,
       body_markdown, featured, sort_order, status, published_at)
     VALUES ($1, $2, $3, $4, 'employment', $5, $6, $7, $8, $9, $10, 'published', now())`,
    [
      project.slug,
      project.name,
      project.company,
      project.tagline,
      project.role,
      project.period,
      project.stack,
      project.bodyMarkdown,
      project.featured,
      project.sortOrder,
    ],
  );
}
