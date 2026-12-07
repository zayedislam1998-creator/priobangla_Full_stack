import { randomUUID } from 'node:crypto';
import { constants, lstatSync } from 'node:fs';
import { access, mkdir, rename, rm, rmdir } from 'node:fs/promises';
import path from 'node:path';
import type { Prisma } from './generated/prisma/client.ts';
import { getDatabase } from './database.ts';
import { databaseUrls } from './database-env.ts';
import { MediaError } from './media-http.ts';

export function hostingerMediaDirectory(cwd: string) {
  // Hostinger runs the app from current/nodejs or its resolved version directory.
  const release = /^(\/home\/[^/]+\/domains\/[^/]+)\/(?:hbuilds\/(?:current|versions\/[^/]+)\/)?nodejs(?:\/|$)/.exec(cwd);
  return release ? path.posix.join(release[1], 'media') : undefined;
}

export function storageRoot() {
  const configured = process.env.MEDIA_STORAGE_DIR?.trim();
  const cwd = process.cwd();
  const production = process.env.NODE_ENV === 'production';
  const directory = configured || (production ? hostingerMediaDirectory(cwd) : '.media-data');
  if (!directory) {
    throw new MediaError(503, 'Set MEDIA_STORAGE_DIR to a writable, persistent media directory for this deployment.');
  }
  const root = path.resolve(directory);
  if (configured) {
    const relative = path.relative(cwd, root);
    const outsideApplication = path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep);
    if (!path.isAbsolute(configured) || !outsideApplication || root === path.parse(root).root) {
      throw new MediaError(503, 'MEDIA_STORAGE_DIR must be an absolute directory outside the application.');
    }
  }
  const rootInfo = lstatSync(root, { throwIfNoEntry: false });
  if (rootInfo && !rootInfo.isDirectory()) throw new MediaError(503, 'Use a dedicated media directory.');
  return root;
}

export function writableStorageRoot() {
  if (process.env.NODE_ENV === 'development' && !process.env.MEDIA_STORAGE_DIR?.trim()) {
    const { url } = databaseUrls();
    const hostname = url ? URL.parse(url)?.hostname : undefined;
    if (hostname && !['localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
      throw new MediaError(503, 'This local app uses a remote database. Manage files on the hosted app or set MEDIA_STORAGE_DIR to the shared media volume.');
    }
  }
  return storageRoot();
}

export async function storageWarning() {
  try {
    writableStorageRoot();
    let directory = storePath('library');
    while (!exists(directory)) directory = path.dirname(directory);
    if (!exists(directory)?.isDirectory()) return 'The library path is not a directory.';
    await access(directory, constants.R_OK | constants.W_OK | constants.X_OK);
    return null;
  } catch (error) {
    return error instanceof MediaError ? error.message : 'Media storage is unavailable. Check directory permissions.';
  }
}

type Tx = Prisma.TransactionClient;
const legacy = /^[0-9a-f-]{36}\/(original|w320\.webp|w640\.webp|w1280\.webp)$/;
export function diskName(name: string) {
  if (!name || name.startsWith('.') || /[<>:"/\\|?*\x00-\x1f\x7f]|[. ]$/.test(name)
      || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name) || Buffer.byteLength(name) > 255) {
    throw new MediaError(400, 'Choose a shorter, valid file or folder name without path separators.');
  }
  return name;
}

export function storePath(key: string) {
  const parts = key.split('/');
  if (!legacy.test(key) && parts[0] !== 'library' && parts[0] !== '.trash') throw new MediaError(400, 'Invalid storage location.');
  let target = storageRoot();
  for (const [index, part] of parts.entries()) {
    if (index || part !== '.trash') diskName(part);
    target = path.join(target, part);
    const info = lstatSync(target, { throwIfNoEntry: false });
    if (info?.isSymbolicLink() || (info?.isFile() && info.nlink !== 1)) throw new MediaError(409, 'Linked paths are not supported in media storage.');
  }
  return target;
}

export async function folderKey(tx: Tx, id: string | null) {
  const names: string[] = [];
  const seen = new Set<string>();
  while (id) {
    if (seen.has(id)) throw new MediaError(409, 'A folder cannot contain itself.');
    seen.add(id);
    const folder: { name: string; parentId: string | null } | null = await tx.mediaFolder.findFirst({
      where: { id, trashedAt: null }, select: { name: true, parentId: true },
    });
    if (!folder) throw new MediaError(404, 'Destination folder no longer exists.');
    names.unshift(diskName(folder.name));
    id = folder.parentId;
  }
  return ['library', ...names].join('/');
}

const exists = (file: string) => lstatSync(file, { throwIfNoEntry: false });
const conflict = () => new MediaError(409, 'A file or folder with that name already exists. Choose another name.');

// Serialize tree mutations across app instances. Undo filesystem work on transaction failure.
class Changes {
  undo: Array<() => Promise<void>> = [];
  cleanup: Array<() => Promise<void>> = [];

  async rollback() {
    for (const undo of this.undo.splice(0).reverse()) {
      await undo().catch(() => console.error('Media rollback needs attention.'));
    }
  }

  async ensure(key: string) {
    const directory = storePath(key);
    const created = await mkdir(directory, { recursive: true });
    if (created) this.undo.push(async () => {
      for (let dir = directory; dir.length >= created.length && dir !== storageRoot(); dir = path.dirname(dir)) {
        await rmdir(dir);
      }
    });
  }

  async move(from: string, to: string) {
    if (from === to) return;
    if (exists(to)) throw conflict();
    await rename(from, to);
    this.undo.push(async () => {
      if (exists(from)) throw conflict();
      await rename(to, from);
    });
  }

  async discard(key: string) {
    const from = storePath(key);
    const old = legacy.test(key);
    if (!exists(from)?.isFile()) throw new MediaError(409, 'Stored file missing. Check the storage volume.');
    const temp = path.join(storageRoot(), '.tmp', randomUUID());
    await mkdir(path.dirname(temp), { recursive: true });
    await this.move(from, temp);
    this.cleanup.push(() => rm(temp, { force: true }));
    if (old || key.startsWith('.trash/')) this.prune(from);
  }

  prune(file: string) {
    this.cleanup.push(async () => {
      try { await rmdir(path.dirname(file)); }
      catch (error) { if (!['ENOENT', 'ENOTEMPTY'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error; }
    });
  }

  async retireVariants(tx: Tx, assetId: string) {
    const variants = await tx.mediaVariant.findMany({ where: { assetId } });
    for (const variant of variants) {
      if (!legacy.test(variant.storageKey) || !variant.storageKey.startsWith(assetId + '/')) throw new MediaError(409, 'Unexpected variant path.');
      if (exists(storePath(variant.storageKey))) await this.discard(variant.storageKey);
    }
    if (variants.length) await tx.mediaVariant.deleteMany({ where: { assetId } });
  }

  async place(tx: Tx, source: string, folderId: string | null, name: string, trashId?: string, autoName = false) {
    const parent = trashId ? '.trash/' + trashId : await folderKey(tx, folderId);
    await this.ensure(parent);
    const { name: stem, ext } = path.parse(name);
    for (let i = 0; i < 10000; i++) {
      const filename = diskName(i ? stem + ' (' + i + ')' + ext : name);
      const storageKey = parent + '/' + filename;
      const target = storePath(storageKey);
      if (autoName && source !== target && exists(target)) continue;
      if (!exists(source)?.isFile()) throw new MediaError(409, 'Source file is missing. Check the storage volume.');
      await this.move(source, target);
      return { filename, storageKey };
    }
    throw conflict();
  }
}

export async function treeWrite<T>(work: (tx: Tx, changes: Changes) => Promise<T>) {
  writableStorageRoot();
  const changes = new Changes();
  let result: T;
  try {
    result = await getDatabase().$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(843172915)`;
      try { return await work(tx, changes); }
      catch (error) {
        await changes.rollback();
        throw error;
      }
    }, { timeout: 30000 });
  } catch (error) {
    await changes.rollback();
    throw error;
  }
  for (const clean of changes.cleanup) await clean().catch(() => console.error('Media storage cleanup needs attention.'));
  return result;
}

export async function renameTree(tx: Tx, changes: Changes, before: string, after: string) {
  if (before === after) return;
  if (after.startsWith(before + '/')) throw new MediaError(409, 'Choose a folder outside this folder.');
  await changes.ensure(before);
  await changes.ensure(path.posix.dirname(after));
  await changes.move(storePath(before), storePath(after));
  const prefix = before + '/';
  await tx.$executeRaw`UPDATE "MediaAsset" SET "storageKey" = ${after} || substring("storageKey" from char_length(${before}::text) + 1)
    WHERE starts_with("storageKey", ${prefix}::text)`;
}

export async function removeFolder(changes: Changes, key: string) {
  const directory = storePath(key);
  if (!exists(directory)) return;
  await rmdir(directory);
  changes.undo.push(async () => { await mkdir(directory); });
}
