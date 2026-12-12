import { createEvent, type DateArray } from 'ics';

export interface CalendarEventInput {
  id: string;
  title: string;
  description?: string | null;
  location?: string | null;
  startsAt: string | Date;
  endsAt?: string | Date | null;
  url?: string | null;
}

function toUtcDateArray(input: Date): DateArray {
  return [
    input.getUTCFullYear(),
    input.getUTCMonth() + 1,
    input.getUTCDate(),
    input.getUTCHours(),
    input.getUTCMinutes(),
  ];
}

function toGoogleUtcStamp(input: Date): string {
  return input.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildGoogleCalendarUrl(event: CalendarEventInput): string {
  const start = new Date(event.startsAt);
  const end = event.endsAt ? new Date(event.endsAt) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${toGoogleUtcStamp(start)}/${toGoogleUtcStamp(end)}`,
  });
  if (event.description) params.set('details', event.description.slice(0, 1000));
  if (event.location) params.set('location', event.location);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildGoogleMapsUrl(addressOrLocation: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressOrLocation)}`;
}

export function buildEventIcsContent(event: CalendarEventInput): string {
  const start = new Date(event.startsAt);
  const end = event.endsAt ? new Date(event.endsAt) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const { error, value } = createEvent({
    uid: `event-${event.id}@priobangla.org`,
    title: event.title,
    description: event.description ?? undefined,
    location: event.location ?? undefined,
    url: event.url ?? undefined,
    start: toUtcDateArray(start),
    startInputType: 'utc',
    startOutputType: 'utc',
    end: toUtcDateArray(end),
    endInputType: 'utc',
    endOutputType: 'utc',
    status: 'CONFIRMED',
    productId: 'priobangla.org/events',
  });
  if (error || !value) {
    throw error ?? new Error('Unable to generate calendar invite.');
  }
  return value;
}
