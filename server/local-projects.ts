import { randomUUID } from 'node:crypto';
import { medicalProjectSlug, reviewOptions, type ApplicationStatus, type ProjectApplicationRecord, type ProjectRecord } from '../domain/projects.ts';
import { getDatabase } from './database.ts';
import type { Prisma } from './generated/prisma/client.ts';
import { requireLocalPermission, sameLocalOrigin } from './local-auth.ts';
import { body, id, json, MediaError, optionalId, page, pageSize, text } from './media-http.ts';
import { fileRecord } from './library-data.ts';
import { albumRecord } from './album-data.ts';
import { bumpRevisions } from './sync-bus.ts';

function includeProject(editor: boolean) {
  return {
    cover: { include: { variants: true } },
    images: { orderBy: { position: 'asc' as const }, include: { asset: { include: { variants: true } } } },
    albums: {
      where: { album: { status: editor ? { not: 'ARCHIVED' as const } : 'PUBLISHED' as const } },
      orderBy: { position: 'asc' as const }, include: { album: { include: { _count: { select: { items: true } } } } },
    },
  } satisfies Prisma.ProjectInclude;
}

function projectRecord(project: Prisma.ProjectGetPayload<{ include: ReturnType<typeof includeProject> }>): ProjectRecord {
  return {
    id: project.id, slug: project.slug, title: project.title, description: project.description ?? '',
    kind: project.kind, status: project.status, acceptingApplications: project.acceptingApplications,
    cover: project.cover?.state === 'READY' ? fileRecord(project.cover) : null,
    images: project.images.filter(entry => entry.asset.state === 'READY').map(entry => fileRecord(entry.asset)),
    albums: project.albums.map(entry => albumRecord(entry.album)),
  };
}

function references(value: unknown, label: string) {
  if (!Array.isArray(value) || value.length > 24) throw new MediaError(400, 'Select up to 24 ' + label + '.');
  return [...new Set(value.map(id))];
}

function slugifyProject(value: string) {
  const slug = value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return slug || `project-${randomUUID().slice(0, 8)}`;
}

async function uniqueProjectSlug(tx: Prisma.TransactionClient, desired: string, excludeId?: string) {
  const base = slugifyProject(desired);
  let candidate = base;
  for (let suffix = 2; suffix < 200; suffix++) {
    const clash = await tx.project.findFirst({
      where: { slug: candidate, ...(excludeId ? { id: { not: excludeId } } : {}) },
      select: { id: true },
    });
    if (!clash) return candidate;
    candidate = `${base.slice(0, 110)}-${suffix}`;
  }
  return `${base.slice(0, 100)}-${randomUUID().slice(0, 8)}`;
}

async function saveProject(projectId: string | null, input: Record<string, unknown>, actorId: string) {
  const title = text(input.title, 255, 'project name');
  if (typeof input.description !== 'string' || input.description.length > 12000 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(input.description)) {
    throw new MediaError(400, 'Enter a description of up to 12,000 characters.');
  }
  const { kind, status, acceptingApplications } = input;
  if (kind !== 'GENERAL' && kind !== 'MEDICAL_SUPPORT') throw new MediaError(400, 'Choose a valid project type.');
  if (status !== 'DRAFT' && status !== 'PUBLISHED' && status !== 'ARCHIVED') throw new MediaError(400, 'Choose a valid publication status.');
  if (typeof acceptingApplications !== 'boolean') throw new MediaError(400, 'Choose whether applications are open.');
  const requestedSlug = typeof input.slug === 'string' && input.slug.trim() ? text(input.slug, 150, 'project URL slug') : '';
  const coverId = optionalId(input.coverId);
  const imageIds = references(input.imageIds, 'images');
  const albumIds = references(input.albumIds, 'albums');
  return getDatabase().$transaction(async tx => {
    let currentSlug = '';
    if (projectId) {
      const existing = await tx.$queryRaw<{ kind: string; slug: string }[]>`SELECT kind, slug FROM "Project" WHERE id = ${projectId}::uuid FOR UPDATE`;
      if (!existing.length) throw new MediaError(404, 'Project was not found.');
      if (existing[0].kind !== kind) throw new MediaError(400, 'Project type is set when a project is created.');
      currentSlug = existing[0].slug;
    }
    const assetIds = [...new Set([...imageIds, ...(coverId ? [coverId] : [])])].sort();
    if (assetIds.length) {
      const available = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "MediaAsset" WHERE id = ANY(${assetIds}::uuid[]) AND kind = 'IMAGE' AND state = 'READY' ORDER BY id FOR UPDATE`;
      if (available.length !== assetIds.length) throw new MediaError(409, 'A selected image is unavailable. Choose another file.');
    }
    if (albumIds.length && await tx.album.count({ where: { id: { in: albumIds }, status: { not: 'ARCHIVED' } } }) !== albumIds.length) {
      throw new MediaError(409, 'A selected album is unavailable.');
    }
    const uuidSlug = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(currentSlug);
    const resolvedSlug = kind === 'MEDICAL_SUPPORT'
      ? medicalProjectSlug
      : requestedSlug
        ? await uniqueProjectSlug(tx, requestedSlug, projectId ?? undefined)
        : !projectId || uuidSlug
          ? await uniqueProjectSlug(tx, title, projectId ?? undefined)
          : currentSlug;
    const data = { title, slug: resolvedSlug, description: input.description as string, kind, status, acceptingApplications, coverId } as const;
    const project = projectId ? await tx.project.update({ where: { id: projectId }, data })
      : await tx.project.create({ data });
    await tx.projectImage.deleteMany({ where: { projectId: project.id } });
    await tx.projectAlbum.deleteMany({ where: { projectId: project.id } });
    if (imageIds.length) await tx.projectImage.createMany({ data: imageIds.map((assetId, position) => ({ projectId: project.id, assetId, position })) });
    if (albumIds.length) await tx.projectAlbum.createMany({ data: albumIds.map((albumId, position) => ({ projectId: project.id, albumId, position })) });
    await tx.auditEvent.create({ data: { actorId, action: projectId ? 'project.update' : 'project.create', targetType: 'project', targetId: project.id } });
    await bumpRevisions(tx, ['projects', ...(status === 'PUBLISHED' ? ['public_media'] : [])]);
    return projectRecord(await tx.project.findUniqueOrThrow({ where: { id: project.id }, include: includeProject(true) }));
  });
}

const projectFilter = { status: 'PUBLISHED' as const };
type ApplicationWithProject = Prisma.ProjectApplicationGetPayload<{ include: { project: { select: { title: true } } } }>;
const applicationInclude = { project: { select: { title: true } } } as const;

function applicationRecord(record: ApplicationWithProject): ProjectApplicationRecord {
  const fields = record.answers && typeof record.answers === 'object' && !Array.isArray(record.answers) ? record.answers : {};
  return {
    id: record.id, projectTitle: record.project.title, name: record.name, email: record.email,
    phone: typeof fields.phone === 'string' ? fields.phone : '', location: typeof fields.location === 'string' ? fields.location : '',
    status: record.status, submittedAt: record.submittedAt.toISOString(),
  };
}

function applicationEmail(value: unknown) {
  const email = text(value, 254, 'email address').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new MediaError(400, 'Enter a valid email address.');
  return email;
}

async function apply(slug: string, input: Record<string, unknown>) {
  const reference = id(input.reference);
  const email = applicationEmail(input.email);
  const name = text(input.name, 160, 'full name');
  const phone = text(input.phone ?? '', 50, 'phone number', false);
  const location = text(input.location ?? '', 180, 'city or area', false);
  if (input.consent !== true) throw new MediaError(400, 'Consent is required to submit an application.');

  const db = getDatabase();
  const project = await db.project.findUnique({ where: { slug }, select: { id: true } });
  if (!project) throw new MediaError(404, 'Applications are unavailable for this project.');
  try {
    return await db.$transaction(async tx => {
      const rows = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "Project" WHERE id = ${project.id}::uuid AND status = 'PUBLISHED' AND "acceptingApplications" FOR SHARE`;
      if (!rows.length) throw new MediaError(404, 'Applications are unavailable for this project.');
      return await tx.projectApplication.create({
        data: { id: reference, projectId: project.id, name, email, consentedAt: new Date(), answers: { phone, location } },
        select: { id: true, status: true },
      });
    });
  } catch (error) {
    if ((error as {code?: string})?.code !== 'P2002') throw error;
    const existing = await db.projectApplication.findFirst({ where: { id: reference, projectId: project.id, email }, select: { id: true, status: true } });
    if (existing) return existing;
    throw new MediaError(409, 'The application reference is in use. Reload the form and retry.');
  }
}

async function review(applicationId: string, input: Record<string, unknown>, actorId: string) {
  const status = input.status as ApplicationStatus;
  const from = input.from as ApplicationStatus;
  if (!Object.hasOwn(reviewOptions, from) || !reviewOptions[from].includes(status)) throw new MediaError(400, 'Choose an available review decision.');
  return getDatabase().$transaction(async tx => {
    const result = await tx.projectApplication.updateMany({ where: { id: applicationId, status: from }, data: { status } });
    if (!result.count) throw new MediaError(409, 'The application status changed. Refresh the review list.');
    await tx.auditEvent.create({ data: { actorId, action: 'application.' + status.toLowerCase(), targetType: 'project_application', targetId: applicationId } });
    return applicationRecord(await tx.projectApplication.findUniqueOrThrow({ where: { id: applicationId }, include: applicationInclude }));
  });
}

const requestWindows = new Map<string, { until: number; calls: number }>();
function limitPublicAction(operation: string, maximum: number) {
  const now = Date.now();
  const existing = requestWindows.get(operation);
  const window = existing && existing.until > now ? existing : { until: now + 60_000, calls: 0 };
  if (++window.calls > maximum) throw new MediaError(429, 'Too many requests. Try again in a minute.');
  requestWindows.set(operation, window);
}

export async function handleProjects(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const [, , , section, key, extra] = url.pathname.split('/');
    if (extra !== undefined) throw new MediaError(404, 'Project operation was not found.');
    const db = getDatabase();

    if (req.method !== 'GET' && !sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
    if (section === 'status' && !key && req.method === 'POST') {
      limitPublicAction('status', 30);
      const input = await body(req);
      const record = await db.projectApplication.findFirst({
        where: { id: id(input.reference), email: applicationEmail(input.email) }, select: { status: true },
      });
      if (!record) throw new MediaError(404, 'No application matched that reference and email address.');
      return json(200, record);
    }
    if (section && key === 'apply' && req.method === 'POST') {
      limitPublicAction('apply', 20);
      return json(201, await apply(text(section, 160, 'project'), await body(req)));
    }

    const managing = section === 'manage' || section === 'applications';
    const actor = managing ? await requireLocalPermission(req, ['content']) : null;
    if (section === 'applications') {
      if (req.method === 'PATCH' && key && actor) return json(200, await review(id(key), await body(req), actor.id));
      if (req.method === 'GET' && !key) {
        const limit = pageSize(url);
        const cursor = optionalId(url.searchParams.get('cursor'));
        const status = url.searchParams.get('status') as ApplicationStatus | null;
        const projectId = optionalId(url.searchParams.get('project'));
        if (status && !Object.hasOwn(reviewOptions, status)) throw new MediaError(400, 'Invalid application status.');
        const list = await db.projectApplication.findMany({
          where: { ...(status && { status }), ...(projectId && { projectId }) },
          take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }),
          orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }], include: applicationInclude,
        });
        return json(200, page(list.map(applicationRecord), limit));
      }
    } else if (managing && actor && req.method === 'POST' && !key) {
      return json(201, await saveProject(null, await body(req), actor.id));
    } else if (managing && actor && req.method === 'PUT' && key) {
      return json(200, await saveProject(id(key), await body(req), actor.id));
    } else if (req.method === 'GET' && (!section || (section === 'manage' && !key))) {
      const limit = pageSize(url);
      const cursor = optionalId(url.searchParams.get('cursor'));
      const q = text(url.searchParams.get('q') ?? '', 120, 'search', false);
      const list = await db.project.findMany({
        where: { ...(actor ? {} : projectFilter), ...(q && { title: { contains: q, mode: 'insensitive' } }) },
        take: limit + 1, ...(cursor && { cursor: { id: cursor }, skip: 1 }),
        orderBy: [{ title: 'asc' }, { id: 'asc' }], include: includeProject(Boolean(actor)),
      });
      return json(200, page(list.map(projectRecord), limit));
    } else if (!managing && section && !key && req.method === 'GET') {
      const project = await db.project.findFirst({ where: { slug: section, ...projectFilter }, include: includeProject(false) });
      if (!project) throw new MediaError(404, 'Project was not found.');
      return json(200, projectRecord(project));
    }
    throw new MediaError(404, 'Project operation was not found.');
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    const code = (error as {code?: string})?.code;
    if (code === 'P2002') return json(409, { error: 'This project already exists. Edit the existing record.' });
    if (code === 'P2003' || code === 'P2034') return json(409, { error: 'A related record changed. Refresh the editor and try again.' });
    console.error('Projects request failed', code ?? (error as Error)?.name);
    return json(500, { error: 'The projects service could not complete this request.' });
  }
}
