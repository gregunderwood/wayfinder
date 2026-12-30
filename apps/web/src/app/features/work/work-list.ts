import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ProjectSummary } from '@wayfinder/domain';
import { COMPANY_HISTORIES } from '../../content/company-histories';
import type { PageData } from '../../core/page-data';
import { SeoService } from '../../core/seo.service';
import { ProjectCard } from '../../shared/project-card';
import { groupProjects } from './group-projects';
import { selectProjects, WORK_VIEWS, type WorkView } from './work-views';

@Component({
  selector: 'wf-work-list',
  imports: [RouterLink, ProjectCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-head wrap">
      <p class="eyebrow">Work</p>
      <h1>{{ view().heading }}</h1>
      <p class="lead">
        {{ view().lead }} The short version is my
        <a routerLink="/resume">résumé</a>.
      </p>
      <nav aria-label="Projects by type">
        <ul class="views">
          @for (option of views; track option.path) {
            <li>
              <a
                [routerLink]="option.path"
                [attr.aria-current]="option === view() ? 'page' : null"
                >{{ option.label }}</a
              >
            </li>
          }
        </ul>
      </nav>
    </header>
    @if (projectGroups(); as projectGroups) {
      @for (group of projectGroups; track group.heading) {
        <section class="wrap section">
          <h2>{{ group.heading }}</h2>
          @for (paragraph of companyHistories[group.heading]; track paragraph) {
            <p class="history">{{ paragraph }}</p>
          }
          <div class="grid">
            @for (project of group.projects; track project.slug) {
              <wf-project-card [project]="project" />
            }
          </div>
        </section>
      } @empty {
        <section class="wrap section">
          <p class="lead">There is nothing here yet.</p>
        </section>
      }
    } @else {
      <section class="wrap section">
        <p class="lead" role="status">
          The projects could not be loaded just now. Try again in a minute.
        </p>
      </section>
    }
  `,
  styles: `
    .views {
      display: flex;
      flex-wrap: wrap;
      gap: var(--space-2);
      margin: var(--space-4) 0 0;
      padding: 0;
      list-style: none;
    }
    .views a {
      display: block;
      padding: var(--space-2) var(--space-3);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      color: var(--text);
      text-decoration: none;
    }
    .views a:hover {
      border-color: var(--accent);
    }
    .views a[aria-current] {
      border-color: var(--accent);
      color: var(--accent);
      font-weight: 600;
    }
    .history {
      max-width: var(--measure);
    }
    .history + .grid {
      margin-top: var(--space-4);
    }
    /* Keeps a company's only card the width of the others instead of filling the row. */
    .grid {
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 18rem), 1fr));
    }
  `,
})
export class WorkList {
  /** Bound from the route's resolver. */
  readonly page = input.required<PageData<ProjectSummary[]>>();

  /** Bound from the route's data. */
  readonly view = input.required<WorkView>();

  protected readonly views = WORK_VIEWS;
  protected readonly companyHistories = COMPANY_HISTORIES;
  protected readonly projectGroups = computed(() => {
    const page = this.page();
    return page.status === 'ready'
      ? groupProjects(selectProjects(page.content, this.view()))
      : null;
  });

  private readonly seo = inject(SeoService);

  constructor() {
    effect(() => {
      const { title, description, path } = this.view();
      this.seo.set({ title, description, path });
    });
  }
}
