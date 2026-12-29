import { DOCUMENT, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { COMMUNITY_MEETING, COMMUNITY_PAGE } from '../../content/community';
import { CONTACT_PATH } from '../../core/site.config';
import { Community } from './community';

const LONGEST_META_DESCRIPTION = 160;
const BEFORE_MEETING = new Date('2027-01-05T12:00:00-07:00');
const AFTER_MEETING = new Date('2027-01-13T12:00:00-07:00');

describe('Community', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(BEFORE_MEETING);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function renderCommunity(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [Community],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(Community);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  function readTexts(host: HTMLElement, selector: string): string[] {
    return Array.from(
      host.querySelectorAll(selector),
      (element) => element.textContent?.trim() ?? '',
    );
  }

  function readEventJsonLd(): string {
    return (
      TestBed.inject(DOCUMENT).getElementById('wf-json-ld')?.textContent ?? ''
    );
  }

  it('puts the makerspace first, then the meeting, what it could be and how to take part', async () => {
    const host = await renderCommunity();

    expect(readTexts(host, 'h1')).toEqual(['Kaslo Makerspace']);
    expect(readTexts(host, 'h2')).toEqual([
      'Come help shape the makerspace',
      'What it could be',
      'Where it’s at',
      'What would you make?',
      'Talks and tech help',
    ]);
  });

  it('announces the meeting in text, with a poster that opens full size', async () => {
    const host = await renderCommunity();
    const { poster } = COMMUNITY_MEETING;

    expect(host.textContent).toContain('Tuesday, January 12, 2027, at 7:00 PM');
    expect(host.textContent).toContain('Heritage Hall at St Andrew’s, Kaslo');
    const image = host.querySelector('img');
    expect(image?.getAttribute('alt')).toBe(poster.alt);
    expect(image?.getAttribute('width')).toBe(String(poster.width));
    expect(image?.getAttribute('height')).toBe(String(poster.height));
    expect(image?.closest('a')?.getAttribute('href')).toBe(poster.path);
    expect(readEventJsonLd()).toContain('"startDate":"2027-01-12T19:00"');
  });

  it('drops the announcement, the poster and the event data once the meeting day has passed', async () => {
    vi.setSystemTime(AFTER_MEETING);

    const host = await renderCommunity();

    expect(readTexts(host, 'h2')).not.toContain(COMMUNITY_MEETING.heading);
    expect(host.querySelector('img')).toBeNull();
    expect(readEventJsonLd()).toBe('');
  });

  it('opens the contact form without reloading the site', async () => {
    const host = await renderCommunity();
    const navigate = vi
      .spyOn(TestBed.inject(Router), 'navigateByUrl')
      .mockResolvedValue(true);

    const action = host.querySelector<HTMLAnchorElement>('a.btn');
    action?.click();

    expect(action?.getAttribute('href')).toBe(CONTACT_PATH);
    expect(navigate.mock.calls.map(([url]) => String(url))).toEqual([
      CONTACT_PATH,
    ]);
  });

  it('describes itself to search engines and link previews', async () => {
    await renderCommunity();
    const document = TestBed.inject(DOCUMENT);

    expect(document.title).toBe('Community · Greg Underwood');
    expect(
      document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ).toBe('https://underwoodstyles.ca/community');
    expect(
      document
        .querySelector('meta[name="description"]')
        ?.getAttribute('content'),
    ).toBe(COMMUNITY_PAGE.description);
    expect(COMMUNITY_PAGE.description.length).toBeLessThanOrEqual(
      LONGEST_META_DESCRIPTION,
    );
  });
});
