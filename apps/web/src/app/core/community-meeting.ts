import {
  afterNextRender,
  inject,
  makeStateKey,
  signal,
  TransferState,
  type Signal,
} from '@angular/core';
import { COMMUNITY_MEETING } from '../content/community';

const HAS_MEETING_ENDED = makeStateKey<boolean>('hasMeetingEnded');

export function hasMeetingEnded(now: Date): boolean {
  return formatDateAtMeetingPlace(now) > COMMUNITY_MEETING.date;
}

// For pages rendered per request: the browser reuses the server's answer, so hydration matches.
export function readWhetherMeetingHadEndedAtRender(): boolean {
  const transferState = inject(TransferState);
  const hadEnded = transferState.get(
    HAS_MEETING_ENDED,
    hasMeetingEnded(new Date()),
  );
  transferState.onSerialize(HAS_MEETING_ENDED, () => hadEnded);
  return hadEnded;
}

// For prerendered pages: starts false to match HTML built before the meeting.
export function watchWhetherMeetingHasEnded(): Signal<boolean> {
  const isMeetingOver = signal(false);
  afterNextRender(() => isMeetingOver.set(hasMeetingEnded(new Date())));
  return isMeetingOver.asReadonly();
}

function formatDateAtMeetingPlace(instant: Date): string {
  const dateParts = new Intl.DateTimeFormat('en-US', {
    timeZone: COMMUNITY_MEETING.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const readPart = (partType: Intl.DateTimeFormatPartTypes): string =>
    dateParts.find((part) => part.type === partType)?.value ?? '';
  return `${readPart('year')}-${readPart('month')}-${readPart('day')}`;
}
