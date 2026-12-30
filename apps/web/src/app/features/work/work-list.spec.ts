import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { ProjectKind, type ProjectSummary } from '@wayfinder/domain';
import type { PageData } from '../../core/page-data';
import { WorkList } from './work-list';
import { ALL_WORK, WORK_VIEWS, type WorkView } from './work-views';

const PROJECTS = [
  aProject('storefront', ProjectKind.Employment),
  aProject('farm-map', ProjectKind.Volunteer),
  aProject('greenhouse', ProjectKind.Personal),
];

function aProject(name: string, kind: ProjectKind): ProjectSummary {
  return {
    slug: name,
    name,
    tagline: 'An example.',
    kind,
    role: 'Developer',
    period: '2020',
    stack: [],
    featured: false,
    sortOrder: 0,
  };
}

function viewAt(path: string): WorkView {
  const view = WORK_VIEWS.find((candidate) => candidate.path === path);
  if (!view) throw new Error(`No view at ${path}`);
  return view;
}

function render(
  view: WorkView,
  page: PageData<ProjectSummary[]> = { status: 'ready', content: PROJECTS },
): HTMLElement {
  TestBed.configureTestingModule({
    imports: [WorkList],
    providers: [provideZonelessChangeDetection(), provideRouter([])],
  });
  const fixture = TestBed.createComponent(WorkList);
  fixture.componentRef.setInput('view', view);
  fixture.componentRef.setInput('page', page);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

function textsOf(host: HTMLElement, selector: string): string[] {
  return [...host.querySelectorAll(selector)].map(
    (element) => element.textContent?.trim() ?? '',
  );
}

describe('WorkList', () => {
  it.each([
    ['/work', ['storefront', 'farm-map', 'greenhouse']],
    ['/work/professional', ['storefront']],
    ['/work/volunteer', ['farm-map']],
    ['/work/personal', ['greenhouse']],
  ])('shows at %s only the projects that belong there', (path, names) => {
    expect(textsOf(render(viewAt(path)), 'h3')).toEqual(names);
  });

  it('links to every view, and marks the open one', () => {
    const host = render(viewAt('/work/volunteer'));

    expect(textsOf(host, 'nav a')).toEqual([
      'All',
      'Professional',
      'Volunteer',
      'Personal',
    ]);
    expect(textsOf(host, 'nav a[aria-current="page"]')).toEqual(['Volunteer']);
    expect(TestBed.inject(Title).getTitle()).toContain('Volunteer work');
  });

  it('says so when a view has no projects', () => {
    const host = render(ALL_WORK, { status: 'ready', content: [] });

    expect(host.textContent).toContain('There is nothing here yet.');
  });
});
