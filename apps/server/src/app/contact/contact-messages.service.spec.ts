import { Logger, NotFoundException } from '@nestjs/common';
import type {
  ContactMessage,
  SendContactMessagePayload,
} from '@wayfinder/domain';
import { useTestDatabase } from '../../testing/test-database';
import {
  OTHER_DATA_ENCRYPTION_KEY,
  TEST_DATA_ENCRYPTION_KEY,
} from '../../testing/test-secrets';
import { DataCipher } from '../common/data-cipher';
import { ContactMessagesService } from './contact-messages.service';
import { ContactMessageEntity } from './models';

const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/;
const MISSING_ID = '7d3c1f9e-8a52-4b7e-9c11-2f6a0d4e5b83';

function aMessage(
  overrides: Partial<SendContactMessagePayload> = {},
): SendContactMessagePayload {
  return {
    name: 'Ada Example',
    email: 'ada@example.com',
    message: 'Hello',
    ...overrides,
  };
}

describe('ContactMessagesService', () => {
  const database = useTestDatabase();
  let messages: ContactMessagesService;

  beforeEach(() => {
    messages = serviceUsing(TEST_DATA_ENCRYPTION_KEY);
  });

  function serviceUsing(encryptionKey: Buffer): ContactMessagesService {
    return new ContactMessagesService(
      database.dataSource.getRepository(ContactMessageEntity),
      new DataCipher(encryptionKey),
    );
  }

  async function receiveOne(): Promise<string> {
    await messages.receive(aMessage());
    const [{ id }] = await messages.listNewestFirst();
    return id;
  }

  it('lists the newest message first', async () => {
    for (const message of ['first', 'second', 'third']) {
      await messages.receive(aMessage({ message }));
    }

    const listed = await messages.listNewestFirst();

    expect(listed).toEqual(
      ['third', 'second', 'first'].map((message) =>
        expect.objectContaining({ message }),
      ),
    );
  });

  it('returns markup exactly as it was typed', async () => {
    const message = '<img src=x onerror=alert(1)>\n**not bold**';
    await messages.receive(aMessage({ message }));

    const [listed] = await messages.listNewestFirst();

    expect(listed).toEqual(expect.objectContaining({ message }));
  });

  describe('with a message it cannot decrypt', () => {
    let logged: string[];

    beforeEach(() => {
      logged = [];
      vi.spyOn(Logger.prototype, 'error').mockImplementation((entry) => {
        logged.push(String(entry));
      });
    });

    async function receiveUnreadable(): Promise<string> {
      await serviceUsing(OTHER_DATA_ENCRYPTION_KEY).receive(aMessage());
      const [{ id }] = await messages.listNewestFirst();
      logged = [];
      return id;
    }

    function unreadable(id: string): ContactMessage {
      return {
        id,
        isReadable: false,
        receivedAt: expect.stringMatching(ISO_TIMESTAMP),
        isRead: false,
        isArchived: false,
      };
    }

    it('lists it as unreadable among the ones it can read', async () => {
      await messages.receive(aMessage({ message: 'before' }));
      const id = await receiveUnreadable();
      await messages.receive(aMessage({ message: 'after' }));

      expect(await messages.listNewestFirst()).toEqual([
        expect.objectContaining({ isReadable: true, message: 'after' }),
        unreadable(id),
        expect.objectContaining({ isReadable: true, message: 'before' }),
      ]);
    });

    it.each([
      'encrypted_name',
      'encrypted_email',
      'encrypted_phone',
      'encrypted_message',
    ])(
      'logs only its id and the kind of failure when %s is damaged',
      async (column) => {
        await messages.receive(aMessage({ phone: '555 0100' }));
        const [{ id }] = await messages.listNewestFirst();
        await database.dataSource.query(
          `UPDATE contact_messages SET ${column} = 'damaged'`,
        );

        expect(await messages.listNewestFirst()).toEqual([unreadable(id)]);
        expect(logged).toEqual([
          `Contact message ${id} cannot be decrypted: unknown format`,
        ]);
      },
    );

    it('says when the key is the reason', async () => {
      const id = await receiveUnreadable();

      await messages.listNewestFirst();

      expect(logged).toEqual([
        `Contact message ${id} cannot be decrypted: wrong key`,
      ]);
    });

    it('still marks it read, archives it and deletes it', async () => {
      const id = await receiveUnreadable();

      const changed = await messages.update(id, {
        isRead: true,
        isArchived: true,
      });

      expect(changed).toEqual({
        ...unreadable(id),
        isRead: true,
        isArchived: true,
      });
      await messages.remove(id);
      expect(await messages.listNewestFirst()).toEqual([]);
    });

    it('does not pass another fault off as an unreadable message', async () => {
      await receiveOne();
      vi.spyOn(DataCipher.prototype, 'decrypt').mockImplementation(() => {
        throw new TypeError('a programming mistake');
      });

      await expect(messages.listNewestFirst()).rejects.toThrow(TypeError);
    });
  });

  it('changes only the flag it is given, in either direction', async () => {
    const id = await receiveOne();

    await messages.update(id, { isRead: true });
    await messages.update(id, { isArchived: true });
    const restored = await messages.update(id, { isArchived: false });

    expect(restored).toEqual(
      expect.objectContaining({ isRead: true, isArchived: false }),
    );
  });

  it('leaves a message alone when given nothing to change', async () => {
    const id = await receiveOne();
    const [before] = await messages.listNewestFirst();

    expect(await messages.update(id, {})).toEqual(before);
  });

  it('answers an unknown id with a 404', async () => {
    await expect(
      messages.update(MISSING_ID, { isRead: true }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(messages.remove(MISSING_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
