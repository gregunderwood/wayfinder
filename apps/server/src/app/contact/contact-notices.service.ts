import type { Repository } from 'typeorm';
import type { Clock } from '../common/clock';
import type { ContactMessageEntity } from './models';

interface NoticeLimit {
  windowHours: number;
  mostNotices: number;
}

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;

export const NOTICE_LIMITS: readonly NoticeLimit[] = [
  { windowHours: 1, mostNotices: 3 },
  { windowHours: 24, mostNotices: 10 },
];
const LONGEST_WINDOW_HOURS = Math.max(
  ...NOTICE_LIMITS.map(({ windowHours }) => windowHours),
);

/** Messages held back by the limits stay waiting, so the next notice counts them. */
export class ContactNoticesService {
  constructor(
    private readonly messages: Repository<ContactMessageEntity>,
    private readonly clock: Clock,
  ) {}

  async findMessagesToAnnounce(): Promise<string[]> {
    const now = this.clock.now();
    const earlierNotices = await this.readNoticeTimesSince(
      hoursBefore(now, LONGEST_WINDOW_HOURS),
    );
    if (!canSendNotice(earlierNotices, now)) {
      return [];
    }
    const waitingMessages = await this.messages
      .createQueryBuilder('message')
      .select('message.id')
      .where('message.announcedAt IS NULL')
      .andWhere('NOT message.isRead AND NOT message.isArchived')
      .orderBy('message.createdAt', 'ASC')
      .getMany();
    return waitingMessages.map(({ id }) => id);
  }

  async markAnnounced(messageIds: string[]): Promise<void> {
    await this.messages
      .createQueryBuilder()
      .update()
      .set({ announcedAt: this.clock.now() })
      .where('id = ANY(:messageIds) AND announced_at IS NULL', { messageIds })
      .execute();
  }

  // One notice marks all its messages with one time, so each distinct time is a notice.
  private async readNoticeTimesSince(earliest: Date): Promise<Date[]> {
    const notices = await this.messages
      .createQueryBuilder('message')
      .select('DISTINCT message.announcedAt', 'announcedAt')
      .where('message.announcedAt > :earliest', { earliest })
      .getRawMany<{ announcedAt: Date }>();
    return notices.map(({ announcedAt }) => announcedAt);
  }
}

export function canSendNotice(earlierNotices: Date[], now: Date): boolean {
  return NOTICE_LIMITS.every(({ windowHours, mostNotices }) => {
    const windowStart = hoursBefore(now, windowHours);
    const noticesInWindow = earlierNotices.filter(
      (noticeTime) => noticeTime > windowStart,
    );
    return noticesInWindow.length < mostNotices;
  });
}

function hoursBefore(time: Date, hours: number): Date {
  return new Date(time.getTime() - hours * MILLISECONDS_PER_HOUR);
}
