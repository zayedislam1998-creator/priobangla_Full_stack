import { PassThrough, Readable } from 'node:stream';
import { ZipArchive } from 'archiver';
import type { ImageEditOptions, OptimizeApplyResult, OptimizeFormat, OptimizeOptions, ResizeFitMode } from '../domain/media';
import { getDatabase } from './database.ts';
import type { Prisma } from './generated/prisma/client.ts';
import { readLocalUser, requireLocalPermission, sameLocalOrigin } from './local-auth.ts';
import { body, id, json, MediaError, optionalId, page, pageSize, requestStream, text } from './media-http.ts';
import {
  assetImpact,
  deleteAsset,
  deleteDirectlyIfUnused,
  fileRecord,
  folderName,
  folderRecord,
  libraryStats,
  lockFolder,
  updateAsset,
  visibleAsset,
} from './library-data.ts';
import { albumRecord, editAlbum, editAlbumItems, itemRecord } from './album-data.ts';
import { hydrateLegacyAssetIfPresent, iterateAssetChunks } from './media-blobs.ts';
import {
  applyOptimizeAsset,
  buildMediaEtag,
  cancelChunkUpload,
  completeChunkUpload,
  editImageAdvanced,
  getMediaPolicy,
  initChunkUpload,
  previewOptimizeAsset,
  storeUpload,
  streamFile,
  writeUploadChunk,
} from './media-storage.ts';
import { syncLibrary } from './media-sync.ts';
import { folderKey, renameTree, treeWrite } from './media-tree.ts';
import { openRemoteImage } from './remote-media.ts';
import { bumpRevisions } from './sync-bus.ts';

const includeAlbumCount = { _count: { select: { items: true } } } as const;
let importsInProgress = 0;

function cursorPage(url: URL): { cursor?: { id: string }; skip?: number } {
  const cursor = optionalId(url.searchParams.get('cursor'));
  return cursor ? { cursor: { id: cursor }, skip: 1 } : {};
}

function fileOrderBy(sort: string | null): Prisma.MediaAssetOrderByWithRelationInput[] {
  switch (sort) {
    case 'oldest':
      return [{ createdAt: 'asc' }, { id: 'asc' }];
    case 'name':
      return [{ filename: 'asc' }, { id: 'asc' }];
    case 'size':
      return [{ byteSize: 'desc' }, { id: 'desc' }];
    default:
      return [{ createdAt: 'desc' }, { id: 'desc' }];
  }
}

function parseOptimizeOptions(input: Record<string, unknown>, defaultQuality = 82): OptimizeOptions {
  const quality = input.quality !== undefined ? Number(input.quality) : defaultQuality;
  const maxWidth = input.maxWidth !== undefined ? Number(input.maxWidth) : 0;
  const maxLongEdge = input.maxLongEdge !== undefined ? Number(input.maxLongEdge) : 0;
  const targetWidth = input.targetWidth !== undefined ? Number(input.targetWidth) : 0;
  const targetHeight = input.targetHeight !== undefined ? Number(input.targetHeight) : 0;
  const targetSizeKb = input.targetSizeKb !== undefined ? Number(input.targetSizeKb) : 0;
  const fit = String(input.fit ?? 'inside') as ResizeFitMode;
  const format = String(input.format ?? 'keep') as OptimizeFormat;
  if (!Number.isFinite(quality) || quality < 10 || quality > 100) {
    throw new MediaError(400, 'Quality must be between 10 and 100.');
  }
  for (const [label, val] of [['Max width', maxWidth], ['Max long edge', maxLongEdge], ['Target width', targetWidth], ['Target height', targetHeight]] as const) {
    if (!Number.isFinite(val) || val < 0 || val > 12000) {
      throw new MediaError(400, `${label} must be 0 or up to 12000 px.`);
    }
  }
  if (!Number.isFinite(targetSizeKb) || targetSizeKb < 0 || targetSizeKb > 50_000) {
    throw new MediaError(400, 'Target size (KB) must be 0 or up to 50000 KB.');
  }
  if (!['inside', 'cover', 'contain'].includes(fit)) {
    throw new MediaError(400, 'Choose a valid resize fit mode.');
  }
  if (!['keep', 'auto', 'jpeg', 'png', 'webp', 'avif'].includes(format)) {
    throw new MediaError(400, 'Choose a valid output format.');
  }
  return {
    quality: Math.round(quality),
    maxWidth: Math.round(maxWidth),
    ...(maxLongEdge > 0 && { maxLongEdge: Math.round(maxLongEdge) }),
    ...(targetWidth > 0 && { targetWidth: Math.round(targetWidth) }),
    ...(targetHeight > 0 && { targetHeight: Math.round(targetHeight) }),
    fit,
    ...(targetSizeKb > 0 && { targetSizeKb: Math.round(targetSizeKb) }),
    format,
    stripMetadata: input.stripMetadata !== false,
  };
}

function parseIds(value: unknown, max = 100): string[] {
  if (!Array.isArray(value) || !value.length) throw new MediaError(400, 'Select at least one file.');
  if (value.length > max) throw new MediaError(400, `Select up to ${max} files at a time.`);
  return [...new Set(value.map(id))];
}

async function files(req: Request, url: URL, segments: string[], adminId?: string): Promise<Response> {
  const db = getDatabase();
  const [rawId, command] = segments;
  const method = req.method;

  if (method === 'GET' && !rawId) {
    const ids = url.searchParams.get('ids');
    if (ids !== null) {
      const selected = ids ? ids.split(',') : [];
      if (selected.length > 100) throw new MediaError(400, 'Request up to 100 files at a time.');
      const matches = await db.mediaAsset.findMany({
        where: { id: { in: selected.map(id) }, ...(adminId ? { state: 'READY' } : visibleAsset()) },
        include: { variants: true },
      });
      return json(200, matches.map(fileRecord));
    }
    if (!adminId) throw new MediaError(401, 'Sign in as an administrator.');
    const limit = pageSize(url);
    const folder = url.searchParams.get('folder');
    const query = text(url.searchParams.get('q') ?? '', 120, 'search query', false);
    const kind = url.searchParams.get('type');
    const where: Prisma.MediaAssetWhereInput = { state: url.searchParams.get('trash') === '1' ? 'TRASHED' : 'READY' };
    if (folder !== null && folder !== 'all') where.folderId = optionalId(folder);
    if (query) where.filename = { contains: query, mode: 'insensitive' };
    if (kind === 'photo' || kind === 'video' || kind === 'other') {
      where.kind = kind === 'photo' ? 'IMAGE' : kind === 'video' ? 'VIDEO' : 'OTHER';
    }
    const records = await db.mediaAsset.findMany({
      where,
      take: limit + 1,
      ...cursorPage(url),
      orderBy: fileOrderBy(url.searchParams.get('sort')),
      include: { variants: true },
    });
    return json(200, page(records.map(fileRecord), limit));
  }

  if (method === 'POST' && !rawId && adminId) {
    const policy = await getMediaPolicy();
    const limitBytes = policy.maxFileSizeMb * 1024 * 1024;
    const length = Number(req.headers.get('content-length'));
    if (Number.isFinite(length) && length > limitBytes) {
      throw new MediaError(413, `File exceeds your configured limit of ${policy.maxFileSizeMb} MB.`);
    }
    const { asset } = await storeUpload(
      requestStream(req),
      text(url.searchParams.get('name'), 260, 'file name'),
      optionalId(url.searchParams.get('folder')),
      adminId,
    );
    return json(201, fileRecord(asset));
  }

  if (method === 'POST' && !command && adminId && ['optimize-preview', 'optimize', 'bulk', 'zip'].includes(rawId)) {
    if (rawId === 'optimize-preview') {
      const input = await body(req);
      const ids = parseIds(input.ids, 50);
      const policy = await getMediaPolicy();
      const options = parseOptimizeOptions(input, policy.defaultOptimizeQuality);
      const assets = await db.mediaAsset.findMany({ where: { id: { in: ids }, state: 'READY', kind: 'IMAGE' } });
      const byId = new Map(assets.map(item => [item.id, item]));
      const items = [];
      for (const fileId of ids) {
        if (req.signal.aborted) break;
        const asset = byId.get(fileId);
        if (!asset) continue;
        try {
          items.push(await previewOptimizeAsset(asset, options, adminId));
        } catch (error) {
          items.push({
            id: asset.id,
            name: asset.filename,
            currentBytes: Number(asset.byteSize),
            optimizedBytes: Number(asset.byteSize),
            savedBytes: 0,
            savedPercent: 0,
            currentWidth: 0,
            currentHeight: 0,
            width: 0,
            height: 0,
            currentMime: asset.contentType,
            targetMime: asset.contentType,
            error: (error as Error).message || 'Could not preview optimization.',
          });
        }
      }
      return json(200, { items });
    }

    if (rawId === 'optimize') {
      const input = await body(req);
      const ids = parseIds(input.ids, 50);
      const policy = await getMediaPolicy();
      const options = parseOptimizeOptions(input, policy.defaultOptimizeQuality);
      const mode = input.mode === 'copy' ? 'copy' : 'replace';
      const deleteOriginals = mode === 'copy' && input.deleteOriginals === true;
      const draftIds = input.draftIds && typeof input.draftIds === 'object' && !Array.isArray(input.draftIds)
        ? input.draftIds as Record<string, unknown>
        : undefined;
      const assets = await db.mediaAsset.findMany({ where: { id: { in: ids }, state: 'READY', kind: 'IMAGE' } });
      const byId = new Map(assets.map(item => [item.id, item]));
      const results: OptimizeApplyResult[] = [];
      for (const fileId of ids) {
        const asset = byId.get(fileId);
        if (!asset) continue;
        const previousBytes = Number(asset.byteSize);
        const draftId = typeof draftIds?.[fileId] === 'string' ? String(draftIds[fileId]) : undefined;
        try {
          const updated = await applyOptimizeAsset(asset, adminId, options, mode, draftId);
          let deletedOriginal = false;
          if (deleteOriginals) {
            try {
              await deleteDirectlyIfUnused(asset.id);
              deletedOriginal = true;
            } catch {
              deletedOriginal = false;
            }
          }
          const optimizedBytes = Number(updated.byteSize);
          results.push({
            id: asset.id,
            ...(mode === 'copy' && { newId: updated.id }),
            name: updated.filename,
            previousBytes,
            optimizedBytes,
            savedBytes: previousBytes - optimizedBytes,
            deletedOriginal,
            file: fileRecord(updated),
          });
        } catch (error) {
          results.push({
            id: asset.id,
            name: asset.filename,
            previousBytes,
            optimizedBytes: previousBytes,
            savedBytes: 0,
            deletedOriginal: false,
            error: (error as Error).message || 'Optimization failed.',
          });
        }
      }
      return json(200, { results });
    }

    if (rawId === 'bulk') {
      const input = await body(req);
      const ids = parseIds(input.ids, 100);
      const action = String(input.action ?? '');
      if (!['move', 'trash', 'restore', 'delete'].includes(action)) {
        throw new MediaError(400, 'Choose a valid bulk action.');
      }
      const folderId = action === 'move' ? optionalId(input.folderId) : undefined;
      let succeeded = 0;
      const failed: Array<{ id: string; error: string }> = [];
      for (const fileId of ids) {
        try {
          if (action === 'move') await updateAsset(fileId, { folderId });
          else if (action === 'trash') await updateAsset(fileId, { action: 'trash' });
          else if (action === 'restore') await updateAsset(fileId, { action: 'restore' });
          else await deleteAsset(fileId);
          succeeded++;
        } catch (error) {
          failed.push({ id: fileId, error: (error as Error).message });
        }
      }
      return json(200, { succeeded, failed });
    }

    if (rawId === 'zip') {
      const input = await body(req);
      const ids = parseIds(input.ids, 100);
      const assets = await db.mediaAsset.findMany({
        where: { id: { in: ids }, state: 'READY' },
        select: { id: true, filename: true, storageKey: true },
      });
      const availableAssets = [];
      for (const asset of assets) {
        if (await hydrateLegacyAssetIfPresent(asset.id, asset.storageKey)) {
          availableAssets.push(asset);
        }
      }
      if (!availableAssets.length) throw new MediaError(404, 'No files are available to download.');

      const archive = new ZipArchive({ zlib: { level: 5 } });
      const pass = new PassThrough();
      archive.on('error', err => pass.destroy(err));
      archive.pipe(pass);
      const usedNames = new Map<string, number>();
      for (const asset of availableAssets) {
        const count = usedNames.get(asset.filename) ?? 0;
        usedNames.set(asset.filename, count + 1);
        const entryName = count === 0
          ? asset.filename
          : asset.filename.replace(/(\.[^.]+)?$/, ` (${count})$1`);
        archive.append(Readable.from(iterateAssetChunks(asset.id)), { name: entryName });
      }
      void archive.finalize();
      return new Response(Readable.toWeb(pass) as ReadableStream<Uint8Array>, {
        status: 200,
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': 'attachment; filename="priobangla-files.zip"',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
  }

  const assetId = id(rawId);
  if ((method === 'GET' || method === 'HEAD') && command === 'content') {
    const name = url.searchParams.get('variant');
    const ifNoneMatch = req.headers.get('if-none-match');
    const rangeHeader = req.headers.get('range');
    if (ifNoneMatch && !rangeHeader) {
      const quick = await db.mediaAsset.findUnique({
        where: { id: assetId },
        select: {
          id: true,
          state: true,
          isPublic: true,
          checksum: true,
          contentRevision: true,
          updatedAt: true,
          ...(name ? { variants: { where: { name }, select: { name: true } } } : {}),
        },
      });
      if (quick && quick.state === 'READY' && (adminId || quick.isPublic)) {
        const variant = name && 'variants' in quick ? quick.variants[0] : undefined;
        const etag = buildMediaEtag(
          {
            id: quick.id,
            checksum: variant ? null : quick.checksum,
            contentRevision: quick.contentRevision,
            updatedAt: quick.updatedAt,
          },
          variant?.name ?? '',
        );
        if (ifNoneMatch === etag) {
          const hasVersionParam = url.searchParams.has('v');
          const cachePublic = !adminId || quick.isPublic;
          const cacheControl = !cachePublic
            ? 'private, no-cache'
            : hasVersionParam
              ? 'public, max-age=31536000, immutable'
              : 'public, max-age=60, must-revalidate';
          return new Response(null, {
            status: 304,
            headers: {
              ETag: etag,
              'Cache-Control': cacheControl,
            },
          });
        }
      }
    }
    const asset = await db.mediaAsset.findFirst({
      where: { id: assetId, ...(adminId ? { state: 'READY' } : visibleAsset()) },
      include: { variants: true },
    });
    if (!asset) throw new MediaError(404, 'File was not found.');
    const variant = name ? asset.variants.find(item => item.name === name) : undefined;
    const rendition = variant ?? asset;
    const filename = variant ? asset.filename.replace(/\.[^.]+$/, '') + '.webp' : asset.filename;
    return streamFile(
      req,
      {
        id: asset.id,
        storageKey: rendition.storageKey,
        contentType: rendition.contentType,
        byteSize: rendition.byteSize,
        checksum: variant ? null : asset.checksum,
        contentRevision: asset.contentRevision,
        updatedAt: asset.updatedAt,
      },
      filename,
      url.searchParams.get('download') === '1',
      variant?.name ?? '',
      !adminId || asset.isPublic,
    );
  }
  if (!adminId) throw new MediaError(401, 'Sign in as an administrator.');

  if (method === 'GET' && command === 'usage') return json(200, await assetImpact(db, assetId));
  if (method === 'PATCH' && !command) return json(200, fileRecord(await updateAsset(assetId, await body(req))));
  if (method === 'DELETE' && !command) {
    await deleteAsset(assetId);
    return json(200, null);
  }
  if (method === 'POST' && command === 'copy') {
    const file = await db.mediaAsset.findFirstOrThrow({ where: { id: assetId, state: 'READY' } });
    const ready = await hydrateLegacyAssetIfPresent(file.id, file.storageKey);
    if (!ready) {
      throw new MediaError(404, 'File binary is unavailable in PostgreSQL. Run Sync storage on the host that holds it.');
    }
    const input = await body(req);
    const result = await storeUpload(
      Readable.from(iterateAssetChunks(file.id)),
      file.filename,
      optionalId(input.folderId),
      adminId,
    );
    return json(201, fileRecord(result.asset));
  }
  if (method === 'POST' && command === 'edit') {
    const input = await body(req);
    const file = await db.mediaAsset.findFirst({ where: { id: assetId, state: 'READY', kind: 'IMAGE' } });
    if (!file) throw new MediaError(404, 'Image was not found.');

    const hasCrop = input.crop && typeof input.crop === 'object';
    const hasResize = input.resize && typeof input.resize === 'object';
    const hasRotate = input.rotate !== undefined && Number(input.rotate) !== 0;
    const hasFlip = input.flipX === true || input.flipY === true;
    const hasSquare = input.square === true;
    const hasColor = (input.brightness !== undefined && Number(input.brightness) !== 1)
      || (input.contrast !== undefined && Number(input.contrast) !== 1)
      || (input.saturation !== undefined && Number(input.saturation) !== 1);
    const hasFormat = typeof input.format === 'string' && input.format !== 'keep';
    const hasQualityOrStrip = input.quality !== undefined || input.stripMetadata === false;

    if (!hasCrop && !hasResize && !hasRotate && !hasFlip && !hasSquare && !hasColor && !hasFormat && !hasQualityOrStrip) {
      throw new MediaError(400, 'Apply at least one edit (crop, resize, rotate, flip, color, quality, or format).');
    }

    const cropObj = hasCrop ? input.crop as Record<string, unknown> : undefined;
    const resizeObj = hasResize ? input.resize as Record<string, unknown> : undefined;
    const resizeFit = resizeObj && ['inside', 'cover', 'contain'].includes(String(resizeObj.fit))
      ? String(resizeObj.fit) as ResizeFitMode
      : 'inside';
    const options: ImageEditOptions = {
      ...(cropObj && {
        crop: {
          x: Number(cropObj.x),
          y: Number(cropObj.y),
          width: Number(cropObj.width),
          height: Number(cropObj.height),
        },
      }),
      ...(hasResize && resizeObj ? {
        resize: {
          ...(resizeObj.width ? { width: Number(resizeObj.width) } : {}),
          ...(resizeObj.height ? { height: Number(resizeObj.height) } : {}),
          fit: resizeFit,
        },
      } : {}),
      rotate: Number(input.rotate ?? 0),
      square: hasSquare,
      flipX: input.flipX === true,
      flipY: input.flipY === true,
      brightness: input.brightness !== undefined ? Number(input.brightness) : 1,
      contrast: input.contrast !== undefined ? Number(input.contrast) : 1,
      saturation: input.saturation !== undefined ? Number(input.saturation) : 1,
      quality: input.quality !== undefined ? Number(input.quality) : 90,
      format: ['keep', 'jpeg', 'png', 'webp', 'avif'].includes(String(input.format ?? 'keep'))
        ? String(input.format ?? 'keep') as ImageEditOptions['format']
        : 'keep',
      stripMetadata: input.stripMetadata !== false,
      mode: input.mode === 'replace' ? 'replace' : 'copy',
    };

    const resultAsset = await editImageAdvanced(file, adminId, options);
    return json(options.mode === 'replace' ? 200 : 201, fileRecord(resultAsset));
  }
  throw new MediaError(404, 'File operation was not found.');
}

async function uploads(req: Request, url: URL, segments: string[], adminId: string): Promise<Response> {
  const [first, second] = segments;
  if (req.method === 'POST' && first === 'init' && !second) {
    const input = await body(req);
    const filename = text(input.filename, 260, 'file name');
    const folderId = optionalId(input.folderId);
    const totalBytes = Number(input.totalBytes);
    return json(201, await initChunkUpload(filename, folderId, totalBytes, adminId));
  }
  if (!first) throw new MediaError(404, 'Upload session route was not found.');
  const uploadId = id(first);
  if (req.method === 'PUT' && second === 'chunk') {
    const offset = Number(url.searchParams.get('offset') ?? 0);
    if (!Number.isInteger(offset) || offset < 0) throw new MediaError(400, 'Invalid chunk offset.');
    return json(200, await writeUploadChunk(uploadId, adminId, offset, requestStream(req)));
  }
  if (req.method === 'POST' && second === 'complete') {
    const { asset } = await completeChunkUpload(uploadId, adminId);
    return json(201, fileRecord(asset));
  }
  if (req.method === 'DELETE' && !second) {
    await cancelChunkUpload(uploadId, adminId);
    return json(200, null);
  }
  throw new MediaError(404, 'Upload operation was not found.');
}

async function folders(req: Request, url: URL, rawId?: string): Promise<Response> {
  const db = getDatabase();
  if (req.method === 'GET' && !rawId) {
    const parent = url.searchParams.get('parent');
    const where = { trashedAt: null, ...(parent !== null && { parentId: optionalId(parent) }) };
    const [folderRows, allActiveFolders, assetCounts] = await Promise.all([
      db.mediaFolder.findMany({ where, orderBy: [{ name: 'asc' }, { id: 'asc' }] }),
      db.mediaFolder.findMany({ where: { trashedAt: null }, select: { id: true, parentId: true } }),
      db.mediaAsset.groupBy({
        by: ['folderId'],
        where: { state: 'READY', folderId: { not: null } },
        _count: { _all: true },
      }),
    ]);

    const directFiles = new Map<string, number>();
    for (const row of assetCounts) {
      if (row.folderId) directFiles.set(row.folderId, row._count._all);
    }

    const childMap = new Map<string, string[]>();
    for (const f of allActiveFolders) {
      if (!f.parentId) continue;
      const list = childMap.get(f.parentId) ?? [];
      list.push(f.id);
      childMap.set(f.parentId, list);
    }

    const totalCache = new Map<string, number>();
    const computeTotal = (folderId: string, seen = new Set<string>()): number => {
      if (totalCache.has(folderId)) return totalCache.get(folderId)!;
      if (seen.has(folderId)) return 0;
      seen.add(folderId);
      let sum = directFiles.get(folderId) ?? 0;
      for (const childId of childMap.get(folderId) ?? []) {
        sum += computeTotal(childId, seen);
      }
      totalCache.set(folderId, sum);
      return sum;
    };

    return json(
      200,
      folderRows.map(folder =>
        folderRecord(folder, {
          fileCount: directFiles.get(folder.id) ?? 0,
          totalFileCount: computeTotal(folder.id),
          subfolderCount: (childMap.get(folder.id) ?? []).length,
        }),
      ),
    );
  }
  if (req.method === 'POST' && !rawId) {
    const value = await body(req);
    const parentId = optionalId(value.parentId);
    const folder = await treeWrite(async tx => {
      await lockFolder(tx, parentId);
      const data = folderName(value.name);
      if (await tx.mediaFolder.findFirst({ where: { parentId, name: data.name } })) {
        throw new MediaError(409, 'A folder with this name already exists.');
      }
      const created = await tx.mediaFolder.create({ data: { ...data, parentId } });
      await bumpRevisions(tx, ['folders']);
      return created;
    });
    return json(201, folderRecord(folder));
  }
  const folderId = id(rawId);
  if (req.method === 'PATCH') {
    const value = await body(req);
    const folder = await treeWrite(async tx => {
      await lockFolder(tx, folderId);
      const before = await folderKey(tx, folderId);
      const data = value.name === undefined ? {} : folderName(value.name);
      const parentId = value.parentId === undefined ? undefined : optionalId(value.parentId);
      if (parentId !== undefined) await lockFolder(tx, parentId);
      const updated = await tx.mediaFolder.update({ where: { id: folderId }, data: { ...data, parentId } });
      await renameTree(tx, before, await folderKey(tx, folderId));
      await bumpRevisions(tx, ['folders', 'files']);
      return updated;
    });
    return json(200, folderRecord(folder));
  }
  if (req.method === 'DELETE') {
    await treeWrite(async tx => {
      await lockFolder(tx, folderId);
      const activeFiles = await tx.mediaAsset.count({ where: { folderId, state: 'READY' } });
      const subfolders = await tx.mediaFolder.count({ where: { parentId: folderId, trashedAt: null } });
      if (activeFiles || subfolders) {
        throw new MediaError(409, 'Move or remove all files and subfolders before deleting this folder.');
      }
      // Detach trashed records from the folder so deleting an empty folder succeeds cleanly.
      await tx.mediaAsset.updateMany({ where: { folderId, state: 'TRASHED' }, data: { folderId: null } });
      await tx.mediaFolder.delete({ where: { id: folderId } });
      await bumpRevisions(tx, ['folders']);
    });
    return json(200, null);
  }
  throw new MediaError(404, 'Folder operation was not found.');
}

async function albums(req: Request, url: URL, segments: string[], adminId?: string): Promise<Response> {
  const db = getDatabase();
  const [rawId, command] = segments;
  const publicOnly = !adminId || url.searchParams.get('public') === '1';
  const filter = publicOnly ? { status: 'PUBLISHED' as const } : { status: { not: 'ARCHIVED' as const } };
  if (req.method === 'GET' && !rawId) {
    const limit = pageSize(url);
    const kind = url.searchParams.get('type') === 'video' ? 'VIDEO' : 'IMAGE';
    const records = await db.album.findMany({
      where: { ...filter, kind },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      ...cursorPage(url),
      take: limit + 1,
      include: { ...includeAlbumCount, cover: { include: { variants: true } } },
    });
    return json(200, page(records.map(record => ({
      ...albumRecord(record), cover: record.cover?.state === 'READY' ? fileRecord(record.cover) : null,
    })), limit));
  }
  if (req.method === 'GET' && rawId && !command) {
    const record = await db.album.findFirst({ where: { id: id(rawId), ...filter }, include: includeAlbumCount });
    if (!record) throw new MediaError(404, 'Album was not found.');
    return json(200, albumRecord(record));
  }
  if (req.method === 'GET' && command === 'items') {
    const albumId = id(rawId);
    if (!await db.album.findFirst({ where: { id: albumId, ...filter }, select: { id: true } })) {
      throw new MediaError(404, 'Album was not found.');
    }
    const limit = pageSize(url);
    const records = await db.albumItem.findMany({
      where: { albumId, album: filter, asset: { state: 'READY' } },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
      ...cursorPage(url),
      take: limit + 1,
      include: { asset: { include: { variants: true } } },
    });
    return json(200, page(records.map(record => ({ ...itemRecord(record), file: fileRecord(record.asset) })), limit));
  }
  if (!adminId) throw new MediaError(401, 'Sign in as an administrator.');
  if (req.method === 'POST' && !rawId) return json(201, albumRecord(await editAlbum(null, await body(req))));
  const albumId = id(rawId);
  if (req.method === 'PATCH' && !command) return json(200, albumRecord(await editAlbum(albumId, await body(req))));
  if (req.method === 'POST' && command === 'items') return json(200, await editAlbumItems(albumId, await body(req)));
  if (req.method === 'DELETE' && !command) {
    await db.$transaction(async tx => {
      const existing = await tx.album.findUnique({ where: { id: albumId }, select: { status: true } });
      if (!existing) throw new MediaError(404, 'Album was not found.');
      await tx.album.delete({ where: { id: albumId } });
      await bumpRevisions(tx, ['albums', ...(existing.status === 'PUBLISHED' ? ['public_media'] : [])]);
    });
    return json(200, null);
  }
  throw new MediaError(404, 'Album operation was not found.');
}

export async function handleLibrary(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const [, , , section, ...segments] = url.pathname.split('/');
    if (segments.length > 2) throw new MediaError(404, 'Library operation was not found.');
    const read = req.method === 'GET' || req.method === 'HEAD';
    if (!read && !sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
    const publicRead = read && (section === 'albums'
      || section === 'files' && ((segments[0] && segments[1] === 'content') || (!segments[0] && url.searchParams.has('ids'))));
    const actor = publicRead ? await readLocalUser(req) : await requireLocalPermission(req, ['content', 'posts', 'builder', 'pageSections']);
    const staffId = actor && actor.role !== 'Member' ? actor.id : undefined;
    if (section === 'files') return await files(req, url, segments, staffId);
    if (section === 'albums') return await albums(req, url, segments, staffId);
    if (!staffId) throw new MediaError(401, 'Sign in as an administrator.');
    if (section === 'sync' && !segments.length && req.method === 'POST') {
      if (actor?.role !== 'Administrator') throw new MediaError(403, 'Administrator access required.');
      return json(200, await syncLibrary(staffId));
    }
    if (section === 'inventory' && !segments.length && req.method === 'GET') {
      if (actor?.role !== 'Administrator') throw new MediaError(403, 'Administrator access required.');
      const db = getDatabase();
      const [readyTotal, missingBlobs, missingDimensions] = await Promise.all([
        db.mediaAsset.count({ where: { state: 'READY' } }),
        db.mediaAsset.count({ where: { state: 'READY', blobChunks: { none: {} } } }),
        db.mediaAsset.count({ where: { state: 'READY', kind: 'IMAGE', width: null } }),
      ]);
      return json(200, { readyTotal, completeBlobs: readyTotal - missingBlobs, missingBlobs, missingDimensions });
    }
    if (section === 'stats' && !segments.length && req.method === 'GET') return json(200, await libraryStats());
    if (section === 'uploads') return await uploads(req, url, segments, staffId);
    if (section === 'folders') return await folders(req, url, segments[0]);
    if (section === 'import' && !segments.length && req.method === 'POST') {
      if (importsInProgress >= 8) throw new MediaError(429, 'Remote import is busy. Retry shortly.');
      importsInProgress++;
      const abort = new AbortController();
      const cancel = () => abort.abort();
      req.signal.addEventListener('abort', cancel, { once: true });
      if (req.signal.aborted) cancel();
      try {
        const input = await body(req);
        const folderId = optionalId(input.folderId);
        const remote = await openRemoteImage(text(input.url, 4096, 'image URL'), abort.signal);
        const result = await storeUpload(remote.stream, remote.filename, folderId, staffId, true);
        return json(result.duplicate ? 200 : 201, { file: fileRecord(result.asset), duplicate: result.duplicate });
      } finally {
        req.signal.removeEventListener('abort', cancel);
        importsInProgress--;
      }
    }
    throw new MediaError(404, 'Library operation was not found.');
  } catch (error) {
    if (error instanceof MediaError) return json(error.status, { error: error.message });
    const code = (error as { code?: string }).code;
    if (code === 'ENOTEMPTY' || code === 'EEXIST') return json(409, { error: 'Folder is not empty or the name is already in use.' });
    if (code === 'EACCES' || code === 'EROFS') return json(503, { error: 'Legacy media source directory could not be read.' });
    if (code === 'ENOSPC' || code === 'EDQUOT') return json(507, { error: 'Temporary processing storage is full.' });
    if (code === 'P2002') return json(409, { error: 'A record with this name already exists.' });
    if (code === 'P2003' || code === 'P2014') return json(409, { error: 'This record is still in use.' });
    if (code === 'P2025') return json(404, { error: 'The record was not found.' });
    console.error('Local library operation failed', code ?? (error as Error).name);
    return json(500, { error: 'The file library could not complete this operation.' });
  }
}
