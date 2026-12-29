import { Logger } from '@nestjs/common';
import {
  ApiErrorCode,
  CONTACT_EMAIL_MAX_LENGTH,
  CONTACT_MESSAGE_MAX_LENGTH,
  CONTACT_MESSAGES_PER_WINDOW,
  CONTACT_NAME_MAX_LENGTH,
  CONTACT_PHONE_MAX_LENGTH,
  type ContactMessage,
  type SendContactMessagePayload,
} from '@wayfinder/domain';
import {
  type ApiResponse,
  cookieValues,
  type HttpMethod,
  useTestApp,
} from '../../testing/test-app';
import { useTestDatabase } from '../../testing/test-database';
import { TEST_DATA_ENCRYPTION_KEY } from '../../testing/test-secrets';
import { AdminAccountsService } from '../auth/admin-accounts.service';
import { AdminUserEntity } from '../auth/models';
import { SystemClock } from '../common/clock';
import { DataCipher } from '../common/data-cipher';

const EMAIL = 'owner@example.com';
const PASSWORD = 'correct horse battery staple';
const SOME_ID = '7d3c1f9e-8a52-4b7e-9c11-2f6a0d4e5b83';

const TYPED = {
  name: 'Ada Example',
  email: 'ada@example.com',
  phone: '555 0100',
  message: 'Could you build a booking app for our hall?',
};

describe('contact messages API', () => {
  const database = useTestDatabase();
  const { send, newClientIp } = useTestApp(database);
  let adminCookies: Record<string, string>;

  // The access token is a signed cookie, so it outlives the per-test truncation of admin_users.
  beforeAll(async () => {
    await new AdminAccountsService(
      database.dataSource.getRepository(AdminUserEntity),
      new DataCipher(TEST_DATA_ENCRYPTION_KEY),
      new SystemClock(),
    ).createAdmin(EMAIL, PASSWORD);
    const signedIn = await send('POST', '/auth/login', {
      body: { email: EMAIL, password: PASSWORD },
    });
    adminCookies = cookieValues(signedIn.setCookies);
  });

  function sendMessage(
    overrides: Partial<SendContactMessagePayload> = {},
    clientIp?: string,
  ): Promise<ApiResponse> {
    return send('POST', '/contact-messages', {
      body: { ...TYPED, ...overrides },
      clientIp,
    });
  }

  async function listMessages(): Promise<ContactMessage[]> {
    const response = await send('GET', '/admin/contact-messages', {
      cookies: adminCookies,
    });
    expect(response.status).toBe(200);
    return response.body as ContactMessage[];
  }

  async function countRows(): Promise<number> {
    const [{ count }] = await database.dataSource.query(
      'SELECT count(*)::int AS count FROM contact_messages',
    );
    return count;
  }

  describe('sending', () => {
    it('accepts a message, tells the sender nothing back, and shows it to the admin unread', async () => {
      const response = await sendMessage();

      expect(response.status).toBe(201);
      expect(response.body).toBeNull();
      expect(await listMessages()).toEqual([
        {
          ...TYPED,
          id: expect.any(String),
          isReadable: true,
          receivedAt: expect.any(String),
          isRead: false,
          isArchived: false,
        },
      ]);
    });

    it('accepts a message without a phone number', async () => {
      expect((await sendMessage({ phone: undefined })).status).toBe(201);
      expect((await sendMessage({ phone: '' })).status).toBe(201);

      const messages = await listMessages();
      expect(messages).toHaveLength(2);
      for (const message of messages) {
        expect(message).not.toHaveProperty('phone');
      }
    });

    it('accepts every field at its longest', async () => {
      const response = await sendMessage({
        name: 'é'.repeat(CONTACT_NAME_MAX_LENGTH),
        phone: '5'.repeat(CONTACT_PHONE_MAX_LENGTH),
        message: '语'.repeat(CONTACT_MESSAGE_MAX_LENGTH),
      });

      expect(response.status).toBe(201);
    });

    it.each([
      ['no name', { name: undefined }],
      ['a blank name', { name: '   ' }],
      ['a name too long', { name: 'x'.repeat(CONTACT_NAME_MAX_LENGTH + 1) }],
      ['no email', { email: undefined }],
      ['an email that is not one', { email: 'ada at example' }],
      [
        'an email too long',
        { email: `ada@${'x'.repeat(CONTACT_EMAIL_MAX_LENGTH)}.example.com` },
      ],
      [
        'a phone number too long',
        { phone: '5'.repeat(CONTACT_PHONE_MAX_LENGTH + 1) },
      ],
      ['no message', { message: undefined }],
      ['a blank message', { message: '\n \n' }],
      [
        'a message too long',
        { message: 'x'.repeat(CONTACT_MESSAGE_MAX_LENGTH + 1) },
      ],
      ['a field the contract does not have', { isRead: true }],
    ])('refuses %s with its reason', async (_case, overrides) => {
      const response = await sendMessage(overrides);

      expect(response.status).toBe(400);
      expect(response.body).toEqual({
        code: ApiErrorCode.ValidationFailed,
        message: 'Validation failed',
        details: { errors: expect.arrayContaining([expect.any(String)]) },
      });
      expect(await countRows()).toBe(0);
    });

    it('refuses a message that is not JSON, as a cross-site form would send it', async () => {
      const response = await send('POST', '/contact-messages', {
        contentType: 'application/x-www-form-urlencoded',
        body: 'name=Ada&email=ada%40example.com&message=Hello',
      });

      expect(response.status).toBe(415);
      expect(response.body).toEqual(
        expect.objectContaining({ code: ApiErrorCode.UnsupportedMedia }),
      );
      expect(await countRows()).toBe(0);
    });

    it('answers a filled trap field exactly as success, and stores nothing', async () => {
      const accepted = await sendMessage();
      const trapped = await sendMessage({ subject: 'Cheap watches' });

      expect(trapped).toEqual(accepted);
      expect(await countRows()).toBe(1);
    });

    it('stores a message whose trap field was sent empty', async () => {
      await sendMessage({ subject: '' });

      expect(await countRows()).toBe(1);
    });

    it('refuses one visitor too many messages, and still hears from another', async () => {
      const flooder = newClientIp();
      for (let sent = 0; sent < CONTACT_MESSAGES_PER_WINDOW; sent++) {
        expect((await sendMessage({}, flooder)).status).toBe(201);
      }

      const refused = await sendMessage({}, flooder);

      expect(refused.status).toBe(429);
      expect(refused.body).toEqual(
        expect.objectContaining({ code: ApiErrorCode.RateLimited }),
      );
      expect(await countRows()).toBe(CONTACT_MESSAGES_PER_WINDOW);
      expect((await sendMessage()).status).toBe(201);
    });
  });

  describe('privacy', () => {
    it('leaves nothing the sender typed readable in the database', async () => {
      await sendMessage();

      const [row] = await database.dataSource.query(
        'SELECT * FROM contact_messages',
      );
      const stored = JSON.stringify(row);
      for (const typed of Object.values(TYPED)) {
        expect(stored).not.toContain(typed);
        expect(stored).not.toContain(Buffer.from(typed).toString('base64'));
      }
    });

    it('logs nothing the sender typed when a message is refused or cannot be stored', async () => {
      const logged: unknown[] = [];
      const record = (...entry: unknown[]): boolean => logged.push(entry) > 0;
      for (const level of ['log', 'warn', 'error', 'debug'] as const) {
        vi.spyOn(Logger.prototype, level).mockImplementation(record);
      }
      vi.spyOn(process.stdout, 'write').mockImplementation(record);
      vi.spyOn(process.stderr, 'write').mockImplementation(record);

      const invalid = await sendMessage({ email: `${TYPED.email} typo` });
      const malformed = await send('POST', '/contact-messages', {
        body: `{"name":"${TYPED.name}","message":${TYPED.message}}`,
      });
      const unstorable = await whileMessagesCannotBeStored(() => sendMessage());

      expect([invalid.status, malformed.status, unstorable.status]).toEqual([
        400, 400, 500,
      ]);
      const everythingLogged = JSON.stringify(logged);
      expect(everythingLogged).toContain('contact_messages');
      for (const typed of Object.values(TYPED)) {
        expect(everythingLogged).not.toContain(typed);
      }
    });

    async function whileMessagesCannotBeStored(
      request: () => Promise<ApiResponse>,
    ): Promise<ApiResponse> {
      const { dataSource } = database;
      await dataSource.query('ALTER TABLE contact_messages RENAME TO hidden');
      try {
        return await request();
      } finally {
        await dataSource.query('ALTER TABLE hidden RENAME TO contact_messages');
      }
    }

    it.each<[HttpMethod, string]>([
      ['GET', '/admin/contact-messages'],
      ['PATCH', `/admin/contact-messages/${SOME_ID}`],
      ['DELETE', `/admin/contact-messages/${SOME_ID}`],
    ])('refuses %s %s without a session', async (method, path) => {
      const response = await send(method, path, {
        body: method === 'GET' ? undefined : {},
      });

      expect(response.status).toBe(401);
      expect(response.body).toEqual(
        expect.objectContaining({ code: ApiErrorCode.Unauthorized }),
      );
    });

    it.each(['/admin/contact-messages', '/admin/projects'])(
      'tells the browser to keep no copy of %s',
      async (path) => {
        const signedIn = await send('GET', path, { cookies: adminCookies });
        const signedOut = await send('GET', path);

        expect([signedIn.status, signedOut.status]).toEqual([200, 401]);
        expect(signedIn.cacheControl).toBe('no-store');
        expect(signedOut.cacheControl).toBe('no-store');
      },
    );

    it('offers visitors no way to read messages', async () => {
      expect((await send('GET', '/contact-messages')).status).toBe(404);
    });
  });

  describe('managing', () => {
    async function receiveMessage(): Promise<ContactMessage> {
      await sendMessage();
      const [message] = await listMessages();
      return message;
    }

    it('marks a message read, and archives it', async () => {
      const { id } = await receiveMessage();

      const read = await send('PATCH', `/admin/contact-messages/${id}`, {
        cookies: adminCookies,
        body: { isRead: true },
      });
      const archived = await send('PATCH', `/admin/contact-messages/${id}`, {
        cookies: adminCookies,
        body: { isArchived: true },
      });

      expect(read.status).toBe(200);
      expect(read.body).toEqual(
        expect.objectContaining({ ...TYPED, isRead: true, isArchived: false }),
      );
      expect(archived.body).toEqual(
        expect.objectContaining({ isRead: true, isArchived: true }),
      );
    });

    it.each([
      ['a flag that is not one', { isRead: 'yes' }],
      ['a null flag', { isArchived: null }],
      ['a change to what the sender wrote', { message: 'Edited' }],
    ])('refuses %s', async (_case, body) => {
      const { id } = await receiveMessage();

      const response = await send('PATCH', `/admin/contact-messages/${id}`, {
        cookies: adminCookies,
        body,
      });

      expect(response.status).toBe(400);
    });

    it('deletes a message for good', async () => {
      const { id } = await receiveMessage();

      const deleted = await send('DELETE', `/admin/contact-messages/${id}`, {
        cookies: adminCookies,
      });

      expect(deleted.status).toBe(204);
      expect(await countRows()).toBe(0);
    });

    it('answers normally for a message it cannot decrypt, until it is deleted', async () => {
      const { id } = await receiveMessage();
      await sendMessage();
      await database.dataSource.query(
        "UPDATE contact_messages SET encrypted_name = 'damaged' WHERE id = $1",
        [id],
      );
      const path = `/admin/contact-messages/${id}`;

      const listed = await listMessages();
      const read = await send('PATCH', path, {
        cookies: adminCookies,
        body: { isRead: true },
      });
      const deleted = await send('DELETE', path, { cookies: adminCookies });

      expect(listed.map(({ isReadable }) => isReadable)).toEqual([true, false]);
      expect(read.status).toBe(200);
      expect(read.body).toEqual({
        id,
        isReadable: false,
        receivedAt: expect.any(String),
        isRead: true,
        isArchived: false,
      });
      expect(deleted.status).toBe(204);
      expect(await listMessages()).toHaveLength(1);
    });

    it('rejects an id that is not a UUID before touching the database', async () => {
      const response = await send('DELETE', '/admin/contact-messages/nope', {
        cookies: adminCookies,
      });

      expect(response.status).toBe(400);
    });
  });
});
