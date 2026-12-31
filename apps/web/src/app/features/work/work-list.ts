import {
  ChangeDetectionStrategy,
  Component,
  computed,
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

@Component({
  selector: 'wf-work-list',
  imports: [RouterLink, ProjectCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-head wrap">
      <p class="eyebrow">Work</p>
      <h1>Things I’ve built</h1>
      <p class="lead">
        Software I’ve worked on since 2005, for the companies I’ve been part of
        and for myself. The short version is my
        <a routerLink="/resume">résumé</a>.
      </p>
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

  protected readonly companyHistories = COMPANY_HISTORIES;
  protected readonly projectGroups = computed(() => {
    const page = this.page();
    return page.status === 'ready' ? groupProjects(page.content) : null;
  });

  constructor() {
    inject(SeoService).set({
      title: 'Work',
      description:
        'Projects by Greg Underwood, grouped by company: visitor management, software marketplaces, medical records, an Olympic event guide, and his own.',
      path: '/work',
    });
  }
}
