import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ApiErrorCode, CONTACT_MESSAGE_MAX_LENGTH } from '@wayfinder/domain';
import { apiErrorInterceptor } from '../../core/api-error.interceptor';
import { Contact } from './contact';

const MESSAGES_URL = '/api/contact-messages';
const TYPED = {
  name: 'Ada Example',
  email: 'ada@example.com',
  message: 'Could you build a booking app for our hall?',
};

describe('Contact', () => {
  let fixture: ComponentFixture<Contact>;
  let host: HTMLElement;
  let backend: HttpTestingController;

  async function render(): Promise<void> {
    TestBed.configureTestingModule({
      imports: [Contact],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Contact);
    host = fixture.nativeElement as HTMLElement;
    document.body.appendChild(host);
    await fixture.whenStable();
  }

  beforeEach(render);

  afterEach(() => {
    vi.unstubAllGlobals();
    host.remove();
    backend.verify();
  });

  function submitButton(): HTMLButtonElement | null {
    return host.querySelector('button[type="submit"]');
  }

  function field(name: string): HTMLInputElement {
    const input = host.querySelector<HTMLInputElement>(`#contact-${name}`);
    if (!input) throw new Error(`no ${name} field`);
    return input;
  }

  function fillIn(values: Record<string, string>): void {
    for (const [name, value] of Object.entries(values)) {
      field(name).value = value;
      field(name).dispatchEvent(new Event('input'));
    }
  }

  async function submit(): Promise<void> {
    host.querySelector('form')?.dispatchEvent(new Event('submit'));
    await settle();
  }

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  function errorShownFor(name: string): string | undefined {
    const describedBy = field(name).getAttribute('aria-describedby');
    return describedBy
      ? host.querySelector(`#${describedBy}`)?.textContent?.trim()
      : undefined;
  }

  function alertText(): string {
    return host.querySelector('[role="alert"]')?.textContent ?? '';
  }

  it('sends what was typed, then confirms where the reply will go', async () => {
    fillIn({ ...TYPED, name: ' Ada Example ', phone: '555 0100' });
    await submit();

    const request = backend.expectOne(MESSAGES_URL);
    expect(request.request.body).toEqual({ ...TYPED, phone: '555 0100' });
    request.flush(null, { status: 201, statusText: 'Created' });
    await settle();

    const confirmation = host.querySelector('.confirmation');
    expect(confirmation?.textContent).toContain('Your message was sent.');
    expect(confirmation?.textContent).toContain('ada@example.com');
    expect(document.activeElement).toBe(confirmation);
    expect(host.querySelector('form')).toBeNull();
  });

  it('leaves an empty phone number and trap field out', async () => {
    fillIn(TYPED);
    await submit();

    const request = backend.expectOne(MESSAGES_URL);
    expect(request.request.body).toEqual(TYPED);
    request.flush(null, { status: 201, statusText: 'Created' });
  });

  it('passes on what a bot puts in the trap field, for the API to drop', async () => {
    fillIn({ ...TYPED, subject: 'Cheap watches' });
    await submit();

    const request = backend.expectOne(MESSAGES_URL);
    expect(request.request.body).toEqual({
      ...TYPED,
      subject: 'Cheap watches',
    });
    request.flush(null, { status: 201, statusText: 'Created' });
  });

  it('keeps the trap field away from sight, the keyboard, screen readers and autofill', () => {
    const trap = field('subject');

    expect(trap.closest('[hidden]')).not.toBeNull();
    expect(trap.tabIndex).toBe(-1);
    expect(trap.autocomplete).toBe('off');
  });

  it('names each problem on its own field, and moves to the first', async () => {
    fillIn({ email: 'ada@example' });
    await submit();

    expect(errorShownFor('name')).toBe('Enter your name.');
    expect(errorShownFor('email')).toBe(
      'Enter a full email address, like name@example.com.',
    );
    expect(errorShownFor('phone')).toBeUndefined();
    expect(errorShownFor('message')).toBe('Write a message.');
    expect(field('name').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(field('name'));
  });

  it('clears an error as soon as it is put right', async () => {
    await submit();
    fillIn({ name: 'Ada' });
    await settle();

    expect(errorShownFor('name')).toBeUndefined();
    expect(errorShownFor('email')).toBe(
      'Enter your email address, so I can reply.',
    );
  });

  it('says how much too long a message is', async () => {
    fillIn({ ...TYPED, message: 'x'.repeat(CONTACT_MESSAGE_MAX_LENGTH + 1) });
    await submit();

    expect(errorShownFor('message')).toBe(
      'Keep this to 5000 characters; it is 5001 now.',
    );
  });

  it.each([
    [
      'the API cannot be reached',
      'try again in a few minutes',
      (): void =>
        backend.expectOne(MESSAGES_URL).error(new ProgressEvent('error')),
    ],
    [
      'too many were sent',
      'wait 10 minutes',
      (): void =>
        backend
          .expectOne(MESSAGES_URL)
          .flush(
            { code: ApiErrorCode.RateLimited, message: 'Too many' },
            { status: 429, statusText: 'Too Many Requests' },
          ),
    ],
  ])(
    'keeps what was typed and says so when %s',
    async (_case, advice, fail) => {
      fillIn(TYPED);
      await submit();
      fail();
      await settle();

      expect(alertText()).toContain('What you typed is still here');
      expect(alertText()).toContain(advice);
      expect(field('message').value).toBe(TYPED.message);

      await submit();
      backend
        .expectOne(MESSAGES_URL)
        .flush(null, { status: 201, statusText: 'Created' });
      await settle();
      expect(host.textContent).toContain('Your message was sent.');
    },
  );

  it('can be sent once Angular runs in the browser', () => {
    expect(submitButton()?.disabled).toBe(false);
  });

  it('cannot be sent from the prerendered page, before Angular takes over', async () => {
    host.remove();
    TestBed.resetTestingModule();
    vi.stubGlobal('ngServerMode', true);
    await render();

    expect(submitButton()?.disabled).toBe(true);
  });

  it('sends once however often the button is pressed', async () => {
    fillIn(TYPED);
    await submit();
    await submit();

    backend
      .expectOne(MESSAGES_URL)
      .flush(null, { status: 201, statusText: 'Created' });
  });
});
