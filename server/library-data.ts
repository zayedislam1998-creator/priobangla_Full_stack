import { rm } from 'node:fs/promises';
import { deleteAssetVariantBlobs } from './media-blobs.ts';
import { diskName, legacyMediaRoot, legacyStorePath, storageWarning, treeWrite, virtualPlace } from './media-tree.ts';
import { getDatabase } from './database.ts';
import type { MediaAsset, MediaVariant as StoredVariant, MediaFolder, Prisma } from './generated/prisma/client.ts';
import type { MediaFileRecord, MediaFolderRecord, MediaLibraryStats } from '../domain/media';
import { cleanFilename, getMediaPolicy } from './media-storage.ts';
import { MediaError, optionalId, text } from './media-http.ts';
import { bumpRevisions } from './sync-bus.ts';

export const publicAsset = (): Prisma.MediaAssetWhereInput => ({
  OR: [
    { isPublic: true },
    { albumItems: { some: { album: { status: 'PUBLISHED' } } } },
    { covers: { some: { status: 'PUBLISHED' } } },
    { eventCovers: { some: { status: 'PUBLISHED' } } },
    { projectCovers: { some: { status: 'PUBLISHED' } } },
    { projectImages: { some: { project: { status: 'PUBLISHED' } } } },
    { cmsUses: { some: {} } },
    { postCovers: { some: { status: 'PUBLISHED', publishedAt: { lte: new Date() } } } },
    { postBlocks: { some: { post: { status: 'PUBLISHED', publishedAt: { lte: new Date() } } } } },
  ],
});
export const visibleAsset = (): Prisma.MediaAssetWhereInput => ({ state: 'READY', ...publicAsset() });

export function fileRecord(asset: MediaAsset & { variants: StoredVariant[] }): MediaFileRecord {
  const rev = asset.contentRevision || 1;
  const baseUrl = '/api/library/files/' + asset.id + '/content';
  const url = `${baseUrl}?v=${rev}`;
  const variants = Object.fromEntries(asset.variants.map(variant => [variant.name, {
    url: `${baseUrl}?variant=${variant.name}&v=${rev}`,
    width: variant.width ?? 0,
    height: variant.height ?? 0,
    bytes: Number(variant.byteSize),
    format: variant.contentType === 'image/avif' ? 'avif' : variant.contentType === 'image/jpeg' ? 'jpeg' : 'webp',
  }]));
  const largest = [...asset.variants].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0];
  const width = asset.width ?? largest?.width ?? undefined;
  const height = asset.height ?? largest?.height ?? undefined;
  return {
    id: asset.id,
    folderId: asset.folderId ?? '',
    name: asset.filename,
    type: asset.kind === 'IMAGE' ? 'photo' : asset.kind === 'VIDEO' ? 'video' : 'other',
    bytes: Number(asset.byteSize),
    mime: asset.contentType,
    width,
    height,
    original: { url, width: width ?? 0, height: height ?? 0 },
    variants,
    alt: asset.altText ?? '',
    status: asset.state === 'TRASHED' ? 'trash' : 'active',
    createdBy: '',
    createdAt: asset.createdAt.toISOString(),
    updatedAt: asset.updatedAt.toISOString(),
    isPublic: asset.isPublic,
  };
}

export interface FolderCounts {
  fileCount: number;
  totalFileCount: number;
  subfolderCount: number;
}

export function folderRecord(folder: MediaFolder, counts?: FolderCounts): MediaFolderRecord {
  return {
    id: folder.id,
    name: folder.name,
    slug: folder.slug,
    parentId: folder.parentId,
    status: folder.trashedAt ? 'trash' : 'active',
    createdBy: '',
    createdAt: folder.createdAt.toISOString(),
    ...(counts && {
      fileCount: counts.fileCount,
      totalFileCount: counts.totalFileCount,
      subfolderCount: counts.subfolderCount,
    }),
  };
}

export function folderName(value: unknown) {
  const name = diskName(text(value, 120, 'folder name'));
  const slug = name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
  if (!slug) throw new MediaError(400, 'Use a folder name with letters or numbers.');
  return { name, slug: slug.slice(0, 120) };
}

export async function lockFolder(tx: Prisma.TransactionClient, id: string | null) {
  if (!id) return;
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "MediaFolder" WHERE id = ${id}::uuid AND "trashedAt" IS NULL FOR UPDATE`;
  if (!rows.length) throw new MediaError(404, 'Destination folder was not found.');
}

export async function updateAsset(assetId: string, patch: Record<string, unknown>, organize = false) {
  return treeWrite(async tx => {
    const folderId = patch.folderId === undefined ? undefined : optionalId(patch.folderId);
    if (folderId !== undefined) await lockFolder(tx, folderId);
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "MediaAsset" WHERE id = ${assetId}::uuid FOR UPDATE`;
    if (!rows.length) throw new MediaError(404, 'File was not found.');
    const asset = await tx.mediaAsset.findUniqueOrThrow({ where: { id: assetId } });
    if (asset.state !== 'READY' && asset.state !== 'TRASHED') throw new MediaError(409, 'The file is being processed.');
    if (organize && asset.storageKey !== asset.id + '/original') {
      return tx.mediaAsset.findUniqueOrThrow({ where: { id: assetId }, include: { variants: true } });
    }
    const data: Prisma.MediaAssetUncheckedUpdateInput = { folderId };
    if (patch.action === 'trash') {
      const impact = await assetImpact(tx, assetId);
      if (impact.total) throw new MediaError(409, 'Remove this file from the content that uses it before moving it to trash.');
      data.state = 'TRASHED';
      data.trashedAt = new Date();
    } else if (patch.action === 'restore') {
      data.state = 'READY';
      data.trashedAt = null;
    }
    if (patch.name !== undefined) data.filename = cleanFilename(text(patch.name, 240, 'file name'));
    if (patch.alt !== undefined) data.altText = text(patch.alt, 1000, 'alt text', false);
    if (patch.isPublic !== undefined) {
      if (typeof patch.isPublic !== 'boolean') throw new MediaError(400, 'Invalid file visibility.');
      data.isPublic = patch.isPublic;
    }
    if (folderId !== undefined || data.filename !== undefined || data.state !== undefined || organize) {
      const trashed = (data.state ?? asset.state) === 'TRASHED';
      const nextFolderId = folderId === undefined ? asset.folderId : folderId;
      const nextFilename = typeof data.filename === 'string' ? data.filename : asset.filename;
      const destination = await virtualPlace(tx, nextFolderId, nextFilename, {
        excludeAssetId: assetId,
        trashId: trashed ? asset.id : undefined,
        autoName: patch.action === 'restore' || organize || (folderId !== undefined && folderId !== asset.folderId),
      });
      if (asset.storageKey !== destination.storageKey) {
        await tx.mediaVariant.deleteMany({ where: { assetId } });
        await deleteAssetVariantBlobs(tx, assetId);
      }
      Object.assign(data, destination);
    }
    const updated = await tx.mediaAsset.update({ where: { id: assetId }, data, include: { variants: true } });
    const touchesPublic = patch.isPublic !== undefined || patch.action === 'trash' || patch.action === 'restore' || patch.alt !== undefined || patch.name !== undefined || asset.isPublic;
    await bumpRevisions(tx, ['files', ...(touchesPublic ? ['public_media'] : [])]);
    return updated;
  });
}

export async function assetImpact(tx: Prisma.TransactionClient, id: string) {
  const [row] = await tx.$queryRaw<Array<{ albumItems: number; displays: number }>>`
    SELECT
      (SELECT COUNT(*)::int FROM "AlbumItem" WHERE "assetId" = ${id}::uuid) AS "albumItems",
      (
        (SELECT COUNT(*)::int FROM "Album" WHERE "coverId" = ${id}::uuid) +
        (SELECT COUNT(*)::int FROM "SectionMedia" WHERE "assetId" = ${id}::uuid) +
        (SELECT COUNT(*)::int FROM "PostBlock" WHERE "assetId" = ${id}::uuid) +
        (SELECT COUNT(*)::int FROM "Post" WHERE "coverId" = ${id}::uuid) +
        (SELECT COUNT(*)::int FROM "Event" WHERE "coverId" = ${id}::uuid) +
        (SELECT COUNT(*)::int FROM "Profile" WHERE "avatarId" = ${id}::uuid) +
        (SELECT COUNT(*)::int FROM "TeamMember" WHERE "photoId" = ${id}::uuid) +
        (SELECT COUNT(*)::int FROM "Project" WHERE "coverId" = ${id}::uuid) +
        (SELECT COUNT(*)::int FROM "ProjectImage" WHERE "assetId" = ${id}::uuid) +
        (SELECT COUNT(*)::int FROM "CmsAsset" WHERE "assetId" = ${id}::uuid)
      )::int AS "displays"
  `;
  const albumItems = row?.albumItems ?? 0;
  const displays = row?.displays ?? 0;
  return { albumItems, displays, total: albumItems + displays };
}

async function removeAsset(assetId: string, requireTrash: boolean) {
  let deletedKey = '';
  await treeWrite(async tx => {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "MediaAsset" WHERE id = ${assetId}::uuid FOR UPDATE`;
    if (!rows.length) throw new MediaError(404, 'File was not found.');
    const asset = await tx.mediaAsset.findUniqueOrThrow({ where: { id: assetId } });
    if (requireTrash && asset.state !== 'TRASHED') throw new MediaError(409, 'Move this file to trash first.');
    if ((await assetImpact(tx, assetId)).total) throw new MediaError(409, 'This file is still referenced.');
    deletedKey = asset.storageKey;
    await tx.mediaAsset.delete({ where: { id: assetId } });
    await bumpRevisions(tx, ['files', ...(asset.isPublic ? ['public_media'] : [])]);
  });

  const legacyRoot = legacyMediaRoot();
  if (legacyRoot && deletedKey) {
    try {
      await rm(legacyStorePath(legacyRoot, deletedKey), { force: true });
    } catch {
      // Legacy disk cleanup is best-effort only; PostgreSQL is authoritative.
    }
  }
}

export const deleteAsset = (id: string) => removeAsset(id, true);
export const deleteDirectlyIfUnused = (id: string) => removeAsset(id, false);

export async function libraryStats(): Promise<MediaLibraryStats> {
  const db = getDatabase();
  const [readyAgg, trashAgg, byKind, folders, policy] = await Promise.all([
    db.mediaAsset.aggregate({ where: { state: 'READY' }, _count: { id: true }, _sum: { byteSize: true } }),
    db.mediaAsset.aggregate({ where: { state: 'TRASHED' }, _count: { id: true }, _sum: { byteSize: true } }),
    db.mediaAsset.groupBy({ by: ['kind'], where: { state: 'READY' }, _count: { id: true } }),
    db.mediaFolder.count({ where: { trashedAt: null } }),
    getMediaPolicy(),
  ]);
  const kindCount = (kind: string) => byKind.find(row => row.kind === kind)?._count.id ?? 0;
  return {
    storageWarning: await storageWarning(),
    totalFiles: readyAgg._count.id,
    totalBytes: Number(readyAgg._sum.byteSize ?? 0),
    trashFiles: trashAgg._count.id,
    trashBytes: Number(trashAgg._sum.byteSize ?? 0),
    photos: kindCount('IMAGE'),
    videos: kindCount('VIDEO'),
    others: kindCount('OTHER'),
    folders,
    policy,
  };
}
