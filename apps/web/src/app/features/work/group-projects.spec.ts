import { ProjectKind, type ProjectSummary } from '@wayfinder/domain';
import { groupProjects } from './group-projects';

function aProject(overrides: Partial<ProjectSummary>): ProjectSummary {
  return {
    slug: 'example',
    name: 'Example',
    tagline: 'An example.',
    kind: ProjectKind.Employment,
    role: 'Developer',
    period: '2020',
    stack: [],
    featured: false,
    sortOrder: 0,
    ...overrides,
  };
}

function headingsAndSlugs(projects: ProjectSummary[]): [string, string[]][] {
  return groupProjects(projects).map((group) => [
    group.heading,
    group.projects.map((project) => project.slug),
  ]);
}

describe('groupProjects', () => {
  it('puts a company’s projects together, in the order they are listed', () => {
    expect(
      headingsAndSlugs([
        aProject({ slug: 'newest', company: 'Second Employer' }),
        aProject({ slug: 'oldest', company: 'First Employer' }),
        aProject({ slug: 'returned', company: 'Second Employer' }),
      ]),
    ).toEqual([
      ['Second Employer', ['newest', 'returned']],
      ['First Employer', ['oldest']],
    ]);
  });

  it('heads projects without a company by their kind', () => {
    expect(
      headingsAndSlugs([
        aProject({ slug: 'freelance' }),
        aProject({ slug: 'hall', kind: ProjectKind.Volunteer }),
        aProject({ slug: 'greenhouse', kind: ProjectKind.Personal }),
      ]),
    ).toEqual([
      ['Professional work', ['freelance']],
      ['Volunteer work', ['hall']],
      ['Personal projects', ['greenhouse']],
    ]);
  });
});
