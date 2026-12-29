import {
  DOCUMENT,
  makeStateKey,
  provideZonelessChangeDetection,
  TransferState,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CONTACT_PATH } from '../../core/site.config';
import { Home } from './home';

const CARD_SERVICES = [
  'Custom Software',
  'IT Infrastructure',
  'IoT Integration',
  'AI & Automation',
];

const BEFORE_MEETING = new Date('2027-01-05T12:00:00-07:00');
const AFTER_MEETING = new Date('2027-01-13T12:00:00-07:00');
const HOME_DESCRIPTION =
  'Custom Software, IT Infrastructure, IoT Integration and AI & Automation for local businesses and community groups. Greg Underwood, Meadow Creek, BC.';

describe('Home', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(BEFORE_MEETING);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
  });

  async function renderWithoutProjects(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('describes the page to search engines and link previews by the four services', async () => {
    await renderWithoutProjects();

    const description = TestBed.inject(DOCUMENT).querySelector(
      'meta[name="description"]',
    );
    expect(description?.getAttribute('content')).toBe(HOME_DESCRIPTION);
  });

  it('tells search engines who offers the four services, in the home page’s own words', async () => {
    await renderWithoutProjects();

    const jsonLd = TestBed.inject(DOCUMENT).getElementById('wf-json-ld');
    expect(JSON.parse(jsonLd?.textContent ?? '{}')).toMatchObject({
      '@type': 'Person',
      jobTitle: 'Software Engineer',
      description: HOME_DESCRIPTION,
      knowsAbout: CARD_SERVICES,
    });
  });

  it('names the four services in the same words as the card', async () => {
    const host = await renderWithoutProjects();

    const headings = Array.from(host.querySelectorAll('h3'), (heading) =>
      heading.textContent?.trim(),
    );
    expect(headings).toEqual(CARD_SERVICES);
  });

  it('says where Greg takes on work, for people who live nearby', async () => {
    const host = await renderWithoutProjects();

    const badge = host.querySelector('.badge')?.textContent ?? '';

    expect(badge.replace(/\s+/g, ' ').trim()).toBe(
      'Taking on local and contract work · Meadow Creek, BC',
    );
  });

  function readCommunityPointer(host: HTMLElement): string {
    const link = host.querySelector('a[href="/community"]');
    return link?.parentElement?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('invites people to the community meeting until its day has passed', async () => {
    const host = await renderWithoutProjects();

    expect(readCommunityPointer(host)).toBe(
      'I’m helping start a makerspace in Kaslo. Come to the community meeting on January 12.',
    );
  });

  it('points to what the makerspace could be once the meeting has passed', async () => {
    vi.setSystemTime(AFTER_MEETING);

    const host = await renderWithoutProjects();

    expect(readCommunityPointer(host)).toBe(
      'I’m helping start a makerspace in Kaslo. See what it could be.',
    );
  });

  it('keeps the line the server chose, even if the browser’s clock disagrees', async () => {
    TestBed.inject(TransferState).set(
      makeStateKey<boolean>('hasMeetingEnded'),
      true,
    );

    const host = await renderWithoutProjects();

    expect(readCommunityPointer(host)).toContain('See what it could be.');
  });

  it('offers one next step, getting in touch, even when the API cannot be reached', async () => {
    const host = await renderWithoutProjects();

    const actions = Array.from(host.querySelectorAll('a.btn'));
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) {
      expect(action.getAttribute('href')).toBe(CONTACT_PATH);
    }
  });

  it('opens the contact form without reloading the site', async () => {
    const host = await renderWithoutProjects();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigateByUrl')
      .mockResolvedValue(true);

    const actions = Array.from(
      host.querySelectorAll<HTMLAnchorElement>('a.btn'),
    );
    for (const action of actions) {
      action.click();
    }

    const openedPaths = navigate.mock.calls.map(([url]) => String(url));
    expect(openedPaths).toEqual(actions.map(() => CONTACT_PATH));
  });
});
