import { createHash } from 'node:crypto';
import { retainsSections, usesGadget } from './gadget-links.ts';
import { visualRequest } from './visual.ts';
import { getDatabase } from './database.ts';
import type { Prisma } from './generated/prisma/client.ts';
import { Prisma as Db } from './generated/prisma/client.ts';
import { body, json, MediaError } from './media-http.ts';
import { requireLocalPermission, sameLocalOrigin } from './local-auth.ts';

const kinds = new Set(['site', 'layout', 'sections', 'display', 'post-gadget', 'project-gadget', 'content-gadget']);
const uuid = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const fileUrlPattern = new RegExp('/api/library/files/(' + uuid + ')/content', 'gi');
const assetId = new RegExp('^' + uuid + '$', 'i');

function referencedAssets(data: Prisma.InputJsonValue) {
  const pending: Array<{key: string; value: unknown}> = [{key:'', value:data}];
  const found = new Set<string>();
  while (pending.length) {
    const {key, value} = pending.pop()!;
    if (typeof value === 'string') {
      for (const match of value.matchAll(fileUrlPattern)) {
        if (match[1]) found.add(match[1].toLowerCase());
      }
      if (/^(fileIds|sourceFileIds|mediaId|bannerFileId|featuredMediaId)$/.test(key) && assetId.test(value)) {
        found.add(value.toLowerCase());
      }
    } else if (Array.isArray(value)) {
      for (const child of value) pending.push({key, value:child});
    } else if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) pending.push({key, value:item});
    }
  }
  if (found.size > 500) throw new MediaError(400, 'This configuration references too many files.');
  return [...found].sort();
}

function validateMenus(data: unknown) {
  const config = (data as { value?: Record<string, unknown> }).value;
  if (!config || !Array.isArray(config.menusList) || !config.menusList.length || config.menusList.length > 24) throw new MediaError(400, 'Create at least one menu.');
  const validLabel = (value: unknown) => typeof value === 'string' && value.trim() && value.length <= 100;
  const ids = new Set<string>();
  let count = 0;
  function inspect(items: unknown, depth: number) {
    if (!Array.isArray(items) || depth > 6) throw new MediaError(400, 'Invalid navigation hierarchy.');
    for (const item of items) {
      if (++count > 500 || !item || !validLabel(item.label)) throw new MediaError(400, 'Every item needs a label. Use up to 500 items.');
      if (item.url !== null && item.url !== undefined && item.url !== '') {
        try {
          const link = new URL(item.url);
          if (!['https:', 'http:'].includes(link.protocol) || link.username || link.password) throw new Error();
        } catch { throw new MediaError(400, 'Use a valid HTTP(S) menu link.'); }
      }
      if (item.children?.length) inspect(item.children, depth + 1);
    }
  }
  for (const menu of config.menusList) {
    if (!menu || !validLabel(menu.menuName) || !validLabel(menu.menuId) || ids.has(menu.menuId)) throw new MediaError(400, 'Choose a label and a unique ID for each menu.');
    ids.add(menu.menuId);
    inspect(menu.items, 0);
  }
  if (!ids.has(String(config.activeHeaderMenu)) || !ids.has(String(config.activeFooterMenu))) throw new MediaError(400, 'Choose a header menu and a footer menu.');
}

const fingerprint = (value: unknown) =>
  createHash('sha1').update(JSON.stringify(value)).digest('hex').slice(0, 12);

async function cmsSyncSnapshot() {
  const db = getDatabase();
  const [cmsGroups, postAgg, publishedProjects, publishedEvents, mediaAgg, mediaFolders, albumAgg, albumItems] = await Promise.all([
    db.cmsEntry.groupBy({
      by: ['kind'],
      where: { published: { not: Db.DbNull } },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    db.post.aggregate({
      where: { status: 'PUBLISHED' },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    db.project.findMany({
      where: { status: 'PUBLISHED' },
      select: { id: true, slug: true, title: true, description: true, kind: true, coverId: true, acceptingApplications: true },
      orderBy: { id: 'asc' },
    }),
    db.event.findMany({
      where: { status: 'PUBLISHED' },
      select: { id: true, slug: true, title: true, description: true, location: true, startsAt: true, endsAt: true, coverId: true },
      orderBy: { id: 'asc' },
    }),
    db.mediaAsset.aggregate({
      where: { state: { in: ['READY', 'TRASHED'] } },
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    db.mediaFolder.findMany({
      select: { id: true, parentId: true, name: true, trashedAt: true },
      orderBy: { id: 'asc' },
    }),
    db.album.aggregate({
      _count: { _all: true },
      _max: { updatedAt: true },
    }),
    db.albumItem.findMany({
      select: { id: true, albumId: true, position: true, caption: true },
      orderBy: { id: 'asc' },
    }),
  ]);

  const versions: Record<string, string> = {};
  for (const row of cmsGroups) {
    versions[row.kind] = `${row._count._all}:${row._max.updatedAt ? row._max.updatedAt.getTime() : 0}`;
  }
  versions.post = `${postAgg._count._all}:${postAgg._max.updatedAt ? postAgg._max.updatedAt.getTime() : 0}`;
  versions.project = `${publishedProjects.length}:${fingerprint(publishedProjects)}`;
  versions.event = `${publishedEvents.length}:${fingerprint(publishedEvents)}`;
  versions['media-files'] = `${mediaAgg._count._all}:${mediaAgg._max.updatedAt ? mediaAgg._max.updatedAt.getTime() : 0}`;
  versions['media-folders'] = `${mediaFolders.length}:${fingerprint(mediaFolders)}`;
  versions['media-albums'] = `${albumAgg._count._all}:${albumAgg._max.updatedAt ? albumAgg._max.updatedAt.getTime() : 0}:${fingerprint(albumItems)}`;
  return json(200, { versions });
}

export async function handleCms(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const [, , , kind, name, extra] = url.pathname.split('/');
    if (kind === 'sync' && name === undefined && extra === undefined && req.method === 'GET') {
      return await cmsSyncSnapshot();
    }
    if (kind === 'visual' && extra === undefined) return await visualRequest(req, url, name);
    if (!kinds.has(kind) || extra !== undefined || (name && !/^[a-z0-9][a-z0-9_-]{0,150}$/i.test(name))) throw new MediaError(404, 'CMS entry was not found.');
    const key = kind + ':' + name;
    const managing = req.method !== 'GET' || url.searchParams.get('manage') === '1';
    if (req.method !== 'GET' && !sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
    if (managing) {
      const permission = kind === 'display' ? 'builder' : kind === 'sections' ? 'pageSections' : kind === 'post-gadget' ? 'posts' : 'content';
      await requireLocalPermission(req, [permission]);
    }
    const db = getDatabase();
    if (req.method === 'GET') {
      const where = { kind, ...(name && { key }), ...(!managing && { published: { not: Db.DbNull } }) };
      const entries = await db.cmsEntry.findMany({ where, orderBy: { key: 'asc' }, take: name ? 1 : 500 });
      const result = entries.flatMap(entry => {
        const data = managing ? entry.draft : entry.published;
        return data === null ? [] : [data];
      });
      return json(200, name ? result[0] ?? null : result);
    }
    if (req.method === 'PUT' && name) {
      const { data, publication } = await body(req, 1024 * 1024);
      if (!data || typeof data !== 'object' || !['publish', 'draft', 'unpublish'].includes(String(publication))) throw new MediaError(400, 'Invalid CMS data.');
      if (kind === 'site' && name === 'menus') validateMenus(data);
      const snapshot = data as Prisma.InputJsonValue;
      const placement = kind === 'display' && !Array.isArray(data) && typeof (data as Record<string, unknown>).placement === 'string' ? (data as {placement: string}).placement : '';
      await db.$transaction(async tx => {
        if (kind === 'layout' && name === 'main') {
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
          const existing = await tx.cmsEntry.findUnique({ where: { key } });
          if (publication !== 'publish' || !retainsSections(existing?.published, data)) {
            throw new MediaError(409, 'Keep existing sections. Reload the latest layout and use Hidden to hide a section.');
          }
        }
        if (placement && placement !== 'unassigned' && publication === 'publish') {
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${'display:' + placement}, 0))`;
          const replaced = await tx.cmsEntry.findMany({ where: { key: { not: key }, kind, published: { path: ['placement'], equals: placement } } });
          for (const entry of replaced) {
            const draft = { ...(entry.draft as object), status: 'inactive' };
            await tx.cmsEntry.update({ where: { key: entry.key }, data: { draft, published: Db.DbNull } });
            await tx.cmsAsset.deleteMany({ where: { entryKey: entry.key } });
          }
        }
        const published = publication === 'publish' ? snapshot : publication === 'unpublish' ? Db.DbNull : undefined;
        await tx.cmsEntry.upsert({ where: { key }, create: { key, kind, draft: snapshot, published }, update: { draft: snapshot, published } });
        if (publication !== 'draft') {
          await tx.cmsAsset.deleteMany({ where: { entryKey: key } });
          if (publication === 'publish') {
            const ids = referencedAssets(snapshot);
            for (const assetId of ids) {
              const matches = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "MediaAsset" WHERE id = ${assetId}::uuid AND state = 'READY' FOR UPDATE`;
              if (!matches.length) throw new MediaError(409, 'A published file is unavailable. Select it again.');
            }
            if (ids.length) await tx.cmsAsset.createMany({ data: ids.map(assetId => ({entryKey:key, assetId})) });
          }
        }
      }, { timeout: 15000 });
      return json(200, snapshot);
    }
    if (req.method === 'DELETE' && name) {
      if (kind === 'layout' && name === 'main') throw new MediaError(409, 'The page layout cannot be deleted.');
      await db.$transaction(async tx => {
        if (['display', 'project-gadget', 'post-gadget', 'content-gadget'].includes(kind)) {
          const links = await tx.cmsEntry.findMany({
            where: { kind: { in: ['layout', 'visual', 'visual-template'] } },
            select: { kind: true, draft: true, published: true },
          });
          const target = await tx.cmsEntry.findUnique({ where: { key } });
          const first = kind === 'project-gadget' ? await tx.cmsEntry.findFirst({
            where: { kind, published: { path: ['status'], equals: 'active' } }, orderBy: { key: 'asc' },
          }) : null;
          if (usesGadget(links, kind, name, target?.published as {id:string}, first?.key.slice(kind.length + 1))) {
            throw new MediaError(409, 'This gadget is linked to a page, saved version or template. Change the linked source first.');
          }
        }
        await tx.cmsEntry.deleteMany({ where: { key, kind } });
      });
      return json(200, null);
    }
    throw new MediaError(404, 'CMS operation was not found.');
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    const code = (error as {code?: string})?.code;
    if (code === 'P2034') return json(409, { error: 'Another editor changed this entry. Reload and try again.' });
    console.error('CMS request failed', code ?? (error as Error)?.name);
    return json(500, { error: 'The CMS could not complete the request.' });
  }
}

