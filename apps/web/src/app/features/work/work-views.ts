import {
  PROJECT_VIEW_SLUGS,
  ProjectKind,
  type ProjectSummary,
} from '@wayfinder/domain';
import { PROJECT_KIND_LABELS } from '../../shared/project-kind-labels';

const WORK_PATH = '/work';

export interface WorkView {
  path: string;
  label: string;
  /** Absent on the view of every project. */
  kind?: ProjectKind;
  title: string;
  heading: string;
  lead: string;
  description: string;
}

export const ALL_WORK: WorkView = {
  path: WORK_PATH,
  label: 'All',
  title: 'Work',
  heading: 'Things I’ve built',
  lead: 'Software I’ve worked on since 2005, for the companies I’ve been part of, as a volunteer and for myself.',
  description:
    'Projects by Greg Underwood, grouped by company: visitor management, software marketplaces, medical records, an Olympic event guide, volunteer work and his own.',
};

export const WORK_VIEWS_BY_KIND: WorkView[] = [
  {
    ...viewOf(ProjectKind.Employment),
    title: 'Professional work',
    heading: 'Things I’ve built for companies',
    lead: 'Software I’ve worked on in my jobs and contracts since 2005.',
    description:
      'Professional projects by Greg Underwood, grouped by company: visitor management, software marketplaces, medical records and an Olympic event guide.',
  },
  {
    ...viewOf(ProjectKind.Volunteer),
    title: 'Volunteer work',
    heading: 'Things I’ve built as a volunteer',
    lead: 'Software I’ve worked on for community groups.',
    description:
      'Volunteer projects by Greg Underwood: software built and improved for community groups.',
  },
  {
    ...viewOf(ProjectKind.Personal),
    title: 'Personal projects',
    heading: 'Things I’ve built for myself',
    lead: 'Software projects of my own.',
    description:
      'Personal projects by Greg Underwood: his own software, from a greenhouse controller to this site.',
  },
];

export const WORK_VIEWS: WorkView[] = [ALL_WORK, ...WORK_VIEWS_BY_KIND];

export function selectProjects(
  projects: ProjectSummary[],
  view: WorkView,
): ProjectSummary[] {
  if (view.kind === undefined) return projects;
  return projects.filter((project) => project.kind === view.kind);
}

function viewOf(kind: ProjectKind): Pick<WorkView, 'path' | 'label' | 'kind'> {
  return {
    path: `${WORK_PATH}/${PROJECT_VIEW_SLUGS[kind]}`,
    label: PROJECT_KIND_LABELS[kind],
    kind,
  };
}
