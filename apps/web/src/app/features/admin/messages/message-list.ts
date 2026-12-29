import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import type {
  ContactMessage,
  UpdateContactMessagePayload,
} from '@wayfinder/domain';
import { ApiService } from '../../../core/api.service';
import { toApiRequestError } from '../../../core/api-request-error';
import { SeoService } from '../../../core/seo.service';
import { adminPageSeo } from '../admin-page';

interface MessageGroup {
  id: string;
  title: string;
  messages: ContactMessage[];
  whenEmpty: string;
}

@Component({
  selector: 'wf-message-list',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="wrap page-head">
      <h1>Messages</h1>
      <p class="muted" role="status" tabindex="-1" #outcome>
        {{ outcomeMessage() }}
      </p>
      @if (failure(); as failure) {
        <p class="form-error" role="alert">{{ failure }}</p>
      }
      @if (messages()) {
        @for (group of groups(); track group.id) {
          <section class="group" [attr.aria-labelledby]="group.id">
            <h2 [id]="group.id">{{ group.title }}</h2>
            @for (message of group.messages; track message.id) {
              <article
                class="card message"
                [class.is-unread]="!message.isRead"
                [attr.aria-labelledby]="'from-' + message.id"
              >
                <div class="heading-row">
                  <h3 [id]="'from-' + message.id">
                    {{
                      message.isReadable ? message.name : 'Unreadable message'
                    }}
                    @if (!message.isRead) {
                      <span class="badge">Unread</span>
                    }
                  </h3>
                  <time class="muted" [attr.datetime]="message.receivedAt">{{
                    message.receivedAt | date: 'MMM d, y, h:mm a'
                  }}</time>
                </div>
                @if (message.isReadable) {
                  <p class="reply-to">
                    <a [href]="mailtoLink(message.email)">{{
                      message.email
                    }}</a>
                    @if (message.phone) {
                      <span> · {{ message.phone }}</span>
                    }
                  </p>
                  <p class="text">{{ message.message }}</p>
                } @else {
                  <p class="unreadable">
                    This message is stored, but it cannot be decrypted. If the
                    encryption key was changed, putting the old key back makes
                    it readable again, but any message sent since the change
                    becomes unreadable. Deleting it is permanent.
                  </p>
                }
                <div class="actions">
                  @if (confirmingDeleteOf() === message.id) {
                    <button
                      type="button"
                      class="btn btn-danger"
                      (click)="remove(message)"
                    >
                      Delete for good
                    </button>
                    <button
                      type="button"
                      class="btn"
                      (click)="confirmingDeleteOf.set(null)"
                    >
                      Keep it
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="btn"
                      (click)="toggleRead(message)"
                    >
                      {{ message.isRead ? 'Mark unread' : 'Mark read' }}
                    </button>
                    <button
                      type="button"
                      class="btn"
                      (click)="toggleArchived(message)"
                    >
                      {{ message.isArchived ? 'Move to inbox' : 'Archive' }}
                    </button>
                    <button
                      type="button"
                      class="btn"
                      (click)="confirmingDeleteOf.set(message.id)"
                    >
                      Delete…
                    </button>
                  }
                </div>
              </article>
            } @empty {
              <p class="muted">{{ group.whenEmpty }}</p>
            }
          </section>
        }
      } @else if (!failure()) {
        <p class="muted" aria-live="polite">Loading…</p>
      }
    </section>
  `,
  styles: `
    [role='status'] {
      outline: none;
    }
    [role='status']:empty {
      margin: 0;
    }
    .group + .group {
      margin-top: var(--space-5);
    }
    .message {
      margin-bottom: var(--space-3);
      overflow-wrap: anywhere;
    }
    .message.is-unread {
      border-color: var(--accent);
      border-left-width: 4px;
      padding-left: calc(var(--space-4) - 3px);
    }
    .message h3 {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2);
      margin: 0;
    }
    .message time {
      font-size: 0.9rem;
    }
    .reply-to {
      margin-block: var(--space-1) var(--space-3);
    }
    .unreadable {
      max-width: var(--measure);
      margin-block: var(--space-2) 0;
    }
    .text {
      max-width: var(--measure);
      margin: 0;
      white-space: pre-wrap;
    }
    .actions {
      gap: var(--space-2);
      margin-top: var(--space-3);
    }
    .actions .btn {
      padding: 0.4rem 0.85rem;
      font-size: 0.95rem;
    }
  `,
})
export class MessageList {
  private readonly api = inject(ApiService);
  private readonly outcome =
    viewChild.required<ElementRef<HTMLElement>>('outcome');

  protected readonly messages = signal<ContactMessage[] | null>(null);
  protected readonly failure = signal<string | null>(null);
  protected readonly outcomeMessage = signal('');
  protected readonly confirmingDeleteOf = signal<string | null>(null);

  protected readonly groups = computed<MessageGroup[]>(() => {
    const messages = this.messages() ?? [];
    return [
      {
        id: 'inbox',
        title: 'Inbox',
        messages: messages.filter((message) => !message.isArchived),
        whenEmpty: 'No messages.',
      },
      {
        id: 'archived',
        title: 'Archived',
        messages: messages.filter((message) => message.isArchived),
        whenEmpty: 'Nothing archived.',
      },
    ];
  });

  constructor() {
    inject(SeoService).set(adminPageSeo('Messages', '/admin/messages'));
    void this.load();
  }

  // Encoded, because an address may legally hold "?", which would add its own recipients or subject.
  protected mailtoLink(email: string): string {
    return `mailto:${encodeURIComponent(email).replace(/%40/g, '@')}`;
  }

  protected async toggleRead(message: ContactMessage): Promise<void> {
    await this.change(message, { isRead: !message.isRead });
  }

  protected async toggleArchived(message: ContactMessage): Promise<void> {
    const isArchived = !message.isArchived;
    if (await this.change(message, { isArchived })) {
      this.announce(
        isArchived
          ? `Archived ${describeMessage(message)}.`
          : `Moved ${describeMessage(message)} to the inbox.`,
      );
    }
  }

  protected async remove(message: ContactMessage): Promise<void> {
    const wasDeleted = await this.reportingFailure(async () => {
      await this.api.deleteContactMessage(message.id);
      this.messages.update(
        (messages) => messages?.filter(({ id }) => id !== message.id) ?? null,
      );
    });
    this.confirmingDeleteOf.set(null);
    if (wasDeleted) {
      this.announce(`Deleted ${describeMessage(message)}.`);
    }
  }

  private change(
    message: ContactMessage,
    payload: UpdateContactMessagePayload,
  ): Promise<boolean> {
    return this.reportingFailure(async () => {
      const changed = await this.api.updateContactMessage(message.id, payload);
      this.messages.update(
        (messages) =>
          messages?.map((existing) =>
            existing.id === changed.id ? changed : existing,
          ) ?? null,
      );
    });
  }

  private async load(): Promise<void> {
    await this.reportingFailure(async () =>
      this.messages.set(await this.api.listContactMessages()),
    );
  }

  private async reportingFailure(
    action: () => Promise<void>,
  ): Promise<boolean> {
    this.failure.set(null);
    this.outcomeMessage.set('');
    try {
      await action();
      return true;
    } catch (error) {
      this.failure.set(toApiRequestError(error).message);
      return false;
    }
  }

  // The button that was pressed leaves with its message, so the keyboard needs somewhere to be.
  private announce(outcome: string): void {
    this.outcomeMessage.set(outcome);
    this.outcome().nativeElement.focus();
  }
}

function describeMessage(message: ContactMessage): string {
  return message.isReadable
    ? `the message from ${message.name}`
    : 'the unreadable message';
}
