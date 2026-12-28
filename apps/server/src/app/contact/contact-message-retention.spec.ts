import { Logger } from '@nestjs/common';
import { useTestDatabase } from '../../testing/test-database';
import { TEST_DATA_ENCRYPTION_KEY } from '../../testing/test-secrets';
import { FixedClock } from '../common/clock';
import { DataCipher } from '../common/data-cipher';
import {
  ContactMessageRetention,
  SWEEP_INTERVAL_MS,
} from './contact-message-retention';
import { ContactMessageEntity } from './models';

const NOW = new Date('2027-12-28T12:00:00.000Z');
const TWELVE_MONTHS_AGO = new Date('2026-12-28T12:00:00.000Z');
const LESS_THAN_TWELVE_MONTHS_AGO = new Date('2026-12-28T12:00:00.001Z');

describe('ContactMessageRetention', () => {
  const database = useTestDatabase();
  const cipher = new DataCipher(TEST_DATA_ENCRYPTION_KEY);
  let clock: FixedClock;
  let retention: ContactMessageRetention;
  let logged: string[];

  beforeEach(() => {
    logged = [];
    for (const level of ['log', 'error'] as const) {
      vi.spyOn(Logger.prototype, level).mockImplementation((entry: string) => {
        logged.push(entry);
      });
    }
    clock = new FixedClock(NOW);
    retention = new ContactMessageRetention(
      database.dataSource.getRepository(ContactMessageEntity),
      clock,
    );
  });

  afterEach(async () => {
    await retention.onModuleDestroy();
    vi.useRealTimers();
  });

  async function receiveMessage(
    name: string,
    createdAt: Date,
    isArchived = false,
  ): Promise<void> {
    await database.dataSource.getRepository(ContactMessageEntity).insert({
      encryptedName: cipher.encrypt(name),
      encryptedEmail: cipher.encrypt('ada@example.com'),
      encryptedMessage: cipher.encrypt('Hello'),
      isArchived,
      createdAt,
    });
  }

  async function namesLeft(): Promise<string[]> {
    const messages = await database.dataSource
      .getRepository(ContactMessageEntity)
      .find({ order: { createdAt: 'ASC' } });
    return messages.map(({ encryptedName }) => cipher.decrypt(encryptedName));
  }

  it('deletes a message at twelve months, and keeps one a moment younger', async () => {
    await receiveMessage('expired', TWELVE_MONTHS_AGO);
    await receiveMessage('kept', LESS_THAN_TWELVE_MONTHS_AGO);

    await retention.sweep();

    expect(await namesLeft()).toEqual(['kept']);
  });

  it('holds archived messages to the same limit', async () => {
    await receiveMessage('expired', TWELVE_MONTHS_AGO, true);
    await receiveMessage('kept', LESS_THAN_TWELVE_MONTHS_AGO, true);

    await retention.sweep();

    expect(await namesLeft()).toEqual(['kept']);
  });

  it('logs how many it deleted and nothing else, and stays quiet when none were', async () => {
    await receiveMessage('Ada Example', TWELVE_MONTHS_AGO);
    await receiveMessage('Grace Sample', TWELVE_MONTHS_AGO);

    await retention.sweep();
    await retention.sweep();

    expect(logged).toEqual(['Deleted 2 expired contact messages']);
  });

  it('sweeps when the API starts, so time spent stopped is made up', async () => {
    await receiveMessage('expired', TWELVE_MONTHS_AGO);

    retention.onApplicationBootstrap();

    await vi.waitFor(async () => expect(await namesLeft()).toEqual([]));
  });

  it('sweeps again every interval, and stops with the API', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    await receiveMessage('expires later', LESS_THAN_TWELVE_MONTHS_AGO);
    retention.onApplicationBootstrap();
    clock.advanceBy(SWEEP_INTERVAL_MS);

    vi.advanceTimersByTime(SWEEP_INTERVAL_MS);
    await retention.onModuleDestroy();

    expect(await namesLeft()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('survives a failed sweep, and deletes on the next one', async () => {
    await receiveMessage('expired', TWELVE_MONTHS_AGO);
    const { dataSource } = database;
    await dataSource.query('ALTER TABLE contact_messages RENAME TO hidden');
    await retention.sweep();
    await dataSource.query('ALTER TABLE hidden RENAME TO contact_messages');

    await retention.sweep();

    expect(logged[0]).toContain('will try again');
    expect(await namesLeft()).toEqual([]);
  });
});
