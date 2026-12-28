import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import {
  ApiErrorCode,
  CONTACT_RATE_WINDOW_MINUTES,
  CONTACT_RETENTION_MONTHS,
} from '@wayfinder/domain';
import { ApiService } from '../../core/api.service';
import { toApiRequestError } from '../../core/api-request-error';
import { SeoService } from '../../core/seo.service';
import { CONTACT_PATH } from '../../core/site.config';
import {
  buildContactForm,
  type ContactField,
  describeError,
  toPayload,
} from './contact-form';

const SEND_FAILURE_MESSAGES: Partial<Record<ApiErrorCode, string>> = {
  [ApiErrorCode.RateLimited]: `You have sent several messages in a short time, so this one was not sent. What you typed is still here: wait ${CONTACT_RATE_WINDOW_MINUTES} minutes, then send it again.`,
  [ApiErrorCode.ValidationFailed]:
    'Your message was not sent, because one of the details above was refused. What you typed is still here: check the email address, then send it again.',
};
const FALLBACK_FAILURE_MESSAGE =
  'Your message was not sent. What you typed is still here: try again in a few minutes.';

@Component({
  selector: 'wf-contact',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="page-head wrap">
      <p class="eyebrow">Contact</p>
      <h1>Send me a message.</h1>
      <p class="lead">About a project, a job or a question.</p>
    </header>

    <section class="wrap contact" aria-label="Contact form">
      @if (sentTo(); as sentTo) {
        <div class="card confirmation" #confirmation tabindex="-1">
          <h2>Your message was sent.</h2>
          <p>Thank you. My reply will go to {{ sentTo }}.</p>
        </div>
      } @else {
        <form
          class="stack-form"
          method="post"
          [formGroup]="form"
          (ngSubmit)="send()"
        >
          @for (field of textFields; track field.name) {
            <div class="field">
              <label [for]="'contact-' + field.name"
                >{{ field.label }}
                @if (field.name === 'phone') {
                  <span class="muted optional">(optional)</span>
                }
              </label>
              <input
                [id]="'contact-' + field.name"
                [type]="field.type"
                [formControlName]="field.name"
                [autocomplete]="field.autocomplete"
                [attr.aria-required]="field.name === 'phone' ? null : true"
                [attr.aria-invalid]="errorFor(field.name) ? true : null"
                [attr.aria-describedby]="
                  errorFor(field.name) ? field.name + '-error' : null
                "
              />
              @if (errorFor(field.name); as error) {
                <p class="field-error" [id]="field.name + '-error'">
                  {{ error }}
                </p>
              }
            </div>
          }
          <div class="field">
            <label for="contact-message">Message</label>
            <textarea
              id="contact-message"
              formControlName="message"
              rows="7"
              aria-required="true"
              [attr.aria-invalid]="errorFor('message') ? true : null"
              [attr.aria-describedby]="
                errorFor('message') ? 'message-error' : null
              "
            ></textarea>
            @if (errorFor('message'); as error) {
              <p class="field-error" id="message-error">{{ error }}</p>
            }
          </div>

          <div hidden>
            <label for="contact-subject">Leave this empty</label>
            <input
              id="contact-subject"
              formControlName="subject"
              tabindex="-1"
              autocomplete="off"
              data-1p-ignore
              data-lpignore="true"
              data-bwignore
            />
          </div>

          <p class="muted use">
            I use what you send here only to reply to you, and delete it after
            {{ retentionMonths }} months.
          </p>
          @if (failure(); as failure) {
            <p class="form-error" role="alert">{{ failure }}</p>
          }
          <button
            type="submit"
            class="btn btn-primary"
            [disabled]="!canSubmit()"
          >
            {{ sending() ? 'Sending…' : 'Send message' }}
          </button>
          <noscript
            >This form needs JavaScript. Turn it on, or open this page in
            another browser.</noscript
          >
        </form>
      }
    </section>
  `,
  styleUrl: '../../shared/form.scss',
  styles: `
    .contact {
      padding-bottom: var(--space-6);
    }
    .stack-form,
    .confirmation {
      max-width: 36rem;
    }
    .optional {
      font-weight: 400;
    }
    .field-error,
    .use,
    .confirmation p {
      margin: 0;
    }
    .confirmation {
      outline: none;
      overflow-wrap: anywhere;
    }
  `,
})
export class Contact {
  private readonly api = inject(ApiService);
  private readonly injector = inject(Injector);
  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly confirmation =
    viewChild<ElementRef<HTMLElement>>('confirmation');

  protected readonly form = buildContactForm(inject(NonNullableFormBuilder));
  protected readonly retentionMonths = CONTACT_RETENTION_MONTHS;
  protected readonly textFields = [
    { name: 'name', label: 'Name', type: 'text', autocomplete: 'name' },
    { name: 'email', label: 'Email', type: 'email', autocomplete: 'email' },
    { name: 'phone', label: 'Phone', type: 'tel', autocomplete: 'tel' },
  ] as const;

  // Submitted before Angular takes over, the browser would post the form and lose what was typed.
  protected readonly canSubmit = signal(false);
  protected readonly sending = signal(false);
  protected readonly failure = signal<string | null>(null);
  protected readonly sentTo = signal<string | null>(null);
  private readonly hasTriedToSend = signal(false);

  constructor() {
    inject(SeoService).set({
      title: 'Contact',
      description:
        'Send Greg Underwood a message about a project, a job or a question.',
      path: CONTACT_PATH,
    });
    this.keepWhatWasTypedBeforeHydration();
    afterNextRender(() => this.canSubmit.set(true));
    effect(() => this.confirmation()?.nativeElement.focus());
  }

  // Errors wait for the first attempt: one appearing on blur would move the button from under a tap.
  protected errorFor(field: ContactField): string | null {
    return this.hasTriedToSend()
      ? describeError(field, this.form.controls[field].errors)
      : null;
  }

  protected async send(): Promise<void> {
    if (this.sending()) {
      return;
    }
    this.failure.set(null);
    this.hasTriedToSend.set(true);
    if (this.form.invalid) {
      this.focusFirstInvalidField();
      return;
    }
    this.sending.set(true);
    const payload = toPayload(this.form.getRawValue());
    try {
      await this.api.sendContactMessage(payload);
      this.sentTo.set(payload.email);
    } catch (error) {
      const { code } = toApiRequestError(error);
      this.failure.set(SEND_FAILURE_MESSAGES[code] ?? FALLBACK_FAILURE_MESSAGE);
    } finally {
      this.sending.set(false);
    }
  }

  private focusFirstInvalidField(): void {
    afterNextRender(
      () =>
        this.host.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }

  private keepWhatWasTypedBeforeHydration(): void {
    for (const [field, control] of Object.entries(this.form.controls)) {
      const typed = this.host.querySelector<HTMLInputElement>(
        `#contact-${field}`,
      )?.value;
      if (typed) {
        control.setValue(typed);
      }
    }
  }
}
