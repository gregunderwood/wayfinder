export const CONTACT_NAME_MAX_LENGTH = 100;
export const CONTACT_EMAIL_MAX_LENGTH = 254;
export const CONTACT_PHONE_MAX_LENGTH = 40;
export const CONTACT_MESSAGE_MAX_LENGTH = 5000;

/** How many messages one visitor may send within CONTACT_RATE_WINDOW_MINUTES. */
export const CONTACT_MESSAGES_PER_WINDOW = 5;
export const CONTACT_RATE_WINDOW_MINUTES = 10;

/** Calendar months from arrival to automatic deletion, archived or not; the form promises this. */
export const CONTACT_RETENTION_MONTHS = 12;

export interface SendContactMessagePayload {
  name: string;
  email: string;
  phone?: string;
  message: string;
  /** A spam trap, hidden from people. Filled, the message is dropped and the answer stays the same. */
  subject?: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone?: string;
  /** Plain text exactly as typed; never render it as HTML or Markdown. */
  message: string;
  /** ISO-8601. */
  receivedAt: string;
  isRead: boolean;
  isArchived: boolean;
}

/** A missing field is left as it is. */
export interface UpdateContactMessagePayload {
  isRead?: boolean;
  isArchived?: boolean;
}
