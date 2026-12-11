import type { DirectMessage, Ticket } from '../types.ts';
import type { Prisma } from './generated/prisma/client.ts';
import { getDatabase } from './database.ts';
import { localPermissionsForAccount, readLocalUser, sameLocalOrigin } from './local-auth.ts';
import { body, id, json, MediaError, text } from './media-http.ts';
import { bumpRevisions } from './sync-bus.ts';

const ticketInclude = {
  owner: { select: { profile: { select: { displayName: true } } } },
  messages: { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }] },
} satisfies Prisma.SupportTicketInclude;
const ticketListInclude = {
  owner: ticketInclude.owner,
  messages: { orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }], take: 1 },
} satisfies Prisma.SupportTicketInclude;

const ticketStatuses = { Open: 'OPEN', 'In Progress': 'IN_PROGRESS', Resolved: 'RESOLVED' } as const;
const ticketStatusLabels = { OPEN: 'Open', IN_PROGRESS: 'In Progress', RESOLVED: 'Resolved' } as const;

function ticketView(ticket: Prisma.SupportTicketGetPayload<{ include: typeof ticketInclude }>): Ticket {
  return {
    id: ticket.id,
    userId: ticket.ownerId,
    userName: ticket.owner.profile?.displayName || 'Member',
    subject: ticket.subject,
    status: ticketStatusLabels[ticket.status],
    priority: ticket.priority === 'LOW' ? 'Low' : ticket.priority === 'HIGH' ? 'High' : 'Medium',
    messages: ticket.messages.map(message => ({
      sender: message.senderType === 'STAFF' ? 'admin' : 'user',
      text: message.text,
      date: message.createdAt.toISOString(),
    })),
    createdAt: ticket.createdAt.toISOString(),
    lastUpdate: ticket.updatedAt.toISOString(),
  };
}

function messageView(message: { id: string; fromId: string; toId: string; text: string; createdAt: Date; read: boolean }): DirectMessage {
  return {
    id: message.id,
    fromId: message.fromId,
    toId: message.toId,
    text: message.text,
    timestamp: message.createdAt.toISOString(),
    read: message.read,
  };
}

async function memberPairExists(firstId: string, secondId: string) {
  const people = await getDatabase().account.findMany({
    where: {
      id: { in: [firstId, secondId] },
      status: 'ACTIVE',
      roles: { some: { role: { key: 'member' } } },
    },
    select: { id: true },
  });
  return people.length === 2;
}

async function getVisibleTicket(ticketId: string, ownerId: string, staff: boolean) {
  const ticket = await getDatabase().supportTicket.findFirst({
    where: { id: ticketId, ...(staff ? {} : { ownerId }) },
    include: ticketInclude,
  });
  if (!ticket) throw new MediaError(404, 'Ticket was not found.');
  return ticket;
}

export async function handleCommunication(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const segments = url.pathname.slice('/api/communication/'.length).split('/');
    const [section, key, action, extra] = segments;
    if (extra !== undefined || !section) throw new MediaError(404, 'Communication route was not found.');
    if (req.method !== 'GET' && !sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
    const actor = await readLocalUser(req);
    if (!actor) throw new MediaError(401, 'Sign in to use community communication.');
    const permissions = await localPermissionsForAccount(actor.id, actor.role);
    const staff = actor.role !== 'Member' && permissions.has('dashboard');
    const db = getDatabase();

    if (section === 'contacts' && !key && req.method === 'GET') {
      if (staff) throw new MediaError(403, 'Member communication is available to member accounts.');
      const contacts = await db.account.findMany({
        where: { id: { not: actor.id }, status: 'ACTIVE', roles: { some: { role: { key: 'member' } } } },
        select: { id: true, profile: { select: { displayName: true } } },
        orderBy: { profile: { displayName: 'asc' } },
        take: 100,
      });
      return json(200, contacts.map(contact => ({ id: contact.id, name: contact.profile?.displayName || 'Member', role: 'Member' })));
    }

    if (section === 'tickets') {
      if (req.method === 'GET' && !key) {
        const tickets = await db.supportTicket.findMany({
          where: staff ? {} : { ownerId: actor.id },
          include: ticketListInclude,
          orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
          take: 200,
        });
        return json(200, tickets.map(ticketView));
      }

      if (req.method === 'POST' && !key) {
        if (staff) throw new MediaError(403, 'Open support tickets from a member account.');
        const input = await body(req);
        const subject = text(input.subject, 160, 'subject');
        const messageText = text(input.message, 4000, 'message');
        const ticket = await db.$transaction(async tx => {
          const created = await tx.supportTicket.create({ data: { ownerId: actor.id, subject } });
          await tx.supportTicketMessage.create({ data: { ticketId: created.id, senderId: actor.id, senderType: 'MEMBER', text: messageText } });
          await bumpRevisions(tx, ['tickets:staff', `ticket:user:${actor.id}`]);
          return tx.supportTicket.findUniqueOrThrow({ where: { id: created.id }, include: ticketInclude });
        });
        return json(201, ticketView(ticket));
      }

      if (key && req.method === 'GET' && !action) {
        return json(200, ticketView(await getVisibleTicket(id(key), actor.id, staff)));
      }

      if (key && action === 'messages' && req.method === 'POST') {
        const ticketId = id(key);
        const input = await body(req);
        const messageText = text(input.text, 4000, 'message');
        const ticket = await db.$transaction(async tx => {
          const current = await tx.supportTicket.findFirst({
            where: { id: ticketId, ...(staff ? {} : { ownerId: actor.id }) },
            select: { id: true, status: true, ownerId: true },
          });
          if (!current) throw new MediaError(404, 'Ticket was not found.');
          if (!staff && current.status === 'RESOLVED') throw new MediaError(409, 'This ticket is resolved. Contact support to reopen it.');
          await tx.supportTicketMessage.create({
            data: { ticketId, senderId: actor.id, senderType: staff ? 'STAFF' : 'MEMBER', text: messageText },
          });
          const updated = await tx.supportTicket.update({
            where: { id: ticketId },
            data: { updatedAt: new Date(), ...(staff ? { status: 'IN_PROGRESS' as const } : {}) },
            include: ticketInclude,
          });
          await bumpRevisions(tx, ['tickets:staff', `ticket:user:${current.ownerId}`]);
          return updated;
        });
        return json(201, ticketView(ticket));
      }

      if (key && req.method === 'PATCH' && !action) {
        if (!staff) throw new MediaError(403, 'Administrator permission is required.');
        const input = await body(req);
        if (typeof input.status !== 'string' || !Object.hasOwn(ticketStatuses, input.status)) {
          throw new MediaError(400, 'Choose a valid ticket status.');
        }
        const ticketId = id(key);
        const ticket = await db.$transaction(async tx => {
          const updated = await tx.supportTicket.updateMany({
            where: { id: ticketId },
            data: { status: ticketStatuses[input.status as keyof typeof ticketStatuses] },
          });
          if (!updated.count) throw new MediaError(404, 'Ticket was not found.');
          const row = await tx.supportTicket.findUniqueOrThrow({ where: { id: ticketId }, include: ticketInclude });
          await bumpRevisions(tx, ['tickets:staff', `ticket:user:${row.ownerId}`]);
          return row;
        });
        return json(200, ticketView(ticket));
      }
    }

    if (section === 'messages' && !key && !action) {
      if (staff) throw new MediaError(403, 'Direct member messaging is unavailable to staff accounts.');
      if (req.method === 'GET') {
        const otherId = id(url.searchParams.get('with'));
        if (otherId === actor.id || !await memberPairExists(actor.id, otherId)) throw new MediaError(404, 'Conversation was not found.');
        const messages = await db.directMessage.findMany({
          where: { OR: [{ fromId: actor.id, toId: otherId }, { fromId: otherId, toId: actor.id }] },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 500,
        });
        return json(200, messages.reverse().map(messageView));
      }
      if (req.method === 'POST') {
        const input = await body(req);
        const otherId = id(input.toId);
        if (otherId === actor.id || !await memberPairExists(actor.id, otherId)) throw new MediaError(404, 'Recipient was not found.');
        const message = await db.$transaction(async tx => {
          const created = await tx.directMessage.create({
            data: { fromId: actor.id, toId: otherId, text: text(input.text, 4000, 'message') },
          });
          await bumpRevisions(tx, [`dm:user:${actor.id}`, `dm:user:${otherId}`]);
          return created;
        });
        return json(201, messageView(message));
      }
    }

    throw new MediaError(404, 'Communication operation was not found.');
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    const code = (error as { code?: string })?.code;
    if (code === 'P2002') return json(409, { error: 'This communication record already exists.' });
    if (code === 'P2025') return json(404, { error: 'The communication record was not found.' });
    console.error('Communication request failed', code ?? (error as Error)?.name);
    return json(500, { error: 'The communication service could not complete this request.' });
  }
}