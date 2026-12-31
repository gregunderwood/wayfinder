import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { ProjectKind, type ProjectSummary } from '@wayfinder/domain';
import type { PageData } from '../../core/page-data';
import { absoluteUrl, SITE_NAME } from '../../core/site.config';
import { WorkList } from './work-list';
import { WORK_VIEWS, type WorkView } from './work-views';

const EMPTY_MESSAGE = 'There is nothing here yet.';
const OUTAGE_MESSAGE = 'The projects could not be loaded just now.';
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

  it.each(WORK_VIEWS)(
    'tells search engines what $path is, and where',
    (view) => {
      render(view);

      const description = TestBed.inject(Meta).getTag('name="description"');
      const canonical = document.head.querySelector('link[rel="canonical"]');
      expect(TestBed.inject(Title).getTitle()).toBe(
        `${view.title} · ${SITE_NAME}`,
      );
      expect(description?.content).toBe(view.description);
      expect(canonical?.getAttribute('href')).toBe(absoluteUrl(view.path));
    },
  );

  it('gives every view a description of its own', () => {
    const descriptions = WORK_VIEWS.map((view) => view.description);

    expect(new Set(descriptions).size).toBe(WORK_VIEWS.length);
  });

  it.each(WORK_VIEWS)('says so when $path has no projects', (view) => {
    const host = render(view, { status: 'ready', content: [] });

    expect(host.textContent).toContain(EMPTY_MESSAGE);
    expect(host.textContent).not.toContain(OUTAGE_MESSAGE);
  });

  it.each(WORK_VIEWS)('never calls $path empty during an outage', (view) => {
    const host = render(view, { status: 'unavailable' });

    expect(host.textContent).toContain(OUTAGE_MESSAGE);
    expect(host.textContent).not.toContain(EMPTY_MESSAGE);
  });
});
