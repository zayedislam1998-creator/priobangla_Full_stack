import { createHash } from 'node:crypto';
import { getDatabase } from './database.ts';
import { requireLocalPermission, sameLocalOrigin } from './local-auth.ts';
import { body, id, json, MediaError, text } from './media-http.ts';
import { rateLimit, requesterKey } from './rate-limit.ts';

const statuses = { New: 'NEW', Reviewed: 'REVIEWED', Resolved: 'RESOLVED' } as const;
const statusLabels = { NEW: 'New', REVIEWED: 'Reviewed', RESOLVED: 'Resolved' } as const;

function contactView(row: {
  id: string; name: string; email: string; message: string; status: keyof typeof statusLabels;
  createdAt: Date; reviewedAt: Date | null;
}) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    message: row.message,
    status: statusLabels[row.status],
    createdAt: row.createdAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null,
  };
}

export async function handleContact(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const segments = url.pathname.slice('/api/contact/'.length).split('/');
    const [section, key, extra] = segments;

    if (url.pathname === '/api/contact' && req.method === 'POST') {
      if (!sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
      rateLimit('contact-ip:' + requesterKey(req), 6, 60 * 60 * 1000);
      const input = await body(req);
      const name = text(input.name, 160, 'name');
      const email = text(input.email, 254, 'email address').toLowerCase();
      const message = text(input.message, 5000, 'message');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new MediaError(400, 'Enter a valid email address.');
      if (typeof input.website === 'string' && input.website.trim()) return json(202, { submitted: true });
      const emailKey = createHash('sha256').update(email).digest('hex');
      rateLimit('contact-email:' + emailKey, 3, 60 * 60 * 1000);
      const submission = await getDatabase().contactSubmission.create({ data: { name, email, message } });
      return json(201, { submitted: true, id: submission.id });
    }

    if (section !== 'manage' || extra !== undefined) throw new MediaError(404, 'Contact route was not found.');
    if (req.method !== 'GET' && !sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
    const staff = await requireLocalPermission(req, ['people']);
    const db = getDatabase();

    if (req.method === 'GET' && !key) {
      const submissions = await db.contactSubmission.findMany({
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
        take: 200,
      });
      return json(200, submissions.map(contactView));
    }

    if (req.method === 'PATCH' && key) {
      const input = await body(req);
      if (typeof input.status !== 'string' || !Object.hasOwn(statuses, input.status)) throw new MediaError(400, 'Choose a valid contact status.');
      const submissionId = id(key);
      const statusKey = input.status as keyof typeof statuses;
      const status = statuses[statusKey];
      const updated = await db.$transaction(async tx => {
        const row = await tx.contactSubmission.update({
          where: { id: submissionId },
          data: { status, reviewedBy: staff.id, reviewedAt: new Date() },
        });
        await tx.auditEvent.create({
          data: {
            actorId: staff.id,
            action: 'contact_reviewed',
            targetType: 'contact_submission',
            targetId: row.id,
            details: { summary: 'Contact submission status updated.', status: statusKey },
          },
        });
        return row;
      });
      return json(200, contactView(updated));
    }

    throw new MediaError(404, 'Contact operation was not found.');
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    const code = (error as { code?: string })?.code;
    if (code === 'P2025') return json(404, { error: 'Contact submission was not found.' });
    console.error('Contact request failed', code ?? (error as Error)?.name);
    return json(500, { error: 'The contact service could not complete this request.' });
  }
}