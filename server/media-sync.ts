import { readdir } from 'node:fs/promises';
import { getDatabase } from './database.ts';
import { folderName, updateAsset } from './library-data.ts';
import { getMediaPolicy, registerDiskFile } from './media-storage.ts';
import { diskName, folderKey, storePath, treeWrite, writableStorageRoot } from './media-tree.ts';

// Only the administrator's explicit sync adopts files. Never infer deletions or publish imports.
export async function syncLibrary(ownerId: string) {
  writableStorageRoot();
  const db = getDatabase();
  const result = { organized: 0, imported: 0, folders: 0, skipped: 0, missing: 0 };
  const { maxFileSizeMb } = await getMediaPolicy();
  const limit = maxFileSizeMb * 1024 * 1024;
  const legacy = await db.mediaAsset.findMany({
    where: { state: { in: ['READY', 'TRASHED'] }, storageKey: { endsWith: '/original' } },
    select: { id: true, storageKey: true },
  });
  for (const item of legacy) {
    if (item.storageKey !== item.id + '/original') continue;
    try { await updateAsset(item.id, {}, true); result.organized++; }
    catch { result.skipped++; }
  }
  await treeWrite(async (tx, changes) => {
    await changes.ensure('library');
    const folders = await tx.mediaFolder.findMany({ where: { trashedAt: null }, select: { id: true } });
    for (const folder of folders) await changes.ensure(await folderKey(tx, folder.id));
  });
  const known = new Set((await db.mediaAsset.findMany({
    where: { storageKey: { startsWith: 'library/' } }, select: { storageKey: true },
  })).map(row => row.storageKey));
  async function walk(parentId: string | null, parent: string) {
    const children = await db.mediaFolder.findMany({ where: { parentId, trashedAt: null } });
    for (const entry of await readdir(storePath(parent), { withFileTypes: true })) {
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
          if (known.delete(key)) continue;
          await registerDiskFile(key, parentId, ownerId, limit);
          result.imported++;
        } else result.skipped++;
      } catch { result.skipped++; }
    }
  }
  await walk(null, 'library');
  result.missing = known.size;
  return result;
}
