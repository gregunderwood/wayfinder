import { afterNextRender, signal, type Signal } from '@angular/core';
import { COMMUNITY_MEETING } from '../content/community';

export function hasMeetingEnded(now: Date): boolean {
  return formatDateAtMeetingPlace(now) > COMMUNITY_MEETING.date;
}

// Starts false so the browser's first render matches the HTML built before the meeting.
export function watchWhetherMeetingHasEnded(): Signal<boolean> {
  const isMeetingOver = signal(false);
  afterNextRender(() => isMeetingOver.set(hasMeetingEnded(new Date())));
  return isMeetingOver.asReadonly();
}

function formatDateAtMeetingPlace(instant: Date): string {
  // The Canadian English format is year-month-day, so dates compare as text.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: COMMUNITY_MEETING.timeZone,
  }).format(instant);
}
