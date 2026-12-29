import {
  type FormControl,
  type FormGroup,
  type NonNullableFormBuilder,
  type ValidationErrors,
  Validators,
} from '@angular/forms';
import {
  CONTACT_EMAIL_MAX_LENGTH,
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_NAME_MAX_LENGTH,
  CONTACT_PHONE_MAX_LENGTH,
  type SendContactMessagePayload,
} from '@wayfinder/domain';

const HAS_VISIBLE_TEXT = /\S/;
// Validators.email accepts "ada@example"; the API does not.
const EMAIL_WITH_FULL_DOMAIN = /@[^@\s]+\.[^@\s]{2,}\s*$/;

export type ContactField = 'name' | 'email' | 'phone' | 'message';

export type ContactForm = Record<ContactField | 'subject', FormControl<string>>;

export type ContactFormValue = ReturnType<
  FormGroup<ContactForm>['getRawValue']
>;

const BLANK_FIELD_MESSAGES: Partial<Record<ContactField, string>> = {
  name: 'Enter your name.',
  email: 'Enter your email address, so I can reply.',
  message: 'Write a message.',
};
const INVALID_EMAIL_MESSAGE =
  'Enter a full email address, like name@example.com.';

export function buildContactForm(
  builder: NonNullableFormBuilder,
): FormGroup<ContactForm> {
  return builder.group({
    name: [
      '',
      [
        Validators.required,
        Validators.pattern(HAS_VISIBLE_TEXT),
        Validators.maxLength(CONTACT_NAME_MAX_LENGTH),
      ],
    ],
    email: [
      '',
      [
        Validators.required,
        Validators.email,
        Validators.pattern(EMAIL_WITH_FULL_DOMAIN),
        Validators.maxLength(CONTACT_EMAIL_MAX_LENGTH),
      ],
    ],
    phone: ['', Validators.maxLength(CONTACT_PHONE_MAX_LENGTH)],
    message: [
      '',
      [
        Validators.required,
        Validators.pattern(HAS_VISIBLE_TEXT),
        Validators.maxLength(CONTACT_MESSAGE_MAX_LENGTH),
      ],
    ],
    subject: [''],
  });
}

export function describeError(
  field: ContactField,
  errors: ValidationErrors | null,
): string | null {
  if (!errors) {
    return null;
  }
  if (errors['maxlength']) {
    const { requiredLength, actualLength } = errors['maxlength'];
    return `Keep this to ${requiredLength} characters; it is ${actualLength} now.`;
  }
  if (field === 'email' && !errors['required']) {
    return INVALID_EMAIL_MESSAGE;
  }
  return BLANK_FIELD_MESSAGES[field] ?? null;
}

export function toPayload(value: ContactFormValue): SendContactMessagePayload {
  const phone = value.phone.trim();
  return {
    name: value.name.trim(),
    email: value.email.trim(),
    ...(phone && { phone }),
    message: value.message.trim(),
    ...(value.subject && { subject: value.subject }),
  };
}
