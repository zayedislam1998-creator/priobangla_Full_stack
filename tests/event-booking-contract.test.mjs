import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bookingSubmissionSchema, holdRequestSchema, remainingEventSpots } from '../domain/eventBookings.ts';
import { createEventGadgetConfig, normalizeEventGadgetConfig } from '../domain/eventGadgets.ts';
import { getUsCitiesByState, getUsStates } from '../services/usGeoService.ts';
import { buildEventIcsContent, buildGoogleCalendarUrl } from '../services/eventCalendarService.ts';
import { generateQrDataUrl } from '../services/eventQrService.ts';
import { HOME_GADGET_CATALOG } from '../services/homeGadgetCatalog.ts';

test('event booking schema validates US ZIP, attendee info, and items', () => {
  const valid = bookingSubmissionSchema.safeParse({
    fullName: 'Arif Rahman',
    email: 'arif@example.com',
    phone: '5715550199',
    zipCode: '22204',
    city: 'Arlington',
    stateCode: 'VA',
    stateName: 'Virginia',
    generalItems: [{ tierId: '11111111-1111-4111-8111-111111111111', quantity: 2 }],
  });
  assert.equal(valid.success, true);

  const invalidZip = bookingSubmissionSchema.safeParse({
    fullName: 'Arif Rahman',
    email: 'arif@example.com',
    phone: '5715550199',
    zipCode: 'ABC',
    city: 'Arlington',
    stateCode: 'VA',
    stateName: 'Virginia',
    generalItems: [{ tierId: '11111111-1111-4111-8111-111111111111', quantity: 2 }],
  });
  assert.equal(invalidZip.success, false);

  const holdValid = holdRequestSchema.safeParse({
    holdSessionId: 'sess-1234',
    venueUnitIds: ['11111111-1111-4111-8111-111111111111'],
  });
  assert.equal(holdValid.success, true);
});

test('remainingEventSpots respects totalCapacity and tier sum', () => {
  assert.equal(remainingEventSpots({
    totalCapacity: 50,
    reservedTotal: 12,
    tiers: [
      { quantityTotal: 30, quantitySold: 10, isActive: true },
      { quantityTotal: 40, quantitySold: 2, isActive: true },
    ],
  }), 38);
  assert.equal(remainingEventSpots({
    totalCapacity: 100,
    reservedTotal: 10,
    tiers: [{ quantityTotal: 20, quantitySold: 15, isActive: true }],
  }), 5);
});

test('US Geo service returns all US states and cities', () => {
  const states = getUsStates();
  assert.ok(states.length >= 50);
  assert.ok(states.some(s => s.code === 'VA' && s.name === 'Virginia'));
  const cities = getUsCitiesByState('VA');
  assert.ok(cities.length > 0);
});

test('Calendar ICS and QR services generate valid outputs', async () => {
  const url = buildGoogleCalendarUrl({
    id: 'evt-1',
    title: 'Prio Bangla Festival',
    location: 'Arlington, VA',
    startsAt: '2027-10-02T15:00:00Z',
  });
  assert.ok(url.includes('calendar.google.com'));
  const ics = buildEventIcsContent({
    id: 'evt-1',
    title: 'Prio Bangla Festival',
    location: 'Arlington, VA',
    startsAt: '2027-10-02T15:00:00Z',
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  const qr = await generateQrDataUrl('PB-TEST-123', 120);
  assert.ok(qr.startsWith('data:image/png;base64,'));
});

test('Event Showcase gadget is registered in catalog, CMS, frames, and delete guard', () => {
  const def = HOME_GADGET_CATALOG.find(g => g.id === 'event-showcase');
  assert.equal(def?.codePrefix, 'E-SHOWCASE');
  const cfg = normalizeEventGadgetConfig(createEventGadgetConfig(1));
  assert.equal(cfg.designStyle, 'compact-overhang-booking');

  const cms = fs.readFileSync('server/local-cms.ts', 'utf8');
  assert.ok(cms.includes("'event-gadget'"));
  const links = fs.readFileSync('server/gadget-links.ts', 'utf8');
  assert.ok(links.includes("'event-gadget'"));
  const schema = fs.readFileSync('prisma/migrations/20261212140000_event_ticket_booking_engine/migration.sql', 'utf8');
  assert.ok(schema.includes('EventBookingItem_active_unit_uidx'));
});
