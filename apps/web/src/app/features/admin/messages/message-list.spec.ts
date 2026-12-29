import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type {
  ContactMessage,
  ReadableContactMessage,
  UnreadableContactMessage,
} from '@wayfinder/domain';
import { apiErrorInterceptor } from '../../../core/api-error.interceptor';
import { MessageList } from './message-list';

const MESSAGES_URL = '/api/admin/contact-messages';

function aMessage(
  overrides: Partial<ReadableContactMessage> = {},
): ContactMessage {
  return {
    id: 'ada',
    isReadable: true,
    name: 'Ada Example',
    email: 'ada@example.com',
    message: 'Could you build a booking app for our hall?',
    receivedAt: '2026-11-02T09:00:00.000Z',
    isRead: false,
    isArchived: false,
    ...overrides,
  };
}

const UNREADABLE_MESSAGE: UnreadableContactMessage = {
  id: 'damaged',
  isReadable: false,
  receivedAt: '2026-11-01T09:00:00.000Z',
  isRead: true,
  isArchived: false,
};

describe('MessageList', () => {
  let fixture: ComponentFixture<MessageList>;
  let host: HTMLElement;
  let backend: HttpTestingController;

  async function render(messages: ContactMessage[]): Promise<void> {
    TestBed.configureTestingModule({
      imports: [MessageList],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(withInterceptors([apiErrorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    backend = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MessageList);
    host = fixture.nativeElement as HTMLElement;
    document.body.appendChild(host);
    backend.expectOne(MESSAGES_URL).flush(messages);
    await settle();
  }

  afterEach(() => {
    host.remove();
    backend.verify();
  });

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  async function press(
    label: string,
    container: Element | null = host,
  ): Promise<void> {
    const button = Array.from(container?.querySelectorAll('button') ?? []).find(
      ({ textContent }) => textContent?.trim() === label,
    );
    if (!button) throw new Error(`no ${label} button`);
    button.click();
    await settle();
  }

  function namesIn(group: string): (string | undefined)[] {
    return Array.from(
      host.querySelectorAll(`section[aria-labelledby="${group}"] h3`),
    ).map((heading) => heading.textContent?.replace(/\s+/g, ' ').trim());
  }

  it('keeps the archive apart from the inbox, and marks what is unread', async () => {
    await render([
      aMessage(),
      aMessage({ id: 'grace', name: 'Grace Sample', isRead: true }),
      aMessage({
        id: 'alan',
        name: 'Alan Specimen',
        isRead: true,
        isArchived: true,
      }),
    ]);

    expect(namesIn('inbox')).toEqual(['Ada Example Unread', 'Grace Sample']);
    expect(namesIn('archived')).toEqual(['Alan Specimen']);
  });

  it('shows markup in a message as the text it is', async () => {
    const markup = '<img src=x onerror=alert(1)> **bold**';
    await render([aMessage({ name: markup, message: markup })]);

    expect(host.querySelector('.text')?.textContent).toBe(markup);
    expect(host.querySelector('article img, article strong')).toBeNull();
  });

  it('does not let an address add recipients to the reply', async () => {
    await render([aMessage({ email: 'ada?bcc=eve@example.com' })]);

    expect(host.querySelector('a[href^="mailto:"]')?.getAttribute('href')).toBe(
      'mailto:ada%3Fbcc%3Deve@example.com',
    );
  });

  it('marks a message read', async () => {
    await render([aMessage()]);

    await press('Mark read');
    const request = backend.expectOne(`${MESSAGES_URL}/ada`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ isRead: true });
    request.flush(aMessage({ isRead: true }));
    await settle();

    expect(namesIn('inbox')).toEqual(['Ada Example']);
  });

  it('archives a message, says so, and keeps the keyboard on the page', async () => {
    await render([aMessage({ isRead: true })]);

    await press('Archive');
    const request = backend.expectOne(`${MESSAGES_URL}/ada`);
    expect(request.request.body).toEqual({ isArchived: true });
    request.flush(aMessage({ isRead: true, isArchived: true }));
    await settle();

    expect(namesIn('inbox')).toEqual([]);
    expect(namesIn('archived')).toEqual(['Ada Example']);
    const status = host.querySelector('[role="status"]');
    expect(status?.textContent).toContain(
      'Archived the message from Ada Example.',
    );
    expect(document.activeElement).toBe(status);
  });

  it('deletes only after a second click', async () => {
    await render([aMessage()]);

    await press('Delete…');
    backend.expectNone(`${MESSAGES_URL}/ada`);
    await press('Delete for good');
    const request = backend.expectOne(`${MESSAGES_URL}/ada`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: '' });
    await settle();

    expect(namesIn('inbox')).toEqual([]);
  });

  it('shows when an unreadable message arrived, beside the others, and deletes it', async () => {
    await render([aMessage({ isRead: true }), UNREADABLE_MESSAGE]);

    expect(namesIn('inbox')).toEqual(['Ada Example', 'Unreadable message']);
    const unreadable = host.querySelector('[aria-labelledby="from-damaged"]');
    expect(unreadable?.querySelector('time')?.getAttribute('datetime')).toBe(
      UNREADABLE_MESSAGE.receivedAt,
    );
    expect(unreadable?.textContent).toContain('cannot be decrypted');
    expect(unreadable?.querySelector('a')).toBeNull();

    await press('Delete…', unreadable);
    await press('Delete for good', unreadable);
    backend
      .expectOne(`${MESSAGES_URL}/damaged`)
      .flush(null, { status: 204, statusText: '' });
    await settle();

    expect(namesIn('inbox')).toEqual(['Ada Example']);
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      'Deleted the unreadable message.',
    );
  });

  it('keeps the message and says why when deleting fails', async () => {
    await render([aMessage()]);

    await press('Delete…');
    await press('Delete for good');
    backend.expectOne(`${MESSAGES_URL}/ada`).error(new ProgressEvent('error'));
    await settle();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      'could not be reached',
    );
    expect(namesIn('inbox')).toEqual(['Ada Example Unread']);
  });
});
