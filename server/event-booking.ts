import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { bookingSubmissionSchema, holdRequestSchema, type EventBookingStatus } from '../domain/eventBookings.ts';
import { buildEventIcsContent } from '../services/eventCalendarService.ts';
import { findUsStateByCode } from '../services/usGeoService.ts';
import { getDatabase } from './database.ts';
import { requireLocalPermission, sameLocalOrigin } from './local-auth.ts';
import { body, id, json, MediaError, optionalId } from './media-http.ts';
import { rateLimit, requesterKey } from './rate-limit.ts';
import { bumpRevisions } from './sync-bus.ts';

const zipCache = new Map<string, { expiresAt: number; result: { zipCode: string; city: string; stateCode: string; stateName: string; country: 'US' } }>();

function hashLookupToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function makeBookingCode() {
  return 'PB-' + randomBytes(4).toString('hex').toUpperCase();
}

function makePassCode() {
  return 'PASS-' + randomBytes(4).toString('hex').toUpperCase();
}

function makeQrToken() {
  return randomBytes(24).toString('hex');
}

function assertEventOpenForBooking(event: {
  status: string;
  bookingMode: string;
  salesStartAt: Date | null;
  salesEndAt: Date | null;
  startsAt: Date;
  endsAt: Date | null;
  isPaid: boolean;
}) {
  if (event.status !== 'PUBLISHED') {
    throw new MediaError(410, 'This event is not open for public booking.');
  }
  if (event.bookingMode === 'DISABLED') {
    throw new MediaError(400, 'Booking is not enabled for this event.');
  }
  const now = new Date();
  if (event.salesStartAt && now < event.salesStartAt) {
    throw new MediaError(400, 'Ticket sales have not started yet.');
  }
  const cutoff = event.salesEndAt ?? event.endsAt ?? event.startsAt;
  if (now >= cutoff) {
    throw new MediaError(410, 'Booking for this event has closed.');
  }
  if (event.isPaid) {
    throw new MediaError(400, 'Online paid checkout is not enabled yet.');
  }
}

async function handleUsZipLookup(req: Request, zip: string): Promise<Response> {
  if (!/^\d{5}$/.test(zip)) throw new MediaError(400, 'Enter a valid 5-digit US ZIP code.');
  rateLimit('geo-zip:' + requesterKey(req), 40, 60 * 1000);
  const cached = zipCache.get(zip);
  if (cached && cached.expiresAt > Date.now()) {
    return json(200, { result: cached.result });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`https://api.zippopotam.us/us/${zip}`, { signal: controller.signal });
    if (!res.ok) return json(404, { error: 'ZIP code was not found.' });
    const data = (await res.json()) as { places?: Array<{ 'place name'?: string; state?: string; 'state abbreviation'?: string }> };
    const place = data.places?.[0];
    if (!place?.['place name'] || !place?.['state abbreviation']) {
      return json(404, { error: 'ZIP code was not found.' });
    }
    const stateCode = place['state abbreviation'].toUpperCase();
    const stateName = findUsStateByCode(stateCode)?.name ?? place.state ?? stateCode;
    const result = {
      zipCode: zip,
      city: place['place name'],
      stateCode,
      stateName,
      country: 'US' as const,
    };
    zipCache.set(zip, { expiresAt: Date.now() + 24 * 60 * 60 * 1000, result });
    return json(200, { result });
  } catch {
    return json(502, { error: 'ZIP lookup service is temporarily unavailable.' });
  } finally {
    clearTimeout(timer);
  }
}

async function handleCalendarIcs(eventId: string): Promise<Response> {
  const event = await getDatabase().event.findUnique({
    where: { id: eventId },
    select: { id: true, status: true, title: true, description: true, location: true, venueName: true, venueAddress: true, startsAt: true, endsAt: true },
  });
  if (!event || event.status !== 'PUBLISHED') throw new MediaError(404, 'Event was not found.');
  const locationText = [event.venueName, event.venueAddress || event.location].filter(Boolean).join(', ');
  const ics = buildEventIcsContent({
    id: event.id,
    title: event.title,
    description: event.description,
    location: locationText || undefined,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
  });
  return new Response(ics, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="event-${event.id}.ics"`,
      'Cache-Control': 'no-store',
    },
  });
}

async function handleAvailability(eventId: string): Promise<Response> {
  const db = getDatabase();
  // Release any expired soft holds before reading availability
  await db.eventVenueUnit.updateMany({
    where: { venueMap: { eventId }, status: 'HELD', heldUntil: { lt: new Date() } },
    data: { status: 'AVAILABLE', heldUntil: null, heldSessionId: null },
  });

  const event = await db.event.findUnique({
    where: { id: eventId },
    include: {
      ticketTiers: {
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      },
      venueMaps: {
        orderBy: { createdAt: 'asc' },
        include: {
          units: { orderBy: [{ posY: 'asc' }, { posX: 'asc' }, { code: 'asc' }] },
        },
      },
    },
  });
  if (!event || event.status !== 'PUBLISHED') throw new MediaError(404, 'Event was not found.');
  const map = event.venueMaps[0] ?? null;
  const layout = (map?.layoutJson && typeof map.layoutJson === 'object' ? map.layoutJson : {}) as { decor?: unknown[] };

  return json(200, {
    eventId: event.id,
    bookingMode: event.bookingMode,
    totalCapacity: event.totalCapacity,
    reservedTotal: event.reservedTotal,
    requireApproval: event.requireApproval,
    isPaid: event.isPaid,
    currency: event.currency,
    showRemainingCount: event.showRemainingCount,
    salesStartAt: event.salesStartAt?.toISOString() ?? null,
    salesEndAt: event.salesEndAt?.toISOString() ?? null,
    tiers: event.ticketTiers.map(t => ({
      id: t.id,
      eventId: t.eventId,
      name: t.name,
      description: t.description ?? '',
      category: t.category,
      priceCents: t.priceCents,
      quantityTotal: t.quantityTotal,
      quantitySold: t.quantitySold,
      remaining: Math.max(0, t.quantityTotal - t.quantitySold),
      minPerOrder: t.minPerOrder,
      maxPerOrder: t.maxPerOrder,
      salesStartAt: t.salesStartAt?.toISOString() ?? null,
      salesEndAt: t.salesEndAt?.toISOString() ?? null,
      isActive: t.isActive,
      sortOrder: t.sortOrder,
      colorHex: t.colorHex,
    })),
    venueMap: map ? {
      id: map.id,
      eventId: map.eventId,
      name: map.name,
      mapType: map.mapType,
      columns: map.columns,
      rows: map.rows,
      version: map.version,
      decor: Array.isArray(layout.decor) ? layout.decor : [],
      units: map.units.map(u => ({
        id: u.id,
        venueMapId: u.venueMapId,
        tierId: u.tierId,
        code: u.code,
        label: u.label,
        unitType: u.unitType,
        posX: u.posX,
        posY: u.posY,
        width: u.width,
        height: u.height,
        status: u.status,
        heldUntil: u.heldUntil?.toISOString() ?? null,
      })),
    } : null,
  });
}

async function handleHoldUnits(req: Request, eventId: string): Promise<Response> {
  rateLimit('event-hold:' + requesterKey(req), 30, 60 * 1000);
  const parsed = holdRequestSchema.safeParse(await body(req));
  if (!parsed.success) throw new MediaError(400, parsed.error.issues[0]?.message ?? 'Invalid hold request.');
  const { holdSessionId, venueUnitIds } = parsed.data;
  const uniqueIds = [...new Set(venueUnitIds)];
  const heldUntil = new Date(Date.now() + 10 * 60 * 1000);

  return getDatabase().$transaction(async tx => {
    const event = await tx.event.findUnique({ where: { id: eventId } });
    if (!event) throw new MediaError(404, 'Event was not found.');
    assertEventOpenForBooking(event);

    const map = await tx.eventVenueMap.findFirst({ where: { eventId }, select: { id: true } });
    if (!map) throw new MediaError(400, 'This event does not have a venue map.');

    const updated = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "EventVenueUnit"
      SET status = 'HELD', "heldUntil" = ${heldUntil}, "heldSessionId" = ${holdSessionId}
      WHERE id = ANY(${uniqueIds}::uuid[])
        AND "venueMapId" = ${map.id}::uuid
        AND (status = 'AVAILABLE' OR (status = 'HELD' AND ("heldUntil" < NOW() OR "heldSessionId" = ${holdSessionId})))
      RETURNING id
    `;
    if (updated.length !== uniqueIds.length) {
      throw new MediaError(409, 'One or more selected seats or stalls are no longer available.');
    }
    return json(200, { heldUntil: heldUntil.toISOString(), unitIds: uniqueIds });
  });
}

async function handleCreateBooking(req: Request, eventId: string): Promise<Response> {
  rateLimit('event-book:' + requesterKey(req), 12, 10 * 60 * 1000);
  const parsed = bookingSubmissionSchema.safeParse(await body(req));
  if (!parsed.success) throw new MediaError(400, parsed.error.issues[0]?.message ?? 'Invalid booking request.');
  const input = parsed.data;
  const uniqueUnitIds = [...new Set(input.venueUnitIds)];

  return getDatabase().$transaction(async tx => {
    if (input.idempotencyKey) {
      const existing = await tx.eventBooking.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { items: true, passes: true },
      });
      if (existing) {
        return json(200, { booking: existing, duplicate: true });
      }
    }

    const event = await tx.event.findUnique({ where: { id: eventId } });
    if (!event) throw new MediaError(404, 'Event was not found.');
    assertEventOpenForBooking(event);

    const now = new Date();
    const tierQtyMap = new Map<string, number>();
    for (const item of input.generalItems) {
      if (event.bookingMode === 'SEAT_STALL_MAP') {
        throw new MediaError(400, 'Please select seats or stalls from the venue map.');
      }
      tierQtyMap.set(item.tierId, (tierQtyMap.get(item.tierId) ?? 0) + item.quantity);
    }

    // Validate & lock mapped units
    let lockedUnits: Array<{ id: string; code: string; label: string; tierId: string | null }> = [];
    if (uniqueUnitIds.length > 0) {
      if (event.bookingMode === 'GENERAL_TICKETS') {
        throw new MediaError(400, 'Seat/stall selection is not enabled for this event.');
      }
      const map = await tx.eventVenueMap.findFirst({ where: { eventId }, select: { id: true } });
      if (!map) throw new MediaError(400, 'Venue map not found for this event.');

      const sid = input.holdSessionId ?? '';
      lockedUnits = await tx.$queryRaw<Array<{ id: string; code: string; label: string; tierId: string | null }>>`
        UPDATE "EventVenueUnit"
        SET status = 'BOOKED', "heldUntil" = NULL, "heldSessionId" = NULL
        WHERE id = ANY(${uniqueUnitIds}::uuid[])
          AND "venueMapId" = ${map.id}::uuid
          AND (
            status = 'AVAILABLE'
            OR (status = 'HELD' AND ("heldUntil" < NOW() OR "heldSessionId" = ${sid}))
          )
        RETURNING id, code, label, "tierId"
      `;
      if (lockedUnits.length !== uniqueUnitIds.length) {
        throw new MediaError(409, 'One or more selected seats or stalls were just reserved by someone else.');
      }
      for (const unit of lockedUnits) {
        if (!unit.tierId) throw new MediaError(400, `Unit ${unit.code} is not linked to a ticket tier.`);
        tierQtyMap.set(unit.tierId, (tierQtyMap.get(unit.tierId) ?? 0) + 1);
      }
    }

    const totalQuantity = [...tierQtyMap.values()].reduce((sum, q) => sum + q, 0);
    if (totalQuantity <= 0) throw new MediaError(400, 'Select at least one ticket or stall.');

    // Enforce global event capacity atomically if configured
    if (event.totalCapacity !== null) {
      const capRows = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "Event"
        SET "reservedTotal" = "reservedTotal" + ${totalQuantity}
        WHERE id = ${eventId}::uuid AND ("totalCapacity" - "reservedTotal") >= ${totalQuantity}
        RETURNING id
      `;
      if (!capRows.length) throw new MediaError(409, 'Not enough remaining capacity for this event.');
    } else {
      await tx.event.update({
        where: { id: eventId },
        data: { reservedTotal: { increment: totalQuantity } },
      });
    }

    // Lock and decrement each tier atomically
    const tierLookup = new Map<string, { id: string; name: string; priceCents: number }>();
    for (const [tierId, qty] of tierQtyMap.entries()) {
      const updatedTier = await tx.$queryRaw<Array<{
        id: string; name: string; priceCents: number; minPerOrder: number; maxPerOrder: number;
        salesStartAt: Date | null; salesEndAt: Date | null;
      }>>`
        UPDATE "EventTicketTier"
        SET "quantitySold" = "quantitySold" + ${qty}, "updatedAt" = NOW()
        WHERE id = ${tierId}::uuid
          AND "eventId" = ${eventId}::uuid
          AND "isActive" = true
          AND ("quantityTotal" - "quantitySold") >= ${qty}
        RETURNING id, name, "priceCents", "minPerOrder", "maxPerOrder", "salesStartAt", "salesEndAt"
      `;
      if (!updatedTier.length) {
        throw new MediaError(409, 'Not enough tickets remaining in the selected tier.');
      }
      const tier = updatedTier[0];
      if (tier.priceCents > 0) {
        throw new MediaError(400, 'Online paid checkout is not enabled yet.');
      }
      if (tier.salesStartAt && now < tier.salesStartAt) {
        throw new MediaError(400, `${tier.name} sales have not started yet.`);
      }
      if (tier.salesEndAt && now >= tier.salesEndAt) {
        throw new MediaError(410, `${tier.name} sales have ended.`);
      }
      if (qty < tier.minPerOrder || qty > tier.maxPerOrder) {
        throw new MediaError(400, `${tier.name} requires between ${tier.minPerOrder} and ${tier.maxPerOrder} per order.`);
      }
      tierLookup.set(tier.id, tier);
    }

    const bookingStatus: EventBookingStatus = event.requireApproval ? 'PENDING_ADMIN' : 'CONFIRMED';
    const pendingExpiresAt = event.requireApproval
      ? new Date(Date.now() + Math.max(1, event.pendingHoldHours) * 60 * 60 * 1000)
      : null;
    const lookupToken = randomBytes(18).toString('hex');
    const bookingId = randomUUID();
    const bookingCode = makeBookingCode();

    const booking = await tx.eventBooking.create({
      data: {
        id: bookingId,
        bookingCode,
        lookupTokenHash: hashLookupToken(lookupToken),
        idempotencyKey: input.idempotencyKey ?? null,
        eventId,
        fullName: input.fullName,
        email: input.email.toLowerCase(),
        phone: input.phone,
        addressLine: input.addressLine || null,
        zipCode: input.zipCode.slice(0, 5),
        city: input.city,
        stateCode: input.stateCode.toUpperCase(),
        stateName: input.stateName,
        country: 'US',
        notes: input.notes || null,
        totalQuantity,
        totalCents: 0,
        currency: event.currency,
        bookingStatus,
        pendingExpiresAt,
        paymentStatus: 'NOT_REQUIRED',
      },
    });

    const createdItems = [];
    const createdPasses = [];

    // General items
    for (const item of input.generalItems) {
      const tier = tierLookup.get(item.tierId)!;
      const itemId = randomUUID();
      const row = await tx.eventBookingItem.create({
        data: {
          id: itemId,
          bookingId,
          tierId: tier.id,
          venueUnitId: null,
          isActive: true,
          tierNameSnapshot: tier.name,
          quantity: item.quantity,
          unitPriceCents: tier.priceCents,
          subtotalCents: tier.priceCents * item.quantity,
        },
      });
      createdItems.push(row);
      for (let i = 0; i < item.quantity; i++) {
        const pass = await tx.eventTicketPass.create({
          data: {
            id: randomUUID(),
            bookingId,
            bookingItemId: itemId,
            tierId: tier.id,
            venueUnitId: null,
            passCode: makePassCode(),
            qrToken: bookingStatus === 'CONFIRMED' ? makeQrToken() : null,
            passStatus: bookingStatus === 'CONFIRMED' ? 'ISSUED' : 'PENDING_APPROVAL',
          },
        });
        createdPasses.push(pass);
      }
    }

    // Mapped unit items (1 pass per seat/stall)
    for (const unit of lockedUnits) {
      const tier = tierLookup.get(unit.tierId!)!;
      const itemId = randomUUID();
      const row = await tx.eventBookingItem.create({
        data: {
          id: itemId,
          bookingId,
          tierId: tier.id,
          venueUnitId: unit.id,
          isActive: true,
          tierNameSnapshot: tier.name,
          unitCodeSnapshot: unit.code,
          unitLabelSnapshot: unit.label,
          quantity: 1,
          unitPriceCents: tier.priceCents,
          subtotalCents: tier.priceCents,
        },
      });
      createdItems.push(row);
      const pass = await tx.eventTicketPass.create({
        data: {
          id: randomUUID(),
          bookingId,
          bookingItemId: itemId,
          tierId: tier.id,
          venueUnitId: unit.id,
          passCode: makePassCode(),
          qrToken: bookingStatus === 'CONFIRMED' ? makeQrToken() : null,
          passStatus: bookingStatus === 'CONFIRMED' ? 'ISSUED' : 'PENDING_APPROVAL',
        },
      });
      createdPasses.push(pass);
    }

    await bumpRevisions(tx, ['events']);
    return json(201, {
      booking: {
        ...booking,
        createdAt: booking.createdAt.toISOString(),
        pendingExpiresAt: booking.pendingExpiresAt?.toISOString() ?? null,
        items: createdItems,
        passes: createdPasses.map(p => ({
          id: p.id,
          passCode: p.passCode,
          qrToken: p.qrToken,
          passStatus: p.passStatus,
          tierId: p.tierId,
          venueUnitId: p.venueUnitId,
          checkedInAt: null,
        })),
      },
      lookupToken,
    });
  });
}

async function releaseBookingInventory(
  tx: Parameters<Parameters<ReturnType<typeof getDatabase>['$transaction']>[0]>[0],
  bookingId: string,
  newStatus: 'CANCELLED' | 'REJECTED' | 'EXPIRED',
) {
  const booking = await tx.eventBooking.findUnique({
    where: { id: bookingId },
    include: { items: { where: { isActive: true } } },
  });
  if (!booking) throw new MediaError(404, 'Booking was not found.');
  if (booking.bookingStatus === 'CANCELLED' || booking.bookingStatus === 'REJECTED' || booking.bookingStatus === 'EXPIRED') {
    return booking;
  }
  const updated = await tx.eventBooking.update({
    where: { id: bookingId },
    data: {
      bookingStatus: newStatus,
      paymentStatus: booking.paymentStatus === 'PAID' ? 'REFUND_PENDING' : booking.paymentStatus,
    },
  });
  await tx.eventBookingItem.updateMany({
    where: { bookingId, isActive: true },
    data: { isActive: false },
  });
  await tx.eventTicketPass.updateMany({
    where: { bookingId },
    data: { passStatus: 'REVOKED', qrToken: null },
  });

  const unitIds = booking.items.map(i => i.venueUnitId).filter((v): v is string => Boolean(v));
  if (unitIds.length) {
    await tx.eventVenueUnit.updateMany({
      where: { id: { in: unitIds } },
      data: { status: 'AVAILABLE', heldUntil: null, heldSessionId: null },
    });
  }
  const tierCounts = new Map<string, number>();
  for (const item of booking.items) {
    tierCounts.set(item.tierId, (tierCounts.get(item.tierId) ?? 0) + item.quantity);
  }
  for (const [tierId, qty] of tierCounts.entries()) {
    await tx.$executeRaw`
      UPDATE "EventTicketTier"
      SET "quantitySold" = GREATEST(0, "quantitySold" - ${qty})
      WHERE id = ${tierId}::uuid
    `;
  }
  await tx.$executeRaw`
    UPDATE "Event"
    SET "reservedTotal" = GREATEST(0, "reservedTotal" - ${booking.totalQuantity})
    WHERE id = ${booking.eventId}::uuid
  `;
  return updated;
}

async function handleGuestBooking(req: Request, bookingCode: string, isCancel: boolean): Promise<Response> {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const token = url.searchParams.get('token') ?? '';
  if (!token) throw new MediaError(401, 'Booking lookup token is required.');
  const booking = await getDatabase().eventBooking.findUnique({
    where: { bookingCode },
    include: { items: true, passes: true, event: { select: { id: true, title: true, startsAt: true, endsAt: true, timeZone: true, venueName: true, venueAddress: true, location: true } } },
  });
  if (!booking || booking.lookupTokenHash !== hashLookupToken(token)) {
    throw new MediaError(404, 'Booking was not found.');
  }
  if (!isCancel) return json(200, { booking });

  return getDatabase().$transaction(async tx => {
    const updated = await releaseBookingInventory(tx, booking.id, 'CANCELLED');
    await bumpRevisions(tx, ['events']);
    return json(200, { booking: updated });
  });
}

async function handleAdminSaveTickets(req: Request, eventId: string, actorId: string): Promise<Response> {
  const payload = await body(req);
  const tiers = Array.isArray(payload.tiers) ? payload.tiers : null;
  if (!tiers || tiers.length > 30) throw new MediaError(400, 'Provide up to 30 ticket tiers.');

  return getDatabase().$transaction(async tx => {
    const existing = await tx.eventTicketTier.findMany({ where: { eventId } });
    const existingMap = new Map(existing.map(t => [t.id, t]));
    const keepIds = new Set<string>();

    for (let index = 0; index < tiers.length; index++) {
      const raw = tiers[index] as Record<string, unknown>;
      const name = String(raw.name ?? '').trim().slice(0, 120);
      if (!name) throw new MediaError(400, 'Each ticket tier needs a name.');
      const quantityTotal = Math.max(0, Math.trunc(Number(raw.quantityTotal ?? 0)));
      const minPerOrder = Math.max(1, Math.trunc(Number(raw.minPerOrder ?? 1)));
      const maxPerOrder = Math.max(minPerOrder, Math.min(50, Math.trunc(Number(raw.maxPerOrder ?? 10))));
      const category = ['ENTRY_TICKET', 'VIP_PASS', 'STALL_BOOTH', 'SEAT_ZONE', 'SPONSOR_PASS'].includes(String(raw.category))
        ? String(raw.category) as 'ENTRY_TICKET' | 'VIP_PASS' | 'STALL_BOOTH' | 'SEAT_ZONE' | 'SPONSOR_PASS'
        : 'ENTRY_TICKET';
      const tierId = typeof raw.id === 'string' && existingMap.has(raw.id) ? raw.id : null;
      if (tierId) {
        const prev = existingMap.get(tierId)!;
        if (quantityTotal < prev.quantitySold) {
          throw new MediaError(409, `${prev.name} already has ${prev.quantitySold} reserved tickets.`);
        }
        keepIds.add(tierId);
        await tx.eventTicketTier.update({
          where: { id: tierId },
          data: {
            name,
            description: String(raw.description ?? '').trim() || null,
            category,
            quantityTotal,
            minPerOrder,
            maxPerOrder,
            isActive: raw.isActive !== false,
            sortOrder: index,
            colorHex: typeof raw.colorHex === 'string' ? raw.colorHex.slice(0, 16) : null,
          },
        });
      } else {
        const newId = randomUUID();
        keepIds.add(newId);
        await tx.eventTicketTier.create({
          data: {
            id: newId,
            eventId,
            name,
            description: String(raw.description ?? '').trim() || null,
            category,
            priceCents: 0,
            quantityTotal,
            minPerOrder,
            maxPerOrder,
            isActive: raw.isActive !== false,
            sortOrder: index,
            colorHex: typeof raw.colorHex === 'string' ? raw.colorHex.slice(0, 16) : null,
          },
        });
      }
    }

    const removedIds = existing.filter(t => !keepIds.has(t.id)).map(t => t.id);
    if (removedIds.length) {
      const activeUsed = await tx.eventBookingItem.count({
        where: { tierId: { in: removedIds }, isActive: true },
      });
      if (activeUsed > 0) {
        throw new MediaError(409, 'Cannot delete a ticket tier that has active bookings. Disable it instead.');
      }
      await tx.eventTicketTier.deleteMany({ where: { id: { in: removedIds } } });
    }

    await tx.auditEvent.create({ data: { actorId, action: 'event.tickets.update', targetType: 'event', targetId: eventId } });
    await bumpRevisions(tx, ['events']);
    return json(200, {
      tiers: await tx.eventTicketTier.findMany({ where: { eventId }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] }),
    });
  });
}

async function handleAdminSaveVenueMap(req: Request, eventId: string, actorId: string): Promise<Response> {
  const payload = await body(req);
  const name = String(payload.name ?? 'Main Venue Map').trim().slice(0, 160) || 'Main Venue Map';
  const mapType = ['STALL_GRID', 'SEATING_CHART', 'CUSTOM_CANVAS'].includes(String(payload.mapType))
    ? String(payload.mapType) as 'STALL_GRID' | 'SEATING_CHART' | 'CUSTOM_CANVAS'
    : 'STALL_GRID';
  const columns = Math.max(2, Math.min(30, Math.trunc(Number(payload.columns ?? 10))));
  const rows = Math.max(2, Math.min(30, Math.trunc(Number(payload.rows ?? 6))));
  const units = Array.isArray(payload.units) ? payload.units : [];
  const decor = Array.isArray(payload.decor) ? payload.decor : [];
  if (units.length > 300) throw new MediaError(400, 'Venue map supports up to 300 seats/stalls.');

  return getDatabase().$transaction(async tx => {
    let map = await tx.eventVenueMap.findFirst({ where: { eventId }, include: { units: true } });
    if (!map) {
      map = await tx.eventVenueMap.create({
        data: { id: randomUUID(), eventId, name, mapType, columns, rows, layoutJson: { decor } },
        include: { units: true },
      });
    } else {
      map = await tx.eventVenueMap.update({
        where: { id: map.id },
        data: { name, mapType, columns, rows, version: { increment: 1 }, layoutJson: { decor } },
        include: { units: true },
      });
    }

    const existingMap = new Map(map.units.map(u => [u.id, u]));
    const keepIds = new Set<string>();
    for (const raw of units as Array<Record<string, unknown>>) {
      const code = String(raw.code ?? '').trim().slice(0, 32);
      const label = String(raw.label ?? code).trim().slice(0, 80);
      if (!code) throw new MediaError(400, 'Every seat/stall must have a unique code.');
      const unitType = ['SEAT', 'STALL', 'TABLE', 'BOOTH'].includes(String(raw.unitType))
        ? String(raw.unitType) as 'SEAT' | 'STALL' | 'TABLE' | 'BOOTH'
        : 'STALL';
      const tierId = optionalId(raw.tierId);
      const unitId = typeof raw.id === 'string' && existingMap.has(raw.id) ? raw.id : null;
      const blocked = raw.status === 'BLOCKED';
      if (unitId) {
        const prev = existingMap.get(unitId)!;
        keepIds.add(unitId);
        const activeBook = await tx.eventBookingItem.count({ where: { venueUnitId: unitId, isActive: true } });
        if (activeBook > 0 && prev.code !== code) {
          throw new MediaError(409, `Cannot rename unit ${prev.code} while it has an active booking.`);
        }
        await tx.eventVenueUnit.update({
          where: { id: unitId },
          data: {
            tierId,
            code,
            label,
            unitType,
            posX: Math.max(0, Math.trunc(Number(raw.posX ?? 0))),
            posY: Math.max(0, Math.trunc(Number(raw.posY ?? 0))),
            width: Math.max(1, Math.min(4, Math.trunc(Number(raw.width ?? 1)))),
            height: Math.max(1, Math.min(4, Math.trunc(Number(raw.height ?? 1)))),
            ...(prev.status === 'AVAILABLE' || prev.status === 'BLOCKED' ? { status: blocked ? 'BLOCKED' : 'AVAILABLE' } : {}),
          },
        });
      } else {
        const newId = randomUUID();
        keepIds.add(newId);
        await tx.eventVenueUnit.create({
          data: {
            id: newId,
            venueMapId: map.id,
            tierId,
            code,
            label,
            unitType,
            posX: Math.max(0, Math.trunc(Number(raw.posX ?? 0))),
            posY: Math.max(0, Math.trunc(Number(raw.posY ?? 0))),
            width: Math.max(1, Math.min(4, Math.trunc(Number(raw.width ?? 1)))),
            height: Math.max(1, Math.min(4, Math.trunc(Number(raw.height ?? 1)))),
            status: blocked ? 'BLOCKED' : 'AVAILABLE',
          },
        });
      }
    }

    const removedIds = map.units.filter(u => !keepIds.has(u.id)).map(u => u.id);
    if (removedIds.length) {
      const activeUsed = await tx.eventBookingItem.count({
        where: { venueUnitId: { in: removedIds }, isActive: true },
      });
      if (activeUsed > 0) {
        throw new MediaError(409, 'Cannot delete seats/stalls that have active bookings. Mark them Blocked instead.');
      }
      await tx.eventVenueUnit.deleteMany({ where: { id: { in: removedIds } } });
    }

    await tx.auditEvent.create({ data: { actorId, action: 'event.venuemap.update', targetType: 'event', targetId: eventId } });
    await bumpRevisions(tx, ['events']);
    return json(200, { ok: true, mapId: map.id });
  });
}

async function handleAdminListBookings(eventId: string): Promise<Response> {
  const bookings = await getDatabase().eventBooking.findMany({
    where: { eventId },
    orderBy: [{ createdAt: 'desc' }],
    take: 200,
    include: { items: true, passes: true },
  });
  return json(200, { bookings });
}

async function handleAdminUpdateBooking(req: Request, bookingId: string, actorId: string): Promise<Response> {
  const payload = await body(req);
  const action = String(payload.action ?? '');
  if (!['approve', 'reject', 'cancel'].includes(action)) {
    throw new MediaError(400, 'Choose approve, reject, or cancel.');
  }

  return getDatabase().$transaction(async tx => {
    const booking = await tx.eventBooking.findUnique({ where: { id: bookingId }, include: { passes: true } });
    if (!booking) throw new MediaError(404, 'Booking was not found.');

    if (action === 'approve') {
      if (booking.bookingStatus !== 'PENDING_ADMIN') {
        throw new MediaError(409, 'Only pending bookings can be approved.');
      }
      const updated = await tx.eventBooking.update({
        where: { id: bookingId },
        data: { bookingStatus: 'CONFIRMED', pendingExpiresAt: null },
      });
      for (const pass of booking.passes) {
        await tx.eventTicketPass.update({
          where: { id: pass.id },
          data: { passStatus: 'ISSUED', qrToken: pass.qrToken ?? makeQrToken() },
        });
      }
      await tx.auditEvent.create({ data: { actorId, action: 'event.booking.approve', targetType: 'eventBooking', targetId: bookingId } });
      await bumpRevisions(tx, ['events']);
      return json(200, { booking: updated });
    }

    const updated = await releaseBookingInventory(tx, bookingId, action === 'reject' ? 'REJECTED' : 'CANCELLED');
    await tx.auditEvent.create({ data: { actorId, action: `event.booking.${action}`, targetType: 'eventBooking', targetId: bookingId } });
    await bumpRevisions(tx, ['events']);
    return json(200, { booking: updated });
  });
}

async function handleAdminCheckIn(req: Request, actorId: string): Promise<Response> {
  const payload = await body(req);
  const token = String(payload.qrToken ?? payload.passCode ?? '').trim();
  if (!token) throw new MediaError(400, 'Provide a QR token or pass code.');

  return getDatabase().$transaction(async tx => {
    const pass = await tx.eventTicketPass.findFirst({
      where: { OR: [{ qrToken: token }, { passCode: token }] },
      include: { booking: true, tier: true, venueUnit: true },
    });
    if (!pass) throw new MediaError(404, 'Ticket pass was not found.');
    if (pass.booking.bookingStatus !== 'CONFIRMED') {
      throw new MediaError(409, `Booking status is ${pass.booking.bookingStatus}; pass cannot be checked in.`);
    }
    if (pass.passStatus === 'CHECKED_IN') {
      throw new MediaError(409, `Pass ${pass.passCode} was already checked in at ${pass.checkedInAt?.toISOString()}.`);
    }
    if (pass.passStatus !== 'ISSUED') {
      throw new MediaError(409, `Pass status is ${pass.passStatus} and cannot be checked in.`);
    }
    const updated = await tx.eventTicketPass.update({
      where: { id: pass.id },
      data: { passStatus: 'CHECKED_IN', checkedInAt: new Date(), checkedInByAccountId: actorId },
    });
    await tx.auditEvent.create({ data: { actorId, action: 'event.pass.checkin', targetType: 'eventTicketPass', targetId: pass.id } });
    return json(200, {
      pass: updated,
      attendee: {
        fullName: pass.booking.fullName,
        bookingCode: pass.booking.bookingCode,
        tierName: pass.tier.name,
        unitCode: pass.venueUnit?.code ?? null,
      },
    });
  });
}

export async function handleEventBookingRoute(req: Request): Promise<Response | null> {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const path = url.pathname;

  try {
    const zipMatch = path.match(/^\/api\/geo\/us-zip\/(\d{5})$/);
    if (zipMatch && req.method === 'GET') return await handleUsZipLookup(req, zipMatch[1]);

    const calMatch = path.match(/^\/api\/events\/([^/]+)\/calendar\.ics$/);
    if (calMatch && req.method === 'GET') return await handleCalendarIcs(id(calMatch[1]));

    const availMatch = path.match(/^\/api\/events\/([^/]+)\/availability$/);
    if (availMatch && req.method === 'GET') return await handleAvailability(id(availMatch[1]));

    const holdMatch = path.match(/^\/api\/events\/([^/]+)\/holds$/);
    if (holdMatch && req.method === 'POST') return await handleHoldUnits(req, id(holdMatch[1]));

    const bookMatch = path.match(/^\/api\/events\/([^/]+)\/bookings$/);
    if (bookMatch && req.method === 'POST') return await handleCreateBooking(req, id(bookMatch[1]));

    const guestCancelMatch = path.match(/^\/api\/events\/bookings\/([^/]+)\/cancel$/);
    if (guestCancelMatch && req.method === 'POST') return await handleGuestBooking(req, guestCancelMatch[1], true);

    const guestViewMatch = path.match(/^\/api\/events\/bookings\/([^/]+)$/);
    if (guestViewMatch && req.method === 'GET') return await handleGuestBooking(req, guestViewMatch[1], false);

    // Admin routes
    if (path.startsWith('/api/events/manage/')) {
      if (req.method !== 'GET' && !sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
      const actor = await requireLocalPermission(req, ['content']);

      const ticketsMatch = path.match(/^\/api\/events\/manage\/([^/]+)\/tickets$/);
      if (ticketsMatch && req.method === 'PUT') return await handleAdminSaveTickets(req, id(ticketsMatch[1]), actor.id);

      const mapMatch = path.match(/^\/api\/events\/manage\/([^/]+)\/venue-map$/);
      if (mapMatch && req.method === 'PUT') return await handleAdminSaveVenueMap(req, id(mapMatch[1]), actor.id);

      const listBookingsMatch = path.match(/^\/api\/events\/manage\/([^/]+)\/bookings$/);
      if (listBookingsMatch && req.method === 'GET') return await handleAdminListBookings(id(listBookingsMatch[1]));

      const updateBookingMatch = path.match(/^\/api\/events\/manage\/bookings\/([^/]+)$/);
      if (updateBookingMatch && req.method === 'PATCH') return await handleAdminUpdateBooking(req, id(updateBookingMatch[1]), actor.id);

      if (path === '/api/events/manage/check-in' && req.method === 'POST') return await handleAdminCheckIn(req, actor.id);
    }

    return null;
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    if ((error as { code?: string })?.code === 'P2034') return json(409, { error: 'Concurrent update detected. Please retry.' });
    console.error('Event booking route failed', (error as { code?: string })?.code ?? (error as Error)?.message);
    return json(500, { error: 'The event booking service could not complete this request.' });
  }
}
