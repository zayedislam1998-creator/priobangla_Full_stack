import { eventLocalTime } from '../domain/events.ts';
import { MediaError } from './media-http.ts';

export function parseEventTime(value: unknown, zone: string, label: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) || value.slice(0, 4) < '1900') {
    throw new MediaError(400, 'Enter a valid ' + label + ' date and time.');
  }
  const asUtc = Date.parse(value + ':00Z');
  if (!Number.isFinite(asUtc) || new Date(asUtc).toISOString().slice(0, 16) !== value) {
    throw new MediaError(400, 'Enter a valid ' + label + ' date and time.');
  }

  // Read the offsets on both sides of a possible local clock change.
  const candidates = new Set<number>();
  for (const days of [-1, 0, 1]) {
    const sample = asUtc + days * 86400000;
    const localSample = Date.parse(eventLocalTime(new Date(sample), zone) + ':00Z');
    if (!Number.isFinite(localSample)) continue;
    const candidate = asUtc - (localSample - sample);
    if (eventLocalTime(new Date(candidate), zone) === value) candidates.add(candidate);
  }
  if (candidates.size !== 1) {
    throw new MediaError(400, 'The ' + label + ' time is skipped or repeated by a timezone change. Choose a different time.');
  }
  return new Date([...candidates][0]);
}
