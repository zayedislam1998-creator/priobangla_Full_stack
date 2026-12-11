import { readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { getDatabase } from './database.ts';
import { bumpRevisions } from './sync-bus.ts';
import { folderName, updateAsset } from './library-data.ts';
import { hydrateLegacyAssetIfPresent } from './media-blobs.ts';
import { getMediaPolicy, registerDiskFile } from './media-storage.ts';
import { diskName, folderKey, legacyMediaRoot, legacyStorePath, treeWrite } from './media-tree.ts';

// Administrator sync adopts any remaining legacy disk files on the host into PostgreSQL MediaBlobChunk.
export async function syncLibrary(ownerId: string) {
  const db = getDatabase();
  const result = { organized: 0, imported: 0, folders: 0, skipped: 0, missing: 0 };
  const { maxFileSizeMb } = await getMediaPolicy();
  const limit = maxFileSizeMb * 1024 * 1024;
  const legacyRoot = legacyMediaRoot();

  const legacy = await db.mediaAsset.findMany({
    where: { state: { in: ['READY', 'TRASHED'] }, storageKey: { endsWith: '/original' } },
    select: { id: true, storageKey: true },
  });
  for (const item of legacy) {
    if (item.storageKey !== item.id + '/original') continue;
    try {
      await hydrateLegacyAssetIfPresent(item.id, item.storageKey);
      await updateAsset(item.id, {}, true);
      if (legacyRoot) {
        await rm(path.join(legacyRoot, item.id), { recursive: true, force: true }).catch(() => {});
      }
      result.organized++;
    } catch {
      result.skipped++;
    }
  }

  if (legacyRoot) {
    const libraryDir = legacyStorePath(legacyRoot, 'library');
    const libraryInfo = await stat(libraryDir).catch(() => null);
    if (libraryInfo?.isDirectory()) {
      const knownAssets = await db.mediaAsset.findMany({
        where: { storageKey: { startsWith: 'library/' } },
        select: { id: true, storageKey: true },
      });
      const known = new Map(knownAssets.map(row => [row.storageKey, row.id]));

      const walk = async (parentId: string | null, parent: string) => {
        const children = await db.mediaFolder.findMany({ where: { parentId, trashedAt: null } });
        for (const entry of await readdir(legacyStorePath(legacyRoot, parent), { withFileTypes: true })) {
          if (entry.name.startsWith('.')) continue;
          const key = parent + '/' + entry.name;
          try {
            diskName(entry.name);
            if (entry.isDirectory()) {
              let folder = children.find(row => row.name === entry.name);
              if (!folder) {
                const data = folderName(entry.name);
                if (data.name !== entry.name) throw new Error('Unsupported folder name');
                folder = await treeWrite(async tx => {
                  if (await folderKey(tx, parentId) !== parent) throw new Error('Folder moved');
                  const existing = await tx.mediaFolder.findFirst({ where: { parentId, name: entry.name } });
                  return existing ?? tx.mediaFolder.create({ data: { parentId, ...data } });
                });
                result.folders++;
              }
              await walk(folder.id, key);
            } else if (entry.isFile()) {
              const existingId = known.get(key);
              if (existingId) {
                await hydrateLegacyAssetIfPresent(existingId, key);
                continue;
              }
              await registerDiskFile(legacyRoot, key, parentId, ownerId, limit);
              result.imported++;
            } else {
              result.skipped++;
            }
          } catch {
            result.skipped++;
          }
        }
      };

      await walk(null, 'library');
    }

    const trashed = await db.mediaAsset.findMany({
      where: { state: 'TRASHED', storageKey: { startsWith: '.trash/' } },
      select: { id: true, storageKey: true },
    });
    for (const item of trashed) {
      await hydrateLegacyAssetIfPresent(item.id, item.storageKey).catch(() => {});
    }
  }

  result.missing = await db.mediaAsset.count({
    where: { state: 'READY', blobChunks: { none: {} } },
  });
  if (result.organized > 0 || result.imported > 0 || result.folders > 0) {
    await bumpRevisions(db, [
      ...(result.organized > 0 || result.imported > 0 ? ['files', 'public_media'] : []),
      ...(result.folders > 0 ? ['folders'] : []),
    ]);
  }
  return result;
}
