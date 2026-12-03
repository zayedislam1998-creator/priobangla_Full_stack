import assert from 'node:assert/strict';
import test from 'node:test';
import { parseEventTime } from '../server/event-time.ts';
import { eventLocalTime } from '../domain/events.ts';

test('event times preserve the selected local date and apply seasonal offsets', () => {
  const zone = 'America/New_York';
  const winter = parseEventTime('2026-12-31T23:30', zone, 'start');
  assert.equal(winter.toISOString(), '2027-01-01T04:30:00.000Z');
  assert.equal(eventLocalTime(winter, zone), '2026-12-31T23:30');
  assert.equal(parseEventTime('2026-07-15T10:00', zone, 'start').toISOString(), '2026-07-15T14:00:00.000Z');
  assert.equal(parseEventTime('2026-07-15T10:00', 'Asia/Dhaka', 'start').toISOString(), '2026-07-15T04:00:00.000Z');
});

test('invalid dates and clock-change gaps or overlaps are rejected', () => {
  assert.throws(() => parseEventTime('2026-02-30T10:00', 'UTC', 'start'), /valid start date/);
  for (const time of ['2026-03-08T02:30', '2026-11-01T01:30']) {
    assert.throws(() => parseEventTime(time, 'America/New_York', 'start'), /skipped or repeated/);
  }
});
