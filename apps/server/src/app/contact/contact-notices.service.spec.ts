import { useTestDatabase } from '../../testing/test-database';
import { FixedClock } from '../common/clock';
import {
  canSendNotice,
  ContactNoticesService,
} from './contact-notices.service';
import { ContactMessageEntity } from './models';

const NOW = new Date('2027-01-15T12:00:00.000Z');
const ONE_MINUTE_MS = 60 * 1000;
const ONE_HOUR_MS = 60 * ONE_MINUTE_MS;

function minutesAgo(minutes: number): Date {
  return new Date(NOW.getTime() - minutes * ONE_MINUTE_MS);
}

describe('ContactNoticesService', () => {
  const database = useTestDatabase();
  let clock: FixedClock;
  let notices: ContactNoticesService;

  beforeEach(() => {
    clock = new FixedClock(NOW);
    notices = new ContactNoticesService(
      database.dataSource.getRepository(ContactMessageEntity),
      clock,
    );
  });

  async function receiveMessage(createdAt = NOW): Promise<string> {
    const { identifiers } = await database.dataSource
      .getRepository(ContactMessageEntity)
      .insert({
        encryptedName: 'ciphertext',
        encryptedEmail: 'ciphertext',
        encryptedMessage: 'ciphertext',
        createdAt,
      });
    return identifiers[0]['id'];
  }

  async function changeInAdmin(
    messageId: string,
    change: Partial<Pick<ContactMessageEntity, 'isRead' | 'isArchived'>>,
  ): Promise<void> {
    await database.dataSource
      .getRepository(ContactMessageEntity)
      .update(messageId, change);
  }

  async function announceOneMessage(): Promise<void> {
    await receiveMessage();
    await notices.markAnnounced(await notices.findMessagesToAnnounce());
  }

  it('finds every waiting message, oldest first', async () => {
    const newer = await receiveMessage(minutesAgo(1));
    const older = await receiveMessage(minutesAgo(5));

    expect(await notices.findMessagesToAnnounce()).toEqual([older, newer]);
  });

  it.each([{ isRead: true }, { isArchived: true }])(
    'leaves out a message already handled in the admin: %j',
    async (handled) => {
      await changeInAdmin(await receiveMessage(), handled);
      const unhandled = await receiveMessage();

      expect(await notices.findMessagesToAnnounce()).toEqual([unhandled]);
    },
  );

  it('marks a counted message that was read before it was marked, so making it unread again sends nothing', async () => {
    const messageId = await receiveMessage();
    const counted = await notices.findMessagesToAnnounce();
    await changeInAdmin(messageId, { isRead: true });

    await notices.markAnnounced(counted);
    await changeInAdmin(messageId, { isRead: false });

    expect(await notices.findMessagesToAnnounce()).toEqual([]);
  });

  it('keeps finding a message until it is marked, so a failed notice is retried', async () => {
    const messageId = await receiveMessage();

    await notices.findMessagesToAnnounce();

    expect(await notices.findMessagesToAnnounce()).toEqual([messageId]);
  });

  it('marks only the messages the notice counted, not one that arrived meanwhile', async () => {
    await receiveMessage();
    const counted = await notices.findMessagesToAnnounce();
    const arrivedMeanwhile = await receiveMessage();

    await notices.markAnnounced(counted);

    expect(await notices.findMessagesToAnnounce()).toEqual([arrivedMeanwhile]);
  });

  it('keeps the first time when the same messages are marked again', async () => {
    const messageId = await receiveMessage();
    await notices.markAnnounced([messageId]);
    clock.advanceBy(ONE_HOUR_MS);

    await notices.markAnnounced([messageId]);

    const message = await database.dataSource
      .getRepository(ContactMessageEntity)
      .findOneByOrFail({ id: messageId });
    expect(message.announcedAt).toEqual(NOW);
  });

  it('ignores a message deleted before it was marked', async () => {
    const messageId = await receiveMessage();
    await database.dataSource
      .getRepository(ContactMessageEntity)
      .delete({ id: messageId });

    await expect(notices.markAnnounced([messageId])).resolves.toBeUndefined();
  });

  it('holds a flood back after three notices, then announces it all at once', async () => {
    for (let sentNotices = 0; sentNotices < 3; sentNotices++) {
      await announceOneMessage();
      clock.advanceBy(ONE_MINUTE_MS);
    }
    const held = [await receiveMessage(), await receiveMessage()];

    expect(await notices.findMessagesToAnnounce()).toEqual([]);

    clock.advanceBy(ONE_HOUR_MS);
    expect((await notices.findMessagesToAnnounce()).sort()).toEqual(
      held.sort(),
    );
  });

  it('still counts a notice towards the limits once its message was read', async () => {
    for (let sentNotices = 0; sentNotices < 3; sentNotices++) {
      await announceOneMessage();
      clock.advanceBy(ONE_MINUTE_MS);
    }
    await database.dataSource
      .getRepository(ContactMessageEntity)
      .update({ isRead: false }, { isRead: true });
    await receiveMessage();

    expect(await notices.findMessagesToAnnounce()).toEqual([]);
  });

  it('holds back an eleventh notice until the first is a day old', async () => {
    for (let sentNotices = 0; sentNotices < 10; sentNotices++) {
      await announceOneMessage();
      clock.advanceBy(ONE_HOUR_MS);
    }
    const held = await receiveMessage();

    clock.advanceBy(14 * ONE_HOUR_MS - 1);
    expect(await notices.findMessagesToAnnounce()).toEqual([]);

    clock.advanceBy(1);
    expect(await notices.findMessagesToAnnounce()).toEqual([held]);
  });

  it('counts one notice for many messages as one', async () => {
    for (let received = 0; received < 5; received++) {
      await receiveMessage();
    }
    await notices.markAnnounced(await notices.findMessagesToAnnounce());
    const next = await receiveMessage();

    expect(await notices.findMessagesToAnnounce()).toEqual([next]);
  });
});

describe('canSendNotice', () => {
  it.each([
    ['none were sent', [], true],
    ['two were sent this hour', [1, 2], true],
    ['three were sent this hour', [1, 2, 59], false],
    ['one of three has just left the hour', [1, 2, 60], true],
    [
      'nine were sent today',
      [70, 140, 210, 280, 350, 420, 490, 560, 630],
      true,
    ],
    [
      'ten were sent today',
      [70, 140, 210, 280, 350, 420, 490, 560, 630, 1439],
      false,
    ],
    [
      'one of ten has just left the day',
      [70, 140, 210, 280, 350, 420, 490, 560, 630, 1440],
      true,
    ],
  ])('when %s', (_case, sentMinutesAgo, expected) => {
    expect(canSendNotice(sentMinutesAgo.map(minutesAgo), NOW)).toBe(expected);
  });
});
