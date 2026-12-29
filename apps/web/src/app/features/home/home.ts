import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ProjectSummary } from '@wayfinder/domain';
import { COMMUNITY_POINTER } from '../../content/community';
import { SERVICES } from '../../content/services';
import { readWhetherMeetingHadEndedAtRender } from '../../core/community-meeting';
import { SeoService } from '../../core/seo.service';
import { CONTACT_PATH, PERSON } from '../../core/site.config';
import { buildHomePersonJsonLd } from '../../core/structured-data';
import { Landscape } from '../../shared/landscape';
import { ProjectCard } from '../../shared/project-card';

const HOME_PLACE = `${PERSON.locality}, ${PERSON.region}`;

const HOME_DESCRIPTION =
  'Custom Software, IT Infrastructure, IoT Integration and AI & Automation for local businesses and community groups. Greg Underwood, Meadow Creek, BC.';

@Component({
  selector: 'wf-home',
  imports: [RouterLink, Landscape, ProjectCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="hero wrap">
      <p class="badge">
        <span class="dot" aria-hidden="true"></span>
        <span>
          Taking on local and contract work ·
          <span class="nowrap">{{ place }}</span>
        </span>
      </p>
      <h1>Software, Systems &amp; Innovation</h1>
      <p class="tagline">From Concept to Deployment</p>
      <p class="lead short-rule">
        Hi, I’m Greg. If you run a local business or help with a community
        group, I can build you an app or website, sort out your computers and
        network, connect sensors and switches, and automate repetitive chores,
        from the first idea to up and running.
      </p>
      <div class="actions">
        <a class="btn btn-primary" [routerLink]="contactPath">Get in touch</a>
      </div>
      <p class="pointer">
        {{ communityPointer.statement }}
        <a routerLink="/community">{{
          isMeetingOver
            ? communityPointer.linkTextAfterMeeting
            : communityPointer.linkTextBeforeMeeting
        }}</a>
      </p>
    </section>
    <wf-landscape hasTreesAndSlope />

    <section class="section wrap" aria-labelledby="services">
      <h2 id="services">What I do</h2>
      <div class="services">
        @for (service of services; track service.name) {
          <div>
            <h3>{{ service.name }}</h3>
            <p>{{ service.meaning }}</p>
            <p class="muted">For example: {{ service.example }}</p>
          </div>
        }
      </div>
    </section>

    @if (featuredProjects().length > 0) {
      <section class="section wrap" aria-labelledby="work">
        <h2 id="work">Selected work</h2>
        <div class="grid">
          @for (project of featuredProjects(); track project.slug) {
            <wf-project-card [project]="project" />
          }
        </div>
        <p class="more"><a routerLink="/work">All work →</a></p>
      </section>
    }

    <section class="section wrap" aria-labelledby="contact">
      <h2 id="contact">Have something in mind?</h2>
      <p class="prose">
        I’ve been building software since 2005, and I live in Meadow Creek, in
        the Kootenays. Tell me what you’re trying to get done, in your own
        words. No technical terms needed.
      </p>
      <div class="actions">
        <a class="btn btn-primary" [routerLink]="contactPath">Get in touch</a>
      </div>
    </section>
  `,
  styles: `
    .hero {
      padding-block: var(--space-6) var(--space-3);
    }
    .hero h1 {
      max-width: 26ch;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
      font-size: 0.9rem;
      font-weight: 500;
      padding: 0.25rem 0.75rem;
      border: 1px solid var(--border);
      border-radius: 999px;
      background: var(--surface);
      margin-bottom: var(--space-4);
    }
    .dot {
      width: 0.55rem;
      height: 0.55rem;
      border-radius: 50%;
      background: var(--accent);
    }
    .lead {
      text-wrap: pretty;
    }
    .pointer {
      margin: var(--space-4) 0 0;
      text-wrap: pretty;
    }
    .tagline {
      font-size: 1.2rem;
      font-weight: 600;
      color: var(--accent);
    }
    .services {
      display: grid;
      gap: var(--space-4);
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
    }
    .services p {
      max-width: var(--measure);
      margin-bottom: var(--space-2);
    }
    .more {
      margin-top: var(--space-4);
    }
  `,
})
export class Home {
  protected readonly contactPath = CONTACT_PATH;
  protected readonly place = HOME_PLACE;
  /** Bound from the route's resolver; empty when the API cannot be reached. */
  readonly featuredProjects = input<ProjectSummary[]>([]);
  protected readonly services = SERVICES;
  protected readonly communityPointer = COMMUNITY_POINTER;
  protected readonly isMeetingOver = readWhetherMeetingHadEndedAtRender();

  constructor() {
    inject(SeoService).set({
      description: HOME_DESCRIPTION,
      path: '/',
      type: 'profile',
      jsonLd: buildHomePersonJsonLd(HOME_DESCRIPTION),
    });
  }
}
