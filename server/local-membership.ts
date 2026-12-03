import { getDatabase } from './database.ts';
import { body, id, json, MediaError, optionalId, page, pageSize, text } from './media-http.ts';
import { localPermissionsForAccount, readLocalUser, sameLocalOrigin } from './local-auth.ts';
import { accountView, memberFields, membershipExpiry } from './member-account.ts';
import { documentRecord, downloadMemberDocument, uploadMemberDocument } from './member-documents.ts';
import type { MembershipPlan } from './generated/prisma/client.ts';

const planView = (plan: MembershipPlan) => ({ ...plan, price: Number(plan.price) });
const recentOrder = [{ submittedAt: 'desc' as const }, { id: 'desc' as const }];
const requestIncludes = { account: { select: { email: true, profile: { select: { displayName: true } } } }, plan: { select: { name: true } } } as const;

export async function handleMembership(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const [, , , section, value, extra] = url.pathname.split('/');
    const method = req.method;
    if (extra !== undefined) throw new MediaError(404, 'Membership operation was not found.');
    if (method !== 'GET' && !sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
    const db = getDatabase();
    if (section === 'plans' && !value && method === 'GET') {
      return json(200, (await db.membershipPlan.findMany({ where: { active: true }, orderBy: [{ price: 'asc' }, { id: 'asc' }] })).map(planView));
    }
    const actor = await readLocalUser(req);
    if (!actor) throw new MediaError(401, 'Sign in to access membership.');
    const permissions = await localPermissionsForAccount(actor.id, actor.role);
    const canManagePeople = permissions.has('people');
    const canManagePackages = permissions.has('packages');
    if (section === 'me' && !value) {
      if (method === 'GET') {
        const requests = await db.membershipRequest.findMany({ where: { accountId: actor.id }, orderBy: recentOrder, take: 24, include: { plan: { select: { name: true } } } });
        return json(200, { member: actor, requests });
      }
      if (method === 'PATCH') {
        const input = await body(req);
        const profile = { displayName: text(input.name, 160, 'name'), phone: text(input.phone ?? '', 50, 'phone', false), address: text(input.address ?? '', 300, 'address', false) };
        await db.profile.upsert({ where: { accountId: actor.id }, create: { accountId: actor.id, ...profile }, update: profile });
        return json(200, accountView(await db.account.findUniqueOrThrow({ where: { id: actor.id }, select: memberFields })));
      }
    }
    if (section === 'documents') {
      if (method === 'GET' && value) return await downloadMemberDocument(id(value), actor.id, canManagePeople);
      if (method === 'GET' && !value) {
        const accountId = optionalId(url.searchParams.get('account'));
        if (accountId && !canManagePeople && accountId !== actor.id) throw new MediaError(403, 'Document access is restricted.');
        const where = canManagePeople ? (accountId ? { accountId } : {}) : { accountId: actor.id };
        const rows = await db.memberDocument.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 });
        return json(200, rows.map(documentRecord));
      }
      if (method === 'POST' && !value) return json(201, await uploadMemberDocument(req, actor.id, text(url.searchParams.get('name'), 255, 'file name')));
    }
    if (section === 'requests' && !value && method === 'POST') {
      if (actor.role !== 'Member') throw new MediaError(403, 'Apply from a member account.');
      const input = await body(req);
      if (input.consent !== true) throw new MediaError(400, 'Consent is required.');
      const planId = id(input.planId);
      return json(201, await db.$transaction(async tx => {
        await tx.$queryRaw`SELECT id FROM "Account" WHERE id = ${actor.id}::uuid FOR UPDATE`;
        const plans = await tx.$queryRaw<{id:string}[]>`SELECT id FROM "MembershipPlan" WHERE id = ${planId}::uuid AND active FOR SHARE`;
        if (!plans.length) throw new MediaError(404, 'This package is unavailable.');
        const membership = await tx.membership.findUnique({ where: { accountId: actor.id } });
        if (membership && membership.expiresAt === null) throw new MediaError(409, 'Your membership does not expire.');
        return tx.membershipRequest.create({ data: { accountId: actor.id, planId, kind: membership ? 'RENEWAL' : 'NEW' } });
      }));
    }
    if (section === 'members' && method === 'GET' && !value) {
      if (!canManagePeople) throw new MediaError(403, 'People management permission is required.');
      const accounts = await db.account.findMany({ where: { status: 'ACTIVE', roles: { some: { role: { key: 'member' } } } }, select: memberFields, orderBy: { createdAt: 'desc' }, take: 200 });
      return json(200, accounts.map(accountView));
    }
    if (section === 'plans' && ((method === 'POST' && !value) || (method === 'PATCH' && value))) {
      if (!canManagePackages) throw new MediaError(403, 'Package management permission is required.');
      const input = await body(req);
      const name = text(input.name, 160, 'package name');
      const price = input.price, maxEvents = input.maxEvents, billingCycle = input.billingCycle;
      if (typeof price !== 'number' || !Number.isFinite(price) || price < 0 || price > 99_999_999 || typeof maxEvents !== 'number' || !Number.isInteger(maxEvents) || maxEvents < 0 || maxEvents > 100_000 || !['Monthly', 'Yearly', 'One-time'].includes(String(billingCycle)) || !Array.isArray(input.features) || input.features.length > 40) throw new MediaError(400, 'Check the package price, billing cycle, event limit and benefits.');
      const features = input.features.map(feature => text(feature, 240, 'benefit'));
      const colorTheme = text(input.colorTheme ?? 'orange', 24, 'theme');
      const data = { name, price, maxEvents, billingCycle: String(billingCycle), features, colorTheme };
      if (!value) return json(201, planView(await db.membershipPlan.create({ data })));
      const planId = id(value);
      const updated = await db.$transaction(async tx => {
        const [existing] = await tx.$queryRaw<{billingCycle:string}[]>`SELECT "billingCycle" FROM "MembershipPlan" WHERE id = ${planId}::uuid FOR UPDATE`;
        if (!existing) throw new MediaError(404, 'Package was not found.');
        if (existing.billingCycle !== data.billingCycle && await tx.membershipRequest.count({ where:{planId} })) {
          throw new MediaError(409, 'Create a new package to change the billing cycle of a package already used in an application.');
        }
        return tx.membershipPlan.update({ where:{id:planId}, data });
      });
      return json(200, planView(updated));
    }
    if (section === 'plans' && method === 'DELETE' && value) {
      if (!canManagePackages) throw new MediaError(403, 'Package management permission is required.');
      await db.membershipPlan.update({ where: { id: id(value) }, data: { active: false } });
      return json(200, null);
    }
    if (section === 'requests' && method === 'GET' && !value) {
      if (!canManagePackages) throw new MediaError(403, 'Membership request access is not allowed.');
      const limit = pageSize(url);
      const cursor = optionalId(url.searchParams.get('cursor'));
      const result = await db.membershipRequest.findMany({ include: requestIncludes, take: limit + 1, orderBy: recentOrder, ...(cursor && { cursor: { id: cursor }, skip: 1 }) });
      return json(200, page(result, limit));
    }
    if (section === 'requests' && method === 'PATCH' && value) {
      if (!canManagePackages) throw new MediaError(403, 'Membership request review is not allowed.');
      const { status } = await body(req);
      if (status !== 'APPROVED' && status !== 'REJECTED') throw new MediaError(400, 'Choose an approval decision.');
      const requestId = id(value);
      return json(200, await db.$transaction(async tx => {
        const row = await tx.membershipRequest.findUnique({ where: { id: requestId }, include: { plan: true } });
        if (!row) throw new MediaError(404, 'Request was not found.');
        await tx.$queryRaw`SELECT id FROM "Account" WHERE id = ${row.accountId}::uuid FOR UPDATE`;
        const decision = await tx.membershipRequest.updateMany({ where: { id: requestId, status: { in: ['SUBMITTED', 'IN_REVIEW'] } }, data: { status, reviewedAt: new Date() } });
        if (!decision.count) throw new MediaError(409, 'This request has already been reviewed.');
        if (status === 'APPROVED') {
          const now = new Date();
          const previous = await tx.membership.findUnique({ where: { accountId: row.accountId } });
          const from = previous?.expiresAt && previous.expiresAt > now ? previous.expiresAt : now;
          const data = { planId: row.planId, expiresAt: membershipExpiry(from, row.plan.billingCycle) };
          await tx.membership.upsert({ where: { accountId: row.accountId }, update: data, create: {
            ...data, accountId: row.accountId, number: 'PB-' + row.accountId.replace(/-/g, '').slice(0, 28).toUpperCase(),
          } });
        }
        await tx.auditEvent.create({ data: { actorId: actor.id, action: 'membership.' + status.toLowerCase(), targetType: 'membership_request', targetId: requestId } });
        return tx.membershipRequest.findUniqueOrThrow({ where: { id: requestId }, include: requestIncludes });
      }));
    }
    throw new MediaError(404, 'Membership operation was not found.');
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    const code = (error as {code?: string})?.code;
    if (code === 'P2002') return json(409, { error: 'This package name or an open membership request already exists.' });
    if (code === 'P2025') return json(404, { error: 'The membership record was not found.' });
    console.error('Membership operation failed', code ?? (error as Error)?.name);
    return json(500, { error: 'The membership service could not complete the request.' });
  }
}
