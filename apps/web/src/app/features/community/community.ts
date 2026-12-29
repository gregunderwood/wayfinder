import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  COMMUNITY_MEETING,
  COMMUNITY_PAGE,
  MEETING_STARTS_AT,
} from '../../content/community';
import { watchWhetherMeetingHasEnded } from '../../core/community-meeting';
import { SeoService } from '../../core/seo.service';
import { CONTACT_PATH } from '../../core/site.config';
import { buildMeetingJsonLd } from '../../core/structured-data';

@Component({
  selector: 'wf-community',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-head wrap">
      <p class="eyebrow">{{ page.title }}</p>
      <h1>{{ page.hero.heading }}</h1>
      <p class="lead">{{ page.hero.lead }}</p>
      <p class="prose">{{ page.hero.introduction }}</p>
    </header>

    @if (!isMeetingOver()) {
      <section class="section wrap meeting" aria-labelledby="meeting">
        <div>
          <h2 id="meeting">{{ meeting.heading }}</h2>
          <p class="when">
            <time [attr.datetime]="meetingStart">{{ meeting.when }}</time>
          </p>
          <p class="venue">{{ meeting.venue }}, {{ meeting.town }}</p>
          <p class="prose">{{ meeting.invitation }}</p>
        </div>
        <a class="poster" [href]="meeting.poster.path">
          <img
            [src]="meeting.poster.path"
            [width]="meeting.poster.width"
            [height]="meeting.poster.height"
            [alt]="meeting.poster.alt"
          />
        </a>
      </section>
    }

    <section class="section wrap" aria-labelledby="possibilities">
      <h2 id="possibilities">{{ page.possibilities.heading }}</h2>
      <div class="grid">
        @for (item of page.possibilities.items; track item.heading) {
          <div>
            <h3>{{ item.heading }}</h3>
            <p class="muted">{{ item.text }}</p>
          </div>
        }
      </div>
    </section>

    <section class="section wrap" aria-labelledby="status">
      <h2 id="status">{{ page.status.heading }}</h2>
      <p class="prose">{{ page.status.text }}</p>
    </section>

    <section class="section wrap" aria-labelledby="invitation">
      <h2 id="invitation">{{ page.invitation.heading }}</h2>
      <p class="prose">{{ page.invitation.text }}</p>
      <div class="actions no-print">
        <a class="btn btn-primary" [routerLink]="contactPath">{{
          page.invitation.action
        }}</a>
      </div>
    </section>

    <section class="section wrap" aria-labelledby="talks">
      <h2 id="talks">{{ page.talks.heading }}</h2>
      <p class="prose">{{ page.talks.text }}</p>
    </section>
  `,
  styles: `
    .meeting {
      display: grid;
      gap: var(--space-4) var(--space-5);
      align-items: start;
    }
    .when,
    .venue {
      font-size: 1.2rem;
      font-weight: 600;
      margin-bottom: var(--space-2);
    }
    .venue {
      margin-bottom: var(--space-3);
    }
    .poster {
      display: block;
      width: 100%;
      max-width: 22rem;
    }
    .poster img {
      display: block;
      border: 1px solid var(--border);
      border-radius: var(--radius);
    }
    @media (min-width: 48rem) {
      .meeting {
        grid-template-columns: minmax(0, 1fr) 22rem;
      }
    }
  `,
})
export class Community {
  protected readonly page = COMMUNITY_PAGE;
  protected readonly contactPath = CONTACT_PATH;
  protected readonly meeting = COMMUNITY_MEETING;
  protected readonly meetingStart = MEETING_STARTS_AT;
  protected readonly isMeetingOver = watchWhetherMeetingHasEnded();
  private readonly seo = inject(SeoService);

  constructor() {
    effect(() => this.describePage(this.isMeetingOver()));
  }

  private describePage(isMeetingOver: boolean): void {
    this.seo.set({
      title: COMMUNITY_PAGE.title,
      description: COMMUNITY_PAGE.description,
      path: '/community',
      jsonLd: isMeetingOver ? undefined : buildMeetingJsonLd(),
    });
  }
}
