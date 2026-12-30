import { ProjectKind, type ProjectSummary } from '@wayfinder/domain';

const HEADINGS_WITHOUT_A_COMPANY: Record<ProjectKind, string> = {
  [ProjectKind.Employment]: 'Professional work',
  [ProjectKind.Volunteer]: 'Volunteer work',
  [ProjectKind.Personal]: 'Personal projects',
};

export interface ProjectGroup {
  heading: string;
  projects: ProjectSummary[];
}

/** Groups stand in the order their first project is listed. */
export function groupProjects(projects: ProjectSummary[]): ProjectGroup[] {
  const projectsByHeading = new Map<string, ProjectSummary[]>();
  for (const project of projects) {
    const heading = headingFor(project);
    const alreadyGrouped = projectsByHeading.get(heading) ?? [];
    projectsByHeading.set(heading, [...alreadyGrouped, project]);
  }
  return [...projectsByHeading].map(([heading, groupedProjects]) => ({
    heading,
    projects: groupedProjects,
  }));
}

function headingFor(project: ProjectSummary): string {
  return project.company ?? HEADINGS_WITHOUT_A_COMPANY[project.kind];
}
