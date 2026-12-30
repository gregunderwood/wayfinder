import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ProjectLink } from '../../content/experience';
import { SITE_URL } from '../../core/site.config';

@Component({
  selector: 'wf-project-links',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (project of projects(); track project.slug) {
      <a
        [routerLink]="['/work', project.slug]"
        [attr.data-address]="siteHost + '/work/' + project.slug"
        >{{ project.label }}</a
      >
    }
  `,
  styles: `
    a + a {
      margin-left: var(--space-3);
    }
    @media print {
      a {
        display: block;
      }
      a + a {
        margin-left: 0;
      }
      a::after {
        content: ': ' attr(data-address);
      }
    }
  `,
})
export class ProjectLinks {
  readonly projects = input.required<ProjectLink[]>();
  protected readonly siteHost = new URL(SITE_URL).host;
}
