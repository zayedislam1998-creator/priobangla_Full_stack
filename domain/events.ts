import type { MediaAlbumRecord, MediaFileRecord } from './media';

export const defaultEventTimeZone = 'America/New_York';
export type EventMode = 'all' | 'upcoming' | 'recent' | 'year';
export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface EventRecord {
  id: string;
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt: string | null;
  timeZone: string;
  status: EventStatus;
  cover: MediaFileRecord | null;
  albums: MediaAlbumRecord[];
}

export interface EventDraft {
  title: string;
  description: string;
  location: string;
  startLocal: string;
  endLocal: string;
  timeZone: string;
  status: EventStatus;
  coverId: string | null;
  albumIds: string[];
}

function dateParts(date: Date, timeZone: string) {
  return Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date).map(part => [part.type, part.value]));
}

export function eventLocalTime(timestamp: string | Date, timeZone: string) {
  const { year, month, day, hour, minute } = dateParts(new Date(timestamp), timeZone);
  return year.padStart(4, '0') + '-' + month + '-' + day + 'T' + hour + ':' + minute;
}

export function eventDateLabel(event: Pick<EventRecord, 'startsAt' | 'endsAt' | 'timeZone'>) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: event.timeZone, dateStyle: 'medium', timeStyle: 'short',
  });
  const start = new Date(event.startsAt);
  const end = event.endsAt ? new Date(event.endsAt) : null;
  return (end ? formatter.formatRange(start, end) : formatter.format(start)) + ' (' + event.timeZone + ')';
}
