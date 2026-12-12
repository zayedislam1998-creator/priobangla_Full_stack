import {
  definitions,
  type Block,
  emptyStudio,
  inspectCanvas,
  pages,
  type Studio,
  type Canvas,
} from '../domain/visual.ts';
import { getDatabase } from './database.ts';
import { requireLocalPermission, sameLocalOrigin } from './local-auth.ts';
import { body, json, MediaError } from './media-http.ts';
import { Prisma } from './generated/prisma/client.ts';
import { bumpRevisions } from './sync-bus.ts';

export async function visualRequest(req: Request, url: URL, name: string) {
  const templates = name === 'templates';
  if (!templates && !pages.some((page) => page.toLowerCase() === name)) throw new MediaError(404, 'Unknown page.');
  const key = 'visual:' + name;
  const managing = templates || req.method !== 'GET' || url.searchParams.get('manage') === '1';
  if (req.method !== 'GET' && !sameLocalOrigin(req)) throw new MediaError(403, 'Invalid origin.');
  if (managing) await requireLocalPermission(req, ['pageSections']);
  const db = getDatabase();
  if (req.method === 'GET') {
    if (templates)
      return json(
        200,
        (
          await db.cmsEntry.findMany({ where: { kind: 'visual-template' }, orderBy: { key: 'asc' }, take: 100 })
        ).map((row) => row.draft),
      );
    const row = await db.cmsEntry.findUnique({ where: { key } });
    return json(200, managing ? (row?.draft ?? emptyStudio()) : (row?.published ?? null));
  }
  if (req.method !== 'PUT') throw new MediaError(405, 'Unsupported action.');
  const { action, revision, canvas, title } = await body(req, 192 * 1024);
  function check(value: Canvas, publish = false) {
    try {
      return inspectCanvas(value, publish);
    } catch (e) {
      throw new MediaError(400, (e as Error).message);
    }
  }
  if (templates) {
    check(canvas as Canvas);
    if (typeof title !== 'string' || !title.trim() || title.length > 60 || !(canvas as Canvas).content.length)
      throw new MediaError(400, 'Name a nonempty template.');
    const draft = { title: title.trim(), canvas } as Prisma.InputJsonValue;
    await db.cmsEntry.create({
      data: { kind: 'visual-template', key: 'visual-template:' + crypto.randomUUID(), draft },
    });
    return json(200, draft);
  }
  if (!['save', 'publish', 'restore', 'disable'].includes(String(action)) || typeof action !== 'string')
    throw new MediaError(400, 'Unknown action.');
  if (action !== 'save') await requireLocalPermission(req, ['content']);
  const result = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    const row = await tx.cmsEntry.findUnique({ where: { key } });
    const state = row ? (row.draft as unknown as Studio) : emptyStudio();
    if (state.version !== 1 || state.revision !== revision)
      throw new MediaError(409, 'This page changed. Save a template copy before reloading.');
    const next: Studio = { ...state, revision: state.revision + 1 };
    if (action === 'save' || action === 'publish') next.draft = canvas as Canvas;
    if (action === 'restore') {
      if (!state.previous) throw new MediaError(409, 'No previous version.');
      next.draft = state.previous;
    }
    check(next.draft);
    if (action !== 'save') {
      next.previous = state.live ?? state.previous;
      next.live = action === 'disable' ? null : next.draft;
      const ids = next.live ? check(next.live, true) : [];
      if (next.live) {
        const required = new Set<string>();
        function gather(blocks: Block[]) {
          for (const { type, props } of blocks) {
            if (props.source) required.add(definitions[type].source + ':' + props.source);
            if (props.items) gather(props.items);
          }
        }
        gather(next.live.content);
        if (required.size) {
          const available = await tx.cmsEntry.count({
            where: { key: { in: [...required] }, published: { path: ['status'], equals: 'active' } },
          });
          if (available !== required.size)
            throw new MediaError(409, 'A selected gadget is no longer published. Choose another source.');
        }
      }
      const uniqueIds = [...new Set(ids)].sort();
      if (uniqueIds.length) {
        const matches = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM "MediaAsset" WHERE id = ANY(${uniqueIds}::uuid[]) AND state='READY' AND kind='IMAGE' AND "trashedAt" IS NULL ORDER BY id FOR UPDATE`;
        if (matches.length !== uniqueIds.length) throw new MediaError(409, 'An image is unavailable. Select it again.');
      }
      await tx.cmsAsset.deleteMany({ where: { entryKey: key } });
      const assets = ids.map((assetId) => ({ assetId }));
      const values = {
        draft: next as Prisma.InputJsonValue,
        published: (next.live as Prisma.InputJsonValue) ?? Prisma.DbNull,
        assets: { create: assets },
      };
      await tx.cmsEntry.upsert({ where: { key }, create: { key, kind: 'visual', ...values }, update: values });
    } else {
      const draft = next as Prisma.InputJsonValue;
      await tx.cmsEntry.upsert({ where: { key }, create: { key, kind: 'visual', draft }, update: { draft } });
    }
    await bumpRevisions(tx, ['cms:visual', ...(action !== 'save' ? ['public_media'] : [])]);
    return next;
  });
  return json(200, result);
}
