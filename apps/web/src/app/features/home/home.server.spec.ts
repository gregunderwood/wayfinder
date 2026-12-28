// @vitest-environment node
import { provideZonelessChangeDetection } from '@angular/core';
import {
  bootstrapApplication,
  type BootstrapContext,
} from '@angular/platform-browser';
import {
  provideServerRendering,
  renderApplication,
} from '@angular/platform-server';
import { provideRouter } from '@angular/router';
import { Home } from './home';

const BEFORE_MEETING = new Date('2027-01-05T12:00:00-07:00');
const AFTER_MEETING = new Date('2027-01-13T12:00:00-07:00');

describe('Home, rendered on the server', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function renderOnServerAt(instant: Date): Promise<string> {
    vi.setSystemTime(instant);
    return renderApplication(
      (context: BootstrapContext) =>
        bootstrapApplication(
          Home,
          {
            providers: [
              provideServerRendering(),
              provideZonelessChangeDetection(),
              provideRouter([]),
            ],
          },
          context,
        ),
      { document: '<wf-home></wf-home>', url: '/' },
    );
  }

  it('sends the invitation to the meeting, and that choice, before the day has passed', async () => {
    const html = await renderOnServerAt(BEFORE_MEETING);

    expect(html).toContain('Come to the community meeting on January 12.');
    expect(html).not.toContain('See what it could be.');
    expect(html).toContain('"hasMeetingEnded":false');
  });

  it('sends the after-meeting line, and that choice, once the day has passed', async () => {
    const html = await renderOnServerAt(AFTER_MEETING);

    expect(html).toContain('See what it could be.');
    expect(html).not.toContain('Come to the community meeting');
    expect(html).toContain('"hasMeetingEnded":true');
  });
});
