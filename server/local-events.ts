import { randomUUID } from 'node:crypto';
import { eventLocalTime, type EventRecord, type EventStatus } from '../domain/events.ts';
import { getDatabase } from './database.ts';
import type { Prisma } from './generated/prisma/client.ts';
import { requireLocalPermission, sameLocalOrigin } from './local-auth.ts';
import { body, id, json, MediaError, optionalId, page, pageSize, text } from './media-http.ts';
import { fileRecord } from './library-data.ts';
import { albumRecord } from './album-data.ts';
import { parseEventTime } from './event-time.ts';
import { bumpRevisions } from './sync-bus.ts';

function includeEvent(editor: boolean) {
  return {
    cover: { include: { variants: true } },
    ticketTiers: {
      where: editor ? {} : { isActive: true },
      orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
    },
    albums: {
      where: editor ? { status: { not: 'ARCHIVED' as const } } : { status: 'PUBLISHED' as const },
      orderBy: [{ title: 'asc' as const }, { id: 'asc' as const }],
      include: { _count: { select: { items: true } } },
    },
  } satisfies Prisma.EventInclude;
}

function eventRecord(event: Prisma.EventGetPayload<{ include: ReturnType<typeof includeEvent> }>): EventRecord {
  return {
    id: event.id,
    slug: event.slug,
    title: event.title,
    description: event.description ?? '',
    location: event.location ?? '',
    hostedBy: event.hostedBy ?? null,
    organizerEmail: event.organizerEmail ?? null,
    organizerPhone: event.organizerPhone ?? null,
    venueName: event.venueName ?? null,
    venueAddress: event.venueAddress ?? null,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    timeZone: event.timeZone,
    status: event.status,
    bookingMode: event.bookingMode,
    totalCapacity: event.totalCapacity,
    reservedTotal: event.reservedTotal,
    requireApproval: event.requireApproval,
    pendingHoldHours: event.pendingHoldHours,
    salesStartAt: event.salesStartAt?.toISOString() ?? null,
    salesEndAt: event.salesEndAt?.toISOString() ?? null,
    isPaid: event.isPaid,
    currency: event.currency,
    showRemainingCount: event.showRemainingCount,
    qrPublicUrl: event.qrPublicUrl ?? null,
    ticketTiers: event.ticketTiers.map(t => ({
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
    cover: event.cover?.state === 'READY' ? fileRecord(event.cover) : null,
    albums: event.albums.map(albumRecord),
  };
}

function eventInput(input: Record<string, unknown>) {
  const title = text(input.title, 255, 'event title');
  const location = text(input.location ?? '', 300, 'location', false);
  const zoneInput = text(input.timeZone, 80, 'time zone');
  let timeZone: string;
  if (typeof input.description !== 'string' || input.description.length > 12000 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(input.description)) {
    throw new MediaError(400, 'Enter a description of up to 12,000 characters.');
  }
  const status = input.status;
  if (status !== 'DRAFT' && status !== 'PUBLISHED' && status !== 'ARCHIVED') {
    throw new MediaError(400, 'Choose a valid publication status.');
  }
  try {
    if (!/^[A-Za-z][A-Za-z0-9_+\-]+(?:\/[A-Za-z0-9_+\-]+)*$/.test(zoneInput)) throw new Error();
    timeZone = new Intl.DateTimeFormat('en-US', { timeZone: zoneInput }).resolvedOptions().timeZone;
  }
  catch { throw new MediaError(400, 'Choose a valid IANA time zone, such as America/New_York.'); }
  const startsAt = parseEventTime(input.startLocal, timeZone, 'start');
  const endsAt = input.endLocal ? parseEventTime(input.endLocal, timeZone, 'end') : null;
  if (endsAt && endsAt < startsAt) throw new MediaError(400, 'The end time must be after or equal to the start time.');
  if (!Array.isArray(input.albumIds) || input.albumIds.length > 24) throw new MediaError(400, 'Choose up to 24 albums.');
  const albumIds = [...new Set(input.albumIds.map(id))].sort();
  const hostedBy = text(input.hostedBy ?? '', 180, 'hosted by', false) || null;
  const organizerEmail = text(input.organizerEmail ?? '', 180, 'organizer email', false) || null;
  const organizerPhone = text(input.organizerPhone ?? '', 40, 'organizer phone', false) || null;
  const venueName = text(input.venueName ?? '', 200, 'venue name', false) || null;
  const venueAddress = text(input.venueAddress ?? '', 300, 'venue address', false) || null;
  const bookingMode = (['DISABLED', 'GENERAL_TICKETS', 'SEAT_STALL_MAP', 'HYBRID'] as const).includes(input.bookingMode as 'DISABLED')
    ? (input.bookingMode as 'DISABLED' | 'GENERAL_TICKETS' | 'SEAT_STALL_MAP' | 'HYBRID')
    : 'DISABLED';
  const totalCapacity = input.totalCapacity === null || input.totalCapacity === undefined || input.totalCapacity === ''
    ? null
    : Math.max(1, Math.trunc(Number(input.totalCapacity)));
  const requireApproval = input.requireApproval !== false;
  const pendingHoldHours = Math.max(1, Math.min(720, Math.trunc(Number(input.pendingHoldHours ?? 48))));
  const showRemainingCount = input.showRemainingCount !== false;
  return {
    data: {
      title, location, description: input.description.trim(), timeZone, status: status as EventStatus, startsAt, endsAt, coverId: optionalId(input.coverId),
      hostedBy, organizerEmail, organizerPhone, venueName, venueAddress, bookingMode, totalCapacity, requireApproval, pendingHoldHours, showRemainingCount,
    },
    albumIds,
  };
}

async function saveEvent(eventId: string | null, input: Record<string, unknown>, actorId: string) {
  const { data, albumIds } = eventInput(input);
  return getDatabase().$transaction(async tx => {
    if (eventId) {
      const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Event" WHERE id = ${eventId}::uuid FOR UPDATE`;
      if (!rows.length) throw new MediaError(404, 'Event was not found.');
    }
    if (data.coverId) {
      const images = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "MediaAsset" WHERE id = ${data.coverId}::uuid AND kind = 'IMAGE' AND state = 'READY' FOR UPDATE`;
      if (!images.length) throw new MediaError(400, 'Choose an available image from the file library.');
    }
    const row = eventId
      ? await tx.event.update({ where: { id: eventId }, data })
      : await tx.event.create({ data: { ...data, slug: randomUUID() } });
    await tx.album.updateMany({
      where: { eventId: row.id, id: { notIn: albumIds } },
      data: { eventId: null },
    });
    if (albumIds.length) {
      const linked = await tx.album.updateMany({
        where: { id: { in: albumIds }, status: { not: 'ARCHIVED' }, OR: [{ eventId: null }, { eventId: row.id }] },
        data: { eventId: row.id },
      });
      if (linked.count !== albumIds.length) throw new MediaError(409, 'One or more albums are unavailable or linked to another event.');
    }
    await tx.auditEvent.create({ data: { actorId, action: eventId ? 'event.update' : 'event.create', targetType: 'event', targetId: row.id } });
    await bumpRevisions(tx, ['events', ...(data.status === 'PUBLISHED' ? ['public_media'] : [])]);
    return eventRecord(await tx.event.findUniqueOrThrow({ where: { id: row.id }, include: includeEvent(true) }));
  });
}

async function listPublic(url: URL) {
  const db = getDatabase();
  const limit = pageSize(url);
  const mode = url.searchParams.get('mode') ?? 'all';
  const year = url.searchParams.get('year');
  const cursor = optionalId(url.searchParams.get('cursor'));
  const where: Prisma.EventWhereInput = { status: 'PUBLISHED' };
  if (mode === 'upcoming' || mode === 'recent') {
    const date = new Date();
    const condition = mode === 'upcoming' ? { gte: date } : { lt: date };
    where.OR = [{ endsAt: condition }, { endsAt: null, startsAt: condition }];
  }
  if (mode === 'year') {
    if (!year || !/^\d{4}$/.test(year) || Number(year) < 1900) throw new MediaError(400, 'Choose a valid event year.');
    const startYear = Number(year);
    const day = 86_400_000;
    const nearYear = {
      gte: new Date(Date.UTC(startYear, 0, 1) - day),
      lt: new Date(Date.UTC(startYear + 1, 0, 1) + day),
    };
    // Use the same time-zone rules as the editor and public date formatter.
    const candidates: string[] = [];
    let scan = cursor;
    while (candidates.length <= limit) {
      const records = await db.event.findMany({
        where: { status: 'PUBLISHED', startsAt: nearYear },
        select: { id: true, startsAt: true, timeZone: true },
        take: 100,
        ...(scan ? { cursor: { id: scan }, skip: 1 } : {}),
        orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
      });
      for (const record of records) {
        if (eventLocalTime(record.startsAt, record.timeZone).slice(0, 4) === year) candidates.push(record.id);
        if (candidates.length > limit) break;
      }
      if (records.length < 100) break;
      scan = records[records.length - 1].id;
    }
    where.id = { in: candidates };
  }
  const direction = mode === 'upcoming' ? 'asc' : 'desc';
  const events = await db.event.findMany({
    where, take: limit + 1, orderBy: [{ startsAt: direction }, { id: direction }],
    ...(cursor && mode !== 'year' && { cursor: { id: cursor }, skip: 1 }),
    include: includeEvent(false),
  });
  return page(events.map(eventRecord), limit);
}

export async function handleEvents(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/api/events' && req.method === 'GET') return json(200, await listPublic(url));
    if (!/^\/api\/events\/manage(?:\/[^/]+)?$/.test(url.pathname)) throw new MediaError(404, 'Event route was not found.');
    const eventId = optionalId(url.pathname.split('/')[4]);
    if (req.method !== 'GET' && !sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
    const actor = await requireLocalPermission(req, ['content']);
    if (req.method === 'GET' && !eventId) {
      const limit = pageSize(url);
      const cursor = optionalId(url.searchParams.get('cursor'));
      const query = text(url.searchParams.get('q') ?? '', 120, 'search', false);
      const result = await getDatabase().event.findMany({
        where: query ? { title: { contains: query, mode: 'insensitive' } } : {},
        take: limit + 1, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        orderBy: [{ startsAt: 'desc' }, { id: 'desc' }], include: includeEvent(true),
      });
      return json(200, page(result.map(eventRecord), limit));
    }
    if (req.method === 'POST' && !eventId) return json(201, await saveEvent(null, await body(req), actor.id));
    if (req.method === 'PUT' && eventId) return json(200, await saveEvent(eventId, await body(req), actor.id));
    throw new MediaError(404, 'Event operation was not found.');
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    if ((error as {code?: string})?.code === 'P2034') return json(409, { error: 'Another update is in progress. Try saving again.' });
    console.error('Events request failed', (error as {code?: string})?.code ?? (error as Error)?.name);
    return json(500, { error: 'The events service could not complete this request.' });
  }
}
