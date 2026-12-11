import { randomUUID } from 'node:crypto';
import { getDatabase } from './database.ts';
import type { Album, AlbumItem, Prisma } from './generated/prisma/client.ts';
import type { MediaAlbumRecord, AlbumItemRecord } from '../domain/media';
import { id, optionalId, text, MediaError } from './media-http.ts';
import { bumpRevisions } from './sync-bus.ts';

export function albumRecord(album: Album & {_count: {items: number}}): MediaAlbumRecord {
  return {
    id: album.id, name: album.title, type: album.kind === 'VIDEO' ? 'video' : 'photo',
    coverFileId: album.coverId, eventId: album.eventId ?? undefined, itemCount: album._count.items, visibility: album.status === 'PUBLISHED' ? 'public' : 'private',
    status: album.status === 'ARCHIVED' ? 'trash' : 'active', createdBy: '',
    createdAt: album.createdAt.toISOString(), updatedAt: album.updatedAt.toISOString(),
  };
}

export function itemRecord(item: AlbumItem): AlbumItemRecord {
  return { id: item.id, fileId: item.assetId, position: item.position, caption: item.caption ?? '', altOverride: '' };
}

export async function editAlbum(albumId: string | null, value: Record<string, unknown>) {
  const db = getDatabase();
  return db.$transaction(async tx => {
    const old = albumId && (await lockAlbum(tx, albumId), await tx.album.findUniqueOrThrow({ where: { id: albumId } }));
    const kind = old ? old.kind : value.type === 'video' ? 'VIDEO' : 'IMAGE';
    const data: Prisma.AlbumUncheckedUpdateInput = {};
    if (value.title !== undefined || !old) data.title = text(value.title, 255, 'album name');
    if (value.status !== undefined) {
      if (value.status !== 'PUBLISHED' && value.status !== 'DRAFT' && value.status !== 'ARCHIVED') throw new MediaError(400, 'Invalid album status.');
      data.status = value.status;
    }
    if (value.coverId !== undefined) {
      const coverId = optionalId(value.coverId);
      if (coverId) await lockAsset(tx, coverId, 'IMAGE');
      data.coverId = coverId;
    }
    if (!old) {
      const created = await tx.album.create({
        data: { slug: randomUUID(), title: data.title as string, kind, coverId: data.coverId as string | null | undefined, status: data.status as 'PUBLISHED' | 'DRAFT' | 'ARCHIVED' | undefined },
        include: { _count: { select: { items: true } } },
      });
      await bumpRevisions(tx, ['albums', ...(created.status === 'PUBLISHED' ? ['public_media'] : [])]);
      return created;
    }
    const updated = await tx.album.update({ where: { id: old.id }, data, include: { _count: { select: { items: true } } } });
    await bumpRevisions(tx, ['albums', ...(old.status === 'PUBLISHED' || updated.status === 'PUBLISHED' ? ['public_media'] : [])]);
    return updated;
  });
}

async function lockAlbum(tx: Prisma.TransactionClient, albumId: string) {
  const rows = await tx.$queryRaw<{id: string}[]>`SELECT id FROM "Album" WHERE id = ${albumId}::uuid FOR UPDATE`;
  if (!rows.length) throw new MediaError(404, 'Album was not found.');
}

async function lockAsset(tx: Prisma.TransactionClient, assetId: string, kind: 'IMAGE' | 'VIDEO' | 'OTHER') {
  const rows = await tx.$queryRaw<{id: string; kind: string}[]>`SELECT id, kind FROM "MediaAsset" WHERE id = ${assetId}::uuid AND state = 'READY' FOR UPDATE`;
  if (rows[0]?.kind !== kind) throw new MediaError(422, 'Choose an available file of the correct type from the file library.');
}

export async function editAlbumItems(albumId: string, input: Record<string, unknown>) {
  return getDatabase().$transaction(async tx => {
    await lockAlbum(tx, albumId);
    const album = await tx.album.findUniqueOrThrow({ where: { id: albumId } });
    const albumScopes = ['albums', ...(album.status === 'PUBLISHED' ? ['public_media'] : [])];
    if (input.action === 'add') {
      const assetId = id(input.assetId);
      await lockAsset(tx, assetId, album.kind);
      const existing = await tx.albumItem.findFirst({ where: { albumId, assetId } });
      if (existing) return itemRecord(existing);
      const tail = await tx.albumItem.findFirst({ where: { albumId }, orderBy: { position: 'desc' } });
      const item = await tx.albumItem.create({ data: { albumId, assetId, position: (tail?.position ?? -1) + 1, caption: text(input.caption ?? '', 1000, 'caption', false) } });
      await bumpRevisions(tx, albumScopes);
      return itemRecord(item);
    }
    if (input.action === 'reorder') {
      if (!Array.isArray(input.ids) || input.ids.length > 1_000) throw new MediaError(400, 'Invalid album order.');
      const ids = input.ids.map(id);
      const existing = await tx.albumItem.findMany({ where: { albumId }, orderBy: { position: 'asc' }, select: { id: true, position: true } });
      const existingIds = new Set(existing.map(item => item.id));
      if (existing.length !== ids.length || new Set(ids).size !== ids.length || ids.some(itemId => !existingIds.has(itemId))) {
        throw new MediaError(409, 'Reload the album before reordering it.');
      }
      if (ids.length) {
        // Offset old positions to avoid transient unique-key collisions.
        await tx.albumItem.updateMany({ where: { albumId }, data: { position: { increment: (existing.at(-1)?.position ?? 0) + ids.length + 1 } } });
        for (const [position, itemId] of ids.entries()) {
          await tx.albumItem.update({ where: { id: itemId }, data: { position } });
        }
        await bumpRevisions(tx, albumScopes);
      }
      return null;
    }
    const itemId = id(input.itemId);
    const item = await tx.albumItem.findFirst({ where: { id: itemId, albumId } });
    if (!item) throw new MediaError(404, 'Album item was not found.');
    if (input.action === 'move') {
      if (input.direction !== 'up' && input.direction !== 'down') throw new MediaError(400, 'Invalid move.');
      const up = input.direction === 'up';
      const adjacent = await tx.albumItem.findFirst({
        where: { albumId, position: up ? { lt: item.position } : { gt: item.position } },
        orderBy: { position: up ? 'desc' : 'asc' },
      });
      if (!adjacent) return null;
      const tail = await tx.albumItem.findFirstOrThrow({ where: { albumId }, orderBy: { position: 'desc' } });
      await tx.albumItem.update({ where: { id: item.id }, data: { position: tail.position + 1 } });
      await tx.albumItem.update({ where: { id: adjacent.id }, data: { position: item.position } });
      await tx.albumItem.update({ where: { id: item.id }, data: { position: adjacent.position } });
      await bumpRevisions(tx, albumScopes);
      return null;
    }
    if (input.action === 'remove') {
      await tx.albumItem.delete({ where: { id: item.id } });
      await bumpRevisions(tx, albumScopes);
      return null;
    }
    if (input.action === 'caption') {
      const updated = itemRecord(await tx.albumItem.update({ where: { id: item.id }, data: { caption: text(input.caption, 1000, 'caption', false) } }));
      await bumpRevisions(tx, albumScopes);
      return updated;
    }
    throw new MediaError(400, 'Unknown album action.');
  });
}
