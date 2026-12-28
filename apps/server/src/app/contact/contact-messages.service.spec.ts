import { NotFoundException } from '@nestjs/common';
import type { SendContactMessagePayload } from '@wayfinder/domain';
import { useTestDatabase } from '../../testing/test-database';
import {
  OTHER_DATA_ENCRYPTION_KEY,
  TEST_DATA_ENCRYPTION_KEY,
} from '../../testing/test-secrets';
import { DataCipher } from '../common/data-cipher';
import { ContactMessagesService } from './contact-messages.service';
import { ContactMessageEntity } from './models';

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

    expect(listed.map(({ message }) => message)).toEqual([
      'third',
      'second',
      'first',
    ]);
  });

  it('returns markup exactly as it was typed', async () => {
    const message = '<img src=x onerror=alert(1)>\n**not bold**';
    await messages.receive(aMessage({ message }));

    const [listed] = await messages.listNewestFirst();

    expect(listed.message).toBe(message);
  });

  it('cannot read a message with another key', async () => {
    await receiveOne();

    await expect(
      serviceUsing(OTHER_DATA_ENCRYPTION_KEY).listNewestFirst(),
    ).rejects.toThrow('Value was encrypted with key');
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
