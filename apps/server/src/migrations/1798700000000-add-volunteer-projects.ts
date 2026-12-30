import type { MigrationInterface, QueryRunner } from 'typeorm';

const VOLUNTEER_PROJECTS = [
  {
    slug: 'agenda-to-minutes',
    name: 'Agenda to Minutes',
    tagline:
      'Takes a volunteer board from agenda, to meeting, to written minutes, with AI doing the typing and people checking the result.',
    role: 'Sole developer',
    period: '2026',
    stack: [
      'Angular',
      'NestJS',
      'PostgreSQL',
      'Claude API',
      'Google Speech-to-Text',
      'Slack API',
    ],
    sortOrder: 92,
    bodyMarkdown: `A volunteer board meets every month, and every meeting makes work: an agenda before it, and minutes
after it. I built this for the board of a community centre, so that one leads to the other.

## How it works

- **Before the meeting,** an agenda starts from the board’s standing items. One button asks the board
  in Slack whether anyone has something to add. Their replies are collected, and the ones that belong
  go onto the agenda.
- **During the meeting,** the agenda runs it. Whoever is chairing checks off each item, takes notes
  beside it, and records motions: who moved, who seconded, and how it went.
- **After the meeting,** the recording is turned into text, and AI tidies up the transcript. It then
  drafts the minutes, using the agenda, the notes and the motions as the outline.
- **A person has the last word.** The draft is read and corrected before it is published.

## Why it works well

A recording alone makes poor minutes, because people talk over each other and wander off topic. The
agenda gives the AI the order of business, and the motions are written down as they happen instead of
guessed from the recording afterwards.

## Where it could go

The next step is to carry unfinished business from one set of minutes into the next agenda. I expect
to use this again with other boards I join.`,
  },
  {
    slug: 'young-agrarians-map',
    name: 'Young Agrarians: Farm Resource Map',
    tagline:
      'Untangling and improving an online map that helps new farmers in Canada find resources near them.',
    role: 'Volunteer developer',
    period: '2013',
    stack: ['Ruby on Rails', 'CoffeeScript', 'Backbone', 'Google Maps', 'Sass'],
    sortOrder: 94,
    bodyMarkdown: `Young Agrarians helps new farmers in Canada get started, and its online map shows them where to find
resources. They asked me to help with it in fall 2013.

The map worked, but its code was hard to change. I cleaned up the naming and structure first, so the
map, filters and results all worked from one shared list. Then I improved the filtering by category,
province, growing region and keyword, and rebuilt the form for suggesting new locations.

When I ran short of time, another developer took over and built on that work for the next two years.`,
  },
];

export class AddVolunteerProjects1798700000000 implements MigrationInterface {
  name = 'AddVolunteerProjects1798700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const project of VOLUNTEER_PROJECTS) {
      await queryRunner.query(
        `INSERT INTO projects (slug, name, tagline, kind, role, period, stack,
           body_markdown, sort_order, status, published_at)
         VALUES ($1, $2, $3, 'volunteer', $4, $5, $6, $7, $8, 'published', now())`,
        [
          project.slug,
          project.name,
          project.tagline,
          project.role,
          project.period,
          project.stack,
          project.bodyMarkdown,
          project.sortOrder,
        ],
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DELETE FROM projects WHERE slug = ANY($1)', [
      VOLUNTEER_PROJECTS.map((project) => project.slug),
    ]);
  }
}
