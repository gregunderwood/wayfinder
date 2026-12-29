import { Logger } from '@nestjs/common';
import { useTestDatabase } from '../../testing/test-database';
import {
  OTHER_DATA_ENCRYPTION_KEY,
  TEST_DATA_ENCRYPTION_KEY,
} from '../../testing/test-secrets';
import { AdminUserEntity } from '../auth/models';
import { ContactMessageEntity } from '../contact/models';
import { DataCipher } from './data-cipher';
import {
  requireKeyMatchesStoredData,
  StoredDataKeyMismatchError,
} from './stored-data-key';

const SENDER = 'ada@example.com';

describe('requireKeyMatchesStoredData', () => {
  const database = useTestDatabase();
  const rightCipher = new DataCipher(TEST_DATA_ENCRYPTION_KEY);
  const wrongCipher = new DataCipher(OTHER_DATA_ENCRYPTION_KEY);
  let warnings: string[];

  beforeEach(() => {
    warnings = [];
    vi.spyOn(Logger.prototype, 'warn').mockImplementation((entry: string) => {
      warnings.push(entry);
    });
  });

  function check(cipher: DataCipher): Promise<void> {
    return requireKeyMatchesStoredData(database.dataSource, cipher);
  }

  async function storeAdmin(encryptedEmail: string): Promise<void> {
    await database.dataSource
      .getRepository(AdminUserEntity)
      .insert({ encryptedEmail, passwordHash: 'unused' });
  }

  async function storeMessage(encryptedValue: string): Promise<void> {
    await database.dataSource.getRepository(ContactMessageEntity).insert({
      encryptedName: encryptedValue,
      encryptedEmail: encryptedValue,
      encryptedMessage: encryptedValue,
    });
  }

  it('passes with any key while nothing is stored', async () => {
    await expect(check(rightCipher)).resolves.toBeUndefined();
    await expect(check(wrongCipher)).resolves.toBeUndefined();
  });

  it.each([
    ['only the admin account', storeAdmin],
    ['only a contact message', storeMessage],
  ])('refuses a wrong key when %s is stored', async (_case, store) => {
    await store(rightCipher.encrypt(SENDER));

    await expect(check(wrongCipher)).rejects.toThrow(
      StoredDataKeyMismatchError,
    );
    await expect(check(rightCipher)).resolves.toBeUndefined();
    expect(warnings).toEqual([]);
  });

  it('names both keys by their ids, and shows neither a key nor a stored value', async () => {
    const storedValue = rightCipher.encrypt(SENDER);
    await storeAdmin(storedValue);

    const { message } = await check(wrongCipher).then(
      () => new Error('the wrong key passed'),
      (error: Error) => error,
    );

    expect(message).toBe(
      `DATA_ENCRYPTION_KEY does not match the stored data: it is key ${wrongCipher.keyId}, and the data was encrypted with key ${rightCipher.keyId}`,
    );
    for (const secret of [
      SENDER,
      storedValue,
      TEST_DATA_ENCRYPTION_KEY.toString('hex'),
      OTHER_DATA_ENCRYPTION_KEY.toString('hex'),
    ]) {
      expect(message).not.toContain(secret);
    }
  });

  describe('with one damaged message', () => {
    const readable = rightCipher.encrypt(SENDER);
    const damagedValues = [
      ['is not an encrypted value at all', 'damaged'],
      [
        'was changed after it was encrypted',
        `${readable.slice(0, -8)}AAAAAAA=`,
      ],
      [
        'names a key that never existed',
        readable.replace(rightCipher.keyId, '00000000'),
      ],
    ];

    it.each(damagedValues)('passes when it %s', async (_case, damaged) => {
      await storeAdmin(readable);
      await storeMessage(damaged);

      await expect(check(rightCipher)).resolves.toBeUndefined();
    });

    it.each(damagedValues)(
      'still refuses a wrong key when it %s',
      async (_case, damaged) => {
        await storeAdmin(readable);
        await storeMessage(damaged);

        await expect(check(wrongCipher)).rejects.toThrow(
          StoredDataKeyMismatchError,
        );
      },
    );

    it('passes when nothing else is stored and it names no key', async () => {
      await storeMessage('damaged');

      await expect(check(rightCipher)).resolves.toBeUndefined();
    });
  });

  it('lets the right key back in after a wrong one stored messages, and says some are lost', async () => {
    await storeAdmin(rightCipher.encrypt(SENDER));
    await storeMessage(wrongCipher.encrypt(SENDER));

    await expect(check(rightCipher)).resolves.toBeUndefined();

    expect(warnings).toEqual([expect.stringContaining(wrongCipher.keyId)]);
  });

  it('reports a database it cannot reach as that, not as a wrong key', async () => {
    await storeAdmin(rightCipher.encrypt(SENDER));
    await database.takeOffline();

    const failure = await check(wrongCipher).catch((error: unknown) => error);

    expect(failure).toBeInstanceOf(Error);
    expect(failure).not.toBeInstanceOf(StoredDataKeyMismatchError);
  });
});
