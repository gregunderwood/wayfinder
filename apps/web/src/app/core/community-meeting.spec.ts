import {
  COMMUNITY_MEETING,
  COMMUNITY_POINTER,
  MEETING_STARTS_AT,
} from '../content/community';
import { hasMeetingEnded } from './community-meeting';

const LAST_MINUTE_OF_MEETING_DAY = new Date('2027-01-12T23:59:00-07:00');
const AFTER_MEETING_DAY = new Date('2027-01-13T01:00:00-07:00');

describe('community meeting', () => {
  it('is still announced until its day ends in Pacific time, though it is already tomorrow in UTC', () => {
    expect(hasMeetingEnded(LAST_MINUTE_OF_MEETING_DAY)).toBe(false);
  });

  it('is over once the next day starts in Pacific time', () => {
    expect(hasMeetingEnded(AFTER_MEETING_DAY)).toBe(true);
  });

  it('is written out with the same date that decides when it is over', () => {
    const meetingDay = new Date(`${COMMUNITY_MEETING.date}T12:00:00Z`);
    const format = (options: Intl.DateTimeFormatOptions): string =>
      new Intl.DateTimeFormat('en-US', {
        ...options,
        timeZone: 'UTC',
      }).format(meetingDay);
    const writtenDate = format({ dateStyle: 'full' });

    expect(COMMUNITY_MEETING.when).toContain(writtenDate);
    expect(COMMUNITY_MEETING.poster.alt).toContain(writtenDate);
    expect(COMMUNITY_POINTER.linkTextBeforeMeeting).toContain(
      format({ month: 'long', day: 'numeric' }),
    );
  });

  it('is written out with the same start time that search engines are told', () => {
    const writtenTime = new Intl.DateTimeFormat('en-US', {
      timeStyle: 'short',
      timeZone: 'UTC',
    })
      .format(new Date(`${MEETING_STARTS_AT}Z`))
      // Newer locale data puts a narrow no-break space before PM.
      .replace(/\s/g, ' ');

    expect(COMMUNITY_MEETING.when).toContain(writtenTime);
    expect(COMMUNITY_MEETING.poster.alt).toContain(writtenTime);
  });
});
