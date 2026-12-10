import { lstatSync } from 'node:fs';
import path from 'node:path';
import type { Prisma } from './generated/prisma/client.ts';
import { getDatabase } from './database.ts';
import { MediaError } from './media-http.ts';

export type Tx = Prisma.TransactionClient;

export function hostingerMediaDirectory(cwd: string) {
  // Hostinger runs the app from current/nodejs or its resolved version directory.
  const release = /^(\/home\/[^/]+\/domains\/[^/]+)\/(?:hbuilds\/(?:current|versions\/[^/]+)\/)?nodejs(?:\/|$)/.exec(cwd);
  return release ? path.posix.join(release[1], 'media') : undefined;
}

/**
 * Resolves an existing external legacy disk directory (such as Hostinger's site media folder
 * or an explicit MEDIA_STORAGE_DIR test fixture) strictly for one-way read/adoption into PostgreSQL.
 * Never resolves to `.media-data` and never creates directories on disk.
 */
export function legacyMediaRoot(): string | null {
  const configured = process.env.MEDIA_STORAGE_DIR?.trim();
  const cwd = process.cwd();
  const candidate = configured || hostingerMediaDirectory(cwd);
  if (!candidate) return null;

  const root = path.resolve(candidate);
  if (configured) {
    const relative = path.relative(cwd, root);
    const outsideApplication = path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep);
    if (!path.isAbsolute(configured) || !outsideApplication || root === path.parse(root).root) {
      return null;
    }
  }
  const info = lstatSync(root, { throwIfNoEntry: false });
  return info?.isDirectory() ? root : null;
}

const legacyKeyPattern = /^[0-9a-f-]{36}\/(original|w320\.webp|w640\.webp|w1280\.webp)$/;

export function diskName(name: string) {
  if (
    !name ||
    name.startsWith('.') ||
    /[<>:"/\\|?*\x00-\x1f\x7f]|[. ]$/.test(name) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name) ||
    Buffer.byteLength(name) > 255
  ) {
    throw new MediaError(400, 'Choose a shorter, valid file or folder name without path separators.');
  }
  return name;
}

export function legacyStorePath(root: string, key: string) {
  const parts = key.split('/');
  if (!legacyKeyPattern.test(key) && parts[0] !== 'library' && parts[0] !== '.trash') {
    throw new MediaError(400, 'Invalid storage location.');
  }
  let target = root;
  for (const [index, part] of parts.entries()) {
    if (index || part !== '.trash') diskName(part);
    target = path.join(target, part);
    const info = lstatSync(target, { throwIfNoEntry: false });
    if (info?.isSymbolicLink() || (info?.isFile() && info.nlink !== 1)) {
      throw new MediaError(409, 'Linked paths are not supported in media storage.');
    }
  }
  return target;
}

export async function storageWarning(): Promise<string | null> {
  try {
    const missing = await getDatabase().mediaAsset.count({
      where: { state: 'READY', blobChunks: { none: {} } },
    });
    if (missing === 0) return null;
    return `${missing} pre-migration file(s) do not have binaries in PostgreSQL yet. Run Sync storage once on the server where they were originally uploaded.`;
  } catch {
    return 'Media storage could not verify PostgreSQL binary chunks.';
  }
}

export async function folderKey(tx: Tx, id: string | null) {
  const names: string[] = [];
  const seen = new Set<string>();
  while (id) {
    if (seen.has(id)) throw new MediaError(409, 'A folder cannot contain itself.');
    seen.add(id);
    const folder: { name: string; parentId: string | null } | null = await tx.mediaFolder.findFirst({
      where: { id, trashedAt: null },
      select: { name: true, parentId: true },
    });
    if (!folder) throw new MediaError(404, 'Destination folder no longer exists.');
    names.unshift(diskName(folder.name));
    id = folder.parentId;
  }
  return ['library', ...names].join('/');
}

const conflict = () => new MediaError(409, 'A file or folder with that name already exists. Choose another name.');

export async function virtualPlace(
  tx: Tx,
  folderId: string | null,
  name: string,
  options: { excludeAssetId?: string; trashId?: string; autoName?: boolean } = {},
) {
  const parent = options.trashId ? '.trash/' + options.trashId : await folderKey(tx, folderId);
  const { name: stem, ext } = path.parse(name);
  for (let i = 0; i < 10000; i++) {
    const filename = diskName(i ? `${stem} (${i})${ext}` : name);
    const storageKey = `${parent}/${filename}`;
    const existing = await tx.mediaAsset.findFirst({
      where: {
        storageKey,
        ...(options.excludeAssetId ? { id: { not: options.excludeAssetId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      if (options.autoName) continue;
      throw conflict();
    }
    return { filename, storageKey };
  }
  throw conflict();
}

export async function treeWrite<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  return getDatabase().$transaction(
    async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(843172915)`;
      return work(tx);
    },
    { timeout: 60000 },
  );
}

export async function renameTree(tx: Tx, before: string, after: string) {
  if (before === after) return;
  if (after.startsWith(before + '/')) throw new MediaError(409, 'Choose a folder outside this folder.');
  const prefix = before + '/';
  await tx.$executeRaw`UPDATE "MediaAsset" SET "storageKey" = ${after} || substring("storageKey" from char_length(${before}::text) + 1)
    WHERE starts_with("storageKey", ${prefix}::text)`;
}
