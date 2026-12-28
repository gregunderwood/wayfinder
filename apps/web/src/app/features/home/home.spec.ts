import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PERSON } from '../../core/site.config';
import { Home } from './home';

const CARD_SERVICES = [
  'Custom Software',
  'IT Infrastructure',
  'IoT Integration',
  'AI & Automation',
];

describe('Home', () => {
  async function renderWithoutProjects(): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [Home],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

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

  it('offers one next step, getting in touch, even when the API cannot be reached', async () => {
    const host = await renderWithoutProjects();

    const actions = Array.from(host.querySelectorAll('a.btn'));
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) {
      expect(action.getAttribute('href')).toBe(`mailto:${PERSON.email}`);
    }
  });
});
