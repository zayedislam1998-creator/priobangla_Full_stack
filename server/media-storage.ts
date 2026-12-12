import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileTypeFromFile } from 'file-type';
import sharp, { type Sharp } from 'sharp';
import { effectiveMediaFileLimitMb, mediaUploadLimitMb } from '../domain/media.ts';
import type {
  ImageEditOptions,
  MediaPolicy,
  OptimizeFormat,
  OptimizeOptions,
  OptimizePreviewItem,
  ResizeFitMode,
} from '../domain/media';
import { getDatabase } from './database.ts';
import { MediaError } from './media-http.ts';
import {
  BLOB_CHUNK_SIZE,
  copyDraftChunksToAsset,
  deleteAssetVariantBlobs,
  hydrateLegacyAssetIfPresent,
  iterateAssetChunks,
  readChunkBatch,
  resolveByteRange,
  saveFileToDbBlobs,
  saveFileToDraftChunks,
  streamAssetFromDb,
  withAssetTempFile,
} from './media-blobs.ts';
import { diskName, folderKey, legacyStorePath, treeWrite, virtualPlace } from './media-tree.ts';
import { bumpRevisions } from './sync-bus.ts';

export const importLimit = 20 * 1024 * 1024;
const images = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const videos = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const documents = new Set(['application/pdf', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'application/zip']);

// Minimum-RAM/CPU Sharp discipline: bound libvips threads/memory and avoid retaining Windows file handles.
sharp.concurrency(2);
sharp.cache({ files: 0, memory: 32, items: 64 });
const sharpOptions = { limitInputPixels: 100_000_000, sequentialRead: true } as const;
const staleUploadSessionMs = 12 * 3600_000;
const optDraftTtlMs = 15 * 60_000;
const MAX_SHARP_CONCURRENCY = 2;
let activeUploads = 0;
let activeSharpJobs = 0;
const sharpWaiters: Array<() => void> = [];

async function withSharpSlot<T>(work: () => Promise<T>): Promise<T> {
  if (activeSharpJobs >= MAX_SHARP_CONCURRENCY) {
    await new Promise<void>(resolve => {
      sharpWaiters.push(resolve);
    });
  }
  activeSharpJobs++;
  try {
    return await work();
  } finally {
    activeSharpJobs = Math.max(0, activeSharpJobs - 1);
    const next = sharpWaiters.shift();
    if (next) next();
  }
}

export async function getMediaPolicy(): Promise<MediaPolicy> {
  try {
    const row = await getDatabase().siteSetting.findUnique({ where: { key: 'admin' }, select: { value: true } });
    const value = (row?.value && typeof row.value === 'object' && !Array.isArray(row.value)) ? row.value as Record<string, unknown> : {};
    const maxFileSizeMb = effectiveMediaFileLimitMb(value.mediaMaxFileSizeMb);
    const chunkSizeMb = Number.isInteger(Number(value.mediaChunkSizeMb)) && Number(value.mediaChunkSizeMb) >= 1 && Number(value.mediaChunkSizeMb) <= 50
      ? Number(value.mediaChunkSizeMb) : 8;
    const defaultOptimizeQuality = Number.isInteger(Number(value.mediaDefaultOptimizeQuality)) && Number(value.mediaDefaultOptimizeQuality) >= 10 && Number(value.mediaDefaultOptimizeQuality) <= 100
      ? Number(value.mediaDefaultOptimizeQuality) : 82;
    return { maxFileSizeMb, chunkSizeMb, defaultOptimizeQuality };
  } catch {
    return { maxFileSizeMb: mediaUploadLimitMb, chunkSizeMb: 8, defaultOptimizeQuality: 82 };
  }
}

function normalizeUploadSessionId(uploadId: string) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uploadId)) {
    throw new MediaError(400, 'Invalid upload session ID.');
  }
  return uploadId.toLowerCase();
}

export function cleanFilename(name: string) {
  const clean = name.split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 240);
  return clean && clean !== '.' && clean !== '..' ? clean : 'untitled';
}

async function hashFile(filePath: string) {
  const checksum = createHash('sha256');
  for await (const chunk of createReadStream(filePath)) {
    checksum.update(chunk);
  }
  return checksum.digest('hex');
}

interface ImageGeometry {
  width: number;
  height: number;
  hasAlpha: boolean;
  pages: number;
}

async function readImageGeometry(originalPath: string): Promise<ImageGeometry> {
  try {
    const meta = await sharp(originalPath, sharpOptions).metadata();
    const rawW = meta.width ?? 0;
    const rawH = meta.height ?? 0;
    const rotated = (meta.orientation ?? 1) >= 5;
    const width = rotated ? rawH : rawW;
    const height = rotated ? rawW : rawH;
    return {
      width,
      height,
      hasAlpha: Boolean(meta.hasAlpha),
      pages: meta.pages ?? 1,
    };
  } catch {
    throw new MediaError(422, 'The image is damaged or exceeds the supported dimensions.');
  }
}

async function validateImageFile(originalPath: string): Promise<ImageGeometry> {
  return readImageGeometry(originalPath);
}

async function detectSupportedMime(sourcePath: string, imageOnly: boolean): Promise<{ mime: string; geometry?: ImageGeometry }> {
  const detected = await fileTypeFromFile(sourcePath).catch(() => undefined);
  const mime = detected?.mime;
  if (!mime || (!images.has(mime) && (imageOnly || (!videos.has(mime) && !documents.has(mime))))) {
    throw new MediaError(415, 'Unsupported file. Use a common image, MP4, WebM, MOV, PDF, MP3, WAV, OGG, or ZIP.');
  }
  const geometry = images.has(mime) ? await validateImageFile(sourcePath) : undefined;
  return { mime, geometry };
}

async function ingestStoredFile(params: {
  sourcePath: string;
  filename: string;
  folderId: string | null;
  ownerId: string;
  imageOnly?: boolean;
  bytes: number;
  digest: string;
  existingKey?: string;
  legacyRoot?: string;
}) {
  const { sourcePath, filename, folderId, ownerId, imageOnly = false, bytes, digest } = params;
  const { mime, geometry } = await detectSupportedMime(sourcePath, imageOnly);

  if (imageOnly) {
    const existing = await getDatabase().mediaAsset.findFirst({
      where: { folderId, checksum: digest, state: 'READY' },
      include: { variants: true },
    });
    if (existing) return { asset: existing, duplicate: true };
  }

  const id = randomUUID();
  return treeWrite(async tx => {
    if (imageOnly) {
      const existing = await tx.mediaAsset.findFirst({
        where: { folderId, checksum: digest, state: 'READY' },
        include: { variants: true },
      });
      if (existing) return { asset: existing, duplicate: true };
    }
    if (params.existingKey && params.legacyRoot) {
      const expected = (await folderKey(tx, folderId)) + '/' + diskName(filename);
      const info = await stat(legacyStorePath(params.legacyRoot, expected));
      if (expected !== params.existingKey || !info.isFile() || info.nlink !== 1 || info.size !== bytes || await hashFile(sourcePath) !== digest) {
        throw new MediaError(409, 'The file changed during import.');
      }
    }
    const location = await virtualPlace(tx, folderId, cleanFilename(filename), { autoName: !params.existingKey });
    const asset = await tx.mediaAsset.create({
      data: {
        id,
        ...location,
        folderId,
        ownerId,
        kind: images.has(mime) ? 'IMAGE' : videos.has(mime) ? 'VIDEO' : 'OTHER',
        contentType: mime,
        state: 'READY',
        checksum: digest,
        byteSize: BigInt(bytes),
        width: geometry?.width ?? null,
        height: geometry?.height ?? null,
      },
      include: { variants: true },
    });
    await saveFileToDbBlobs(tx, asset.id, sourcePath);
    await bumpRevisions(tx, ['files']);
    return { asset, duplicate: false };
  });
}

export async function registerDiskFile(
  legacyRoot: string,
  key: string,
  folderId: string | null,
  ownerId: string,
  limit: number,
) {
  const sourcePath = legacyStorePath(legacyRoot, key);
  const filename = path.basename(sourcePath);
  const info = await stat(sourcePath);
  if (!info.isFile() || info.nlink !== 1 || info.size < 1 || info.size > limit || cleanFilename(filename) !== filename) {
    throw new MediaError(400, 'Unsupported file name, size or type.');
  }
  return ingestStoredFile({
    sourcePath,
    filename,
    folderId,
    ownerId,
    bytes: info.size,
    digest: await hashFile(sourcePath),
    existingKey: key,
    legacyRoot,
  });
}

export async function storeUpload(
  stream: Readable,
  filename: string,
  folderId: string | null,
  ownerId: string,
  imageOnly = false,
) {
  if (activeUploads >= 16) {
    if (imageOnly) stream.destroy();
    throw new MediaError(429, 'Too many simultaneous uploads. Retry shortly.');
  }
  const tempPath = path.join(tmpdir(), `priobangla-upload-${randomUUID()}`);
  activeUploads++;

  try {
    if (folderId && !await getDatabase().mediaFolder.findFirst({ where: { id: folderId, trashedAt: null }, select: { id: true } })) {
      throw new MediaError(404, 'Destination folder no longer exists.');
    }
    const policy = await getMediaPolicy();
    const limit = imageOnly ? importLimit : policy.maxFileSizeMb * 1024 * 1024;

    const checksum = createHash('sha256');
    let bytes = 0;
    // Keep the incoming HTTP socket open long enough to report invalid uploads cleanly.
    async function* bounded() {
      for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
        bytes += chunk.length;
        if (bytes > limit) throw new MediaError(413, 'File exceeds the configured upload limit.');
        checksum.update(chunk);
        yield chunk;
      }
    }
    const timeout = AbortSignal.timeout(300_000);
    const abort = () => stream.destroy(new Error('Upload timed out.'));
    timeout.addEventListener('abort', abort, { once: true });
    try {
      await pipeline(bounded(), createWriteStream(tempPath, { flags: 'wx' }));
    } finally {
      timeout.removeEventListener('abort', abort);
      if (imageOnly && !stream.readableEnded) stream.destroy();
    }

    return await ingestStoredFile({
      sourcePath: tempPath,
      filename,
      folderId,
      ownerId,
      imageOnly,
      bytes,
      digest: checksum.digest('hex'),
    });
  } finally {
    activeUploads--;
    if (imageOnly && !stream.readableEnded) stream.destroy();
    await rm(tempPath, { force: true }).catch(() => {});
  }
}

export async function initChunkUpload(filename: string, folderId: string | null, totalBytes: number, ownerId: string) {
  if (!Number.isSafeInteger(totalBytes) || totalBytes <= 0) throw new MediaError(400, 'Invalid file size.');
  const db = getDatabase();
  if (folderId && !await db.mediaFolder.findFirst({ where: { id: folderId, trashedAt: null }, select: { id: true } })) {
    throw new MediaError(404, 'Destination folder no longer exists.');
  }
  const policy = await getMediaPolicy();
  const limitBytes = policy.maxFileSizeMb * 1024 * 1024;
  if (totalBytes > limitBytes) {
    throw new MediaError(413, `File exceeds your configured limit of ${policy.maxFileSizeMb} MB.`);
  }

  await db.mediaAsset.deleteMany({
    where: {
      state: 'PROCESSING',
      createdAt: { lt: new Date(Date.now() - staleUploadSessionMs) },
    },
  }).catch(() => {});

  const uploadId = randomUUID();
  await db.mediaAsset.create({
    data: {
      id: uploadId,
      ownerId,
      folderId,
      storageKey: `.uploading/${uploadId}`,
      filename: cleanFilename(filename),
      contentType: 'application/octet-stream',
      kind: 'OTHER',
      state: 'PROCESSING',
      byteSize: BigInt(totalBytes),
    },
  });

  return { uploadId, chunkSizeBytes: policy.chunkSizeMb * 1024 * 1024, maxFileSizeMb: policy.maxFileSizeMb };
}

async function readChunkSession(uploadId: string, ownerId: string) {
  const normalizedId = normalizeUploadSessionId(uploadId);
  const db = getDatabase();
  const session = await db.mediaAsset.findFirst({
    where: { id: normalizedId, state: 'PROCESSING' },
    select: { id: true, ownerId: true, filename: true, folderId: true, byteSize: true },
  });
  if (!session) throw new MediaError(404, 'Upload session was not found or expired.');
  if (session.ownerId !== ownerId) throw new MediaError(403, 'Upload session does not belong to your account.');

  const [progress] = await db.$queryRaw<Array<{ received: bigint; max_index: number }>>`
    SELECT COALESCE(SUM(octet_length("data")), 0)::bigint AS received,
           COALESCE(MAX("chunkIndex"), -1)::int AS max_index
    FROM "MediaBlobChunk"
    WHERE "assetId" = ${normalizedId}::uuid AND "variantName" = ''
  `;
  return {
    session,
    received: Number(progress?.received ?? 0n),
    nextChunkIndex: (progress?.max_index ?? -1) + 1,
  };
}

export async function writeUploadChunk(uploadId: string, ownerId: string, offset: number, stream: Readable) {
  const { session, received: currentSize, nextChunkIndex } = await readChunkSession(uploadId, ownerId);
  if (offset !== currentSize) {
    throw new MediaError(409, `Expected chunk offset ${currentSize}, got ${offset}.`);
  }
  const policy = await getMediaPolicy();
  const limitBytes = policy.maxFileSizeMb * 1024 * 1024;
  const declaredBytes = Number(session.byteSize);
  const db = getDatabase();

  let received = currentSize;
  let chunkIndex = nextChunkIndex;
  const staging = Buffer.allocUnsafe(BLOB_CHUNK_SIZE);
  let stagedLength = 0;

  const flushSlice = async (length: number) => {
    if (length <= 0) return;
    await db.mediaBlobChunk.create({
      data: {
        id: randomUUID(),
        assetId: session.id,
        variantName: '',
        chunkIndex: chunkIndex++,
        data: Uint8Array.from(staging.subarray(0, length)),
      },
    });
  };

  try {
    for await (const incoming of stream.iterator({ destroyOnReturn: false })) {
      const buf = Buffer.isBuffer(incoming) ? incoming : Buffer.from(incoming);
      received += buf.byteLength;
      if (received > declaredBytes || received > limitBytes) {
        throw new MediaError(413, 'Uploaded data exceeds declared or configured file limit.');
      }
      let cursor = 0;
      while (cursor < buf.byteLength) {
        const space = BLOB_CHUNK_SIZE - stagedLength;
        const copyLen = Math.min(space, buf.byteLength - cursor);
        buf.copy(staging, stagedLength, cursor, cursor + copyLen);
        stagedLength += copyLen;
        cursor += copyLen;
        if (stagedLength === BLOB_CHUNK_SIZE) {
          await flushSlice(BLOB_CHUNK_SIZE);
          stagedLength = 0;
        }
      }
    }
    if (stagedLength > 0) {
      await flushSlice(stagedLength);
    }
    return { received };
  } catch (error) {
    await db.mediaBlobChunk.deleteMany({
      where: { assetId: session.id, variantName: '', chunkIndex: { gte: nextChunkIndex } },
    }).catch(() => {});
    throw error;
  }
}

export async function completeChunkUpload(uploadId: string, ownerId: string) {
  const { session, received } = await readChunkSession(uploadId, ownerId);
  const totalBytes = Number(session.byteSize);
  if (received !== totalBytes) {
    throw new MediaError(409, 'Upload is incomplete.');
  }

  const tempPath = path.join(tmpdir(), `priobangla-complete-${randomUUID()}`);
  let discardSessionOnFailure = false;
  try {
    const checksum = createHash('sha256');
    let written = 0;
    async function* assemble() {
      for await (const chunk of iterateAssetChunks(session.id)) {
        written += chunk.byteLength;
        checksum.update(chunk);
        yield chunk;
      }
    }
    await pipeline(Readable.from(assemble()), createWriteStream(tempPath, { flags: 'wx' }));
    if (written !== totalBytes) {
      throw new MediaError(409, 'Upload is incomplete.');
    }

    discardSessionOnFailure = true;
    const { mime, geometry } = await detectSupportedMime(tempPath, false);
    const digest = checksum.digest('hex');

    const asset = await treeWrite(async tx => {
      const current = await tx.mediaAsset.findFirst({
        where: { id: session.id, state: 'PROCESSING' },
        select: { id: true, folderId: true, filename: true },
      });
      if (!current) throw new MediaError(404, 'Upload session was not found or expired.');
      if (current.folderId && !await tx.mediaFolder.findFirst({ where: { id: current.folderId, trashedAt: null }, select: { id: true } })) {
        throw new MediaError(404, 'Destination folder no longer exists.');
      }
      const location = await virtualPlace(tx, current.folderId, cleanFilename(current.filename), {
        excludeAssetId: session.id,
        autoName: true,
      });
      await saveFileToDbBlobs(tx, session.id, tempPath);
      const updated = await tx.mediaAsset.update({
        where: { id: session.id },
        data: {
          ...location,
          kind: images.has(mime) ? 'IMAGE' : videos.has(mime) ? 'VIDEO' : 'OTHER',
          contentType: mime,
          state: 'READY',
          checksum: digest,
          byteSize: BigInt(totalBytes),
          width: geometry?.width ?? null,
          height: geometry?.height ?? null,
        },
        include: { variants: true },
      });
      await bumpRevisions(tx, ['files']);
      return updated;
    });

    return { asset, duplicate: false };
  } catch (error) {
    if (discardSessionOnFailure) {
      await getDatabase().mediaAsset.deleteMany({
        where: { id: session.id, state: 'PROCESSING' },
      }).catch(() => {});
    }
    throw error;
  } finally {
    await rm(tempPath, { force: true }).catch(() => {});
  }
}

export async function cancelChunkUpload(uploadId: string, ownerId: string) {
  const { session } = await readChunkSession(uploadId, ownerId);
  await getDatabase().mediaAsset.deleteMany({ where: { id: session.id, state: 'PROCESSING' } });
}

const formatToMime: Record<Exclude<OptimizeFormat, 'keep' | 'auto'>, string> = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  avif: 'image/avif',
};

const mimeToExt: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
  'image/gif': '.gif',
};

function resolveTargetMime(currentMime: string, format: OptimizeFormat, geometry?: ImageGeometry): string {
  if (format === 'auto') {
    if (geometry?.hasAlpha) return 'image/webp';
    if (currentMime === 'image/avif') return 'image/avif';
    return 'image/webp';
  }
  if (format !== 'keep') return formatToMime[format];
  return images.has(currentMime) ? currentMime : 'image/jpeg';
}

function replaceExtension(filename: string, targetMime: string, currentMime: string) {
  if (targetMime === currentMime) return filename;
  const ext = mimeToExt[targetMime] || '.jpg';
  return filename.replace(/\.[^.]+$/, '') + ext;
}

function encodeSharpOutput(pipelineInstance: Sharp, targetMime: string, quality: number) {
  const q = Math.max(10, Math.min(100, Math.round(quality)));
  if (targetMime === 'image/png') {
    return pipelineInstance.png({ compressionLevel: 9, palette: true, quality: q, effort: 8 });
  }
  if (targetMime === 'image/webp') {
    return pipelineInstance.webp({ quality: q, effort: 4 });
  }
  if (targetMime === 'image/avif') {
    return pipelineInstance.avif({ quality: q, effort: 4 });
  }
  if (targetMime === 'image/gif') {
    return pipelineInstance.gif({ effort: 7 });
  }
  return pipelineInstance.jpeg({ quality: q, mozjpeg: true, progressive: true });
}

function applyResizeFit(instance: Sharp, width: number | undefined, height: number | undefined, fit: ResizeFitMode, targetMime: string) {
  if (!width && !height) return instance;
  if (fit === 'cover' && width && height) {
    return instance.resize({
      width,
      height,
      fit: 'cover',
      position: sharp.strategy.attention,
      withoutEnlargement: true,
    });
  }
  if (fit === 'contain' && width && height) {
    return instance.resize({
      width,
      height,
      fit: 'contain',
      background: targetMime === 'image/jpeg'
        ? { r: 248, g: 250, b: 252, alpha: 1 }
        : { r: 0, g: 0, b: 0, alpha: 0 },
      withoutEnlargement: true,
    });
  }
  return instance.resize({
    width,
    height,
    fit: 'inside',
    withoutEnlargement: true,
  });
}

function buildResizedSource(originalPath: string, targetMime: string, options: OptimizeOptions) {
  let instance = sharp(originalPath, sharpOptions).autoOrient();
  if (options.stripMetadata === false) {
    instance = instance.keepMetadata();
  }
  const fit: ResizeFitMode = options.fit ?? 'inside';
  if ((options.targetWidth && options.targetWidth > 0) || (options.targetHeight && options.targetHeight > 0)) {
    instance = applyResizeFit(
      instance,
      options.targetWidth && options.targetWidth > 0 ? options.targetWidth : undefined,
      options.targetHeight && options.targetHeight > 0 ? options.targetHeight : undefined,
      fit,
      targetMime,
    );
  } else if (options.maxLongEdge && options.maxLongEdge > 0) {
    instance = instance.resize({
      width: options.maxLongEdge,
      height: options.maxLongEdge,
      fit: 'inside',
      withoutEnlargement: true,
    });
  } else if (options.maxWidth > 0) {
    instance = instance.resize({ width: options.maxWidth, withoutEnlargement: true });
  }
  return instance;
}

function normalizeOptionsHash(options: OptimizeOptions): string {
  const canonical = {
    quality: Math.round(options.quality),
    maxWidth: Math.round(options.maxWidth || 0),
    maxLongEdge: Math.round(options.maxLongEdge || 0),
    targetWidth: Math.round(options.targetWidth || 0),
    targetHeight: Math.round(options.targetHeight || 0),
    fit: options.fit ?? 'inside',
    targetSizeKb: Math.round(options.targetSizeKb || 0),
    format: options.format,
    stripMetadata: options.stripMetadata !== false,
  };
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

async function optimizationMetadata(originalPath: string) {
  const geometry = await readImageGeometry(originalPath);
  if (geometry.pages > 1) throw new MediaError(422, 'Animated images are kept in their original form.');
  return geometry;
}

async function encodeOptimizeToFile(
  originalPath: string,
  currentMime: string,
  options: OptimizeOptions,
  geometry: ImageGeometry,
  stagedPath: string,
): Promise<{ targetMime: string; width: number; height: number; size: number; effectiveQuality: number }> {
  const targetMime = resolveTargetMime(currentMime, options.format, geometry);
  const initialQ = Math.max(10, Math.min(100, Math.round(options.quality)));
  const targetBytes = options.targetSizeKb && options.targetSizeKb > 0 ? options.targetSizeKb * 1024 : 0;

  return withSharpSlot(async () => {
    const firstInfo = await encodeSharpOutput(
      buildResizedSource(originalPath, targetMime, options),
      targetMime,
      initialQ,
    ).toFile(stagedPath);

    if (!targetBytes || firstInfo.size <= targetBytes || initialQ <= 12) {
      return {
        targetMime,
        width: firstInfo.width,
        height: firstInfo.height,
        size: firstInfo.size,
        effectiveQuality: initialQ,
      };
    }

    // Bounded adaptive quality search (max 3 fast trials) using an intermediate PNG only when resizing was applied.
    const trialSourcePath = path.join(tmpdir(), `priobangla-mid-${randomUUID()}.png`);
    const candidatePath = path.join(tmpdir(), `priobangla-try-${randomUUID()}`);
    let bestQ = 12;
    let bestInfo = firstInfo;
    let hasResize = Boolean(
      (options.targetWidth && options.targetWidth > 0)
      || (options.targetHeight && options.targetHeight > 0)
      || (options.maxLongEdge && options.maxLongEdge > 0)
      || options.maxWidth > 0,
    );

    try {
      const sourceForTrials = hasResize
        ? (await buildResizedSource(originalPath, targetMime, options).png({ compressionLevel: 1 }).toFile(trialSourcePath), trialSourcePath)
        : originalPath;

      let low = 12;
      let high = initialQ - 1;
      let foundUnderTarget = false;

      for (let attempt = 0; attempt < 3 && low <= high; attempt++) {
        const mid = Math.floor((low + high) / 2);
        let pipe = sharp(sourceForTrials, sharpOptions);
        if (!hasResize) {
          pipe = pipe.autoOrient();
          if (options.stripMetadata === false) pipe = pipe.keepMetadata();
        }
        const info = await encodeSharpOutput(pipe, targetMime, mid).toFile(candidatePath);
        if (info.size <= targetBytes) {
          foundUnderTarget = true;
          bestQ = mid;
          bestInfo = info;
          await rm(stagedPath, { force: true }).catch(() => {});
          await pipeline(createReadStream(candidatePath), createWriteStream(stagedPath, { flags: 'wx' }));
          low = mid + 1;
        } else {
          if (!foundUnderTarget && info.size < bestInfo.size) {
            bestQ = mid;
            bestInfo = info;
            await rm(stagedPath, { force: true }).catch(() => {});
            await pipeline(createReadStream(candidatePath), createWriteStream(stagedPath, { flags: 'wx' }));
          }
          high = mid - 1;
        }
      }

      if (!foundUnderTarget && bestInfo === firstInfo) {
        let pipe = sharp(sourceForTrials, sharpOptions);
        if (!hasResize) {
          pipe = pipe.autoOrient();
          if (options.stripMetadata === false) pipe = pipe.keepMetadata();
        }
        bestQ = 12;
        bestInfo = await encodeSharpOutput(pipe, targetMime, 12).toFile(stagedPath);
      }

      return {
        targetMime,
        width: bestInfo.width,
        height: bestInfo.height,
        size: bestInfo.size,
        effectiveQuality: bestQ,
      };
    } finally {
      await rm(trialSourcePath, { force: true }).catch(() => {});
      await rm(candidatePath, { force: true }).catch(() => {});
    }
  });
}

async function cleanupExpiredOptDrafts() {
  const db = getDatabase();
  const expired = await db.mediaOptDraft.findMany({
    where: { expiresAt: { lt: new Date() } },
    select: { id: true },
    take: 25,
  });
  if (expired.length) {
    await db.mediaOptDraft.deleteMany({ where: { id: { in: expired.map(row => row.id) } } }).catch(() => {});
  }
}

export async function previewOptimizeAsset(
  asset: { id: string; checksum: string | null; filename: string; storageKey: string; contentType: string; byteSize: bigint },
  options: OptimizeOptions,
  actorId?: string,
): Promise<OptimizePreviewItem> {
  await cleanupExpiredOptDrafts().catch(() => {});
  const optHash = normalizeOptionsHash(options);
  const db = getDatabase();

  if (actorId && asset.checksum) {
    const existingDraft = await db.mediaOptDraft.findFirst({
      where: {
        assetId: asset.id,
        actorId,
        sourceChecksum: asset.checksum,
        optionsHash: optHash,
        appliedMode: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (existingDraft) {
      const currentBytes = Number(asset.byteSize);
      const optimizedBytes = Number(existingDraft.byteSize);
      const savedBytes = currentBytes - optimizedBytes;
      const savedPercent = currentBytes > 0 ? Math.round((savedBytes / currentBytes) * 100) : 0;
      return {
        id: asset.id,
        draftId: existingDraft.id,
        name: existingDraft.filename,
        currentBytes,
        optimizedBytes,
        savedBytes,
        savedPercent,
        currentWidth: existingDraft.width,
        currentHeight: existingDraft.height,
        width: existingDraft.width,
        height: existingDraft.height,
        currentMime: asset.contentType,
        targetMime: existingDraft.contentType,
      };
    }
  }

  return withAssetTempFile(asset, async originalPath => {
    const geometry = await optimizationMetadata(originalPath);
    const currentWidth = geometry.width;
    const currentHeight = geometry.height;
    const currentBytes = Number(asset.byteSize);
    const stagedPath = path.join(tmpdir(), `priobangla-prev-${randomUUID()}`);

    try {
      const encoded = await encodeOptimizeToFile(originalPath, asset.contentType, options, geometry, stagedPath);
      const nextName = replaceExtension(asset.filename, encoded.targetMime, asset.contentType);
      const digest = await hashFile(stagedPath);
      let draftId: string | undefined;

      if (actorId) {
        const createdDraftId = randomUUID();
        await db.$transaction(async tx => {
          await tx.mediaOptDraft.create({
            data: {
              id: createdDraftId,
              assetId: asset.id,
              actorId,
              sourceChecksum: asset.checksum,
              optionsHash: optHash,
              filename: cleanFilename(nextName),
              contentType: encoded.targetMime,
              width: encoded.width,
              height: encoded.height,
              byteSize: BigInt(encoded.size),
              digest,
              expiresAt: new Date(Date.now() + optDraftTtlMs),
            },
          });
          await saveFileToDraftChunks(tx, createdDraftId, stagedPath);
        }, { timeout: 60_000 });
        draftId = createdDraftId;
      }

      const savedBytes = currentBytes - encoded.size;
      const savedPercent = currentBytes > 0 ? Math.round((savedBytes / currentBytes) * 100) : 0;
      return {
        id: asset.id,
        ...(draftId && { draftId }),
        name: nextName,
        currentBytes,
        optimizedBytes: encoded.size,
        savedBytes,
        savedPercent,
        currentWidth,
        currentHeight,
        width: encoded.width,
        height: encoded.height,
        currentMime: asset.contentType,
        targetMime: encoded.targetMime,
        effectiveQuality: encoded.effectiveQuality,
      };
    } finally {
      await rm(stagedPath, { force: true }).catch(() => {});
    }
  });
}

async function replaceAssetInPlace(
  assetId: string,
  expectedKey: string,
  expectedChecksum: string | null,
  stagedOriginal: string,
  nextFilename: string,
  nextMime: string,
  bytes: number,
  digest: string,
  width: number,
  height: number,
) {
  return treeWrite(async tx => {
    const current = await tx.mediaAsset.findUniqueOrThrow({ where: { id: assetId } });
    if (current.state !== 'READY' || current.storageKey !== expectedKey || current.checksum !== expectedChecksum) {
      throw new MediaError(409, 'File changed. Refresh before editing again.');
    }
    const location = await virtualPlace(tx, current.folderId, cleanFilename(nextFilename), {
      excludeAssetId: assetId,
      autoName: false,
    });
    await tx.mediaVariant.deleteMany({ where: { assetId } });
    await deleteAssetVariantBlobs(tx, assetId);
    await saveFileToDbBlobs(tx, assetId, stagedOriginal);
    const saved = await tx.mediaAsset.update({
      where: { id: assetId },
      data: {
        ...location,
        contentType: nextMime,
        byteSize: BigInt(bytes),
        checksum: digest,
        width,
        height,
        contentRevision: { increment: 1 },
      },
      include: { variants: true },
    });
    await bumpRevisions(tx, ['files', 'public_media']);
    return saved;
  });
}

export async function applyOptimizeFromDraft(
  asset: { id: string; checksum: string | null; filename: string; storageKey: string; contentType: string; byteSize: bigint; folderId: string | null },
  ownerId: string,
  draftId: string,
  options: OptimizeOptions,
  mode: 'replace' | 'copy',
) {
  const db = getDatabase();
  const normalizedDraftId = normalizeUploadSessionId(draftId);
  const optHash = normalizeOptionsHash(options);
  const draft = await db.mediaOptDraft.findUnique({ where: { id: normalizedDraftId } });
  if (!draft || draft.assetId !== asset.id || draft.actorId !== ownerId || draft.optionsHash !== optHash) {
    throw new MediaError(409, 'Preview expired or options changed. Run Preview savings again.');
  }
  if (draft.expiresAt.getTime() <= Date.now()) {
    await db.mediaOptDraft.deleteMany({ where: { id: draft.id } }).catch(() => {});
    throw new MediaError(409, 'Preview expired. Run Preview savings again.');
  }
  if (draft.appliedMode === mode && draft.resultAssetId) {
    const existingResult = await db.mediaAsset.findUnique({ where: { id: draft.resultAssetId }, include: { variants: true } });
    if (existingResult) return existingResult;
  }
  if (draft.sourceChecksum !== asset.checksum) {
    throw new MediaError(409, 'File changed since preview. Refresh and run Preview savings again.');
  }

  return treeWrite(async tx => {
    const current = await tx.mediaAsset.findUniqueOrThrow({ where: { id: asset.id } });
    if (current.state !== 'READY' || current.storageKey !== asset.storageKey || current.checksum !== draft.sourceChecksum) {
      throw new MediaError(409, 'File changed since preview. Refresh and run Preview savings again.');
    }

    if (mode === 'replace') {
      const location = await virtualPlace(tx, current.folderId, cleanFilename(draft.filename), {
        excludeAssetId: asset.id,
        autoName: false,
      });
      await tx.mediaVariant.deleteMany({ where: { assetId: asset.id } });
      await deleteAssetVariantBlobs(tx, asset.id);
      await copyDraftChunksToAsset(tx, draft.id, asset.id);
      const updated = await tx.mediaAsset.update({
        where: { id: asset.id },
        data: {
          ...location,
          contentType: draft.contentType,
          byteSize: draft.byteSize,
          checksum: draft.digest,
          width: draft.width,
          height: draft.height,
          contentRevision: { increment: 1 },
        },
        include: { variants: true },
      });
      await tx.mediaOptDraft.update({ where: { id: draft.id }, data: { appliedMode: 'replace', resultAssetId: updated.id } });
      await bumpRevisions(tx, ['files', 'public_media']);
      return updated;
    }

    const copyName = draft.filename.replace(/(\.[^.]+)$/, '-optimized$1');
    const location = await virtualPlace(tx, current.folderId, cleanFilename(copyName), { autoName: true });
    const newId = randomUUID();
    const created = await tx.mediaAsset.create({
      data: {
        id: newId,
        ...location,
        folderId: current.folderId,
        ownerId,
        kind: 'IMAGE',
        contentType: draft.contentType,
        state: 'READY',
        checksum: draft.digest,
        byteSize: draft.byteSize,
        width: draft.width,
        height: draft.height,
      },
      include: { variants: true },
    });
    await copyDraftChunksToAsset(tx, draft.id, created.id);
    await tx.mediaOptDraft.update({ where: { id: draft.id }, data: { appliedMode: 'copy', resultAssetId: created.id } });
    await bumpRevisions(tx, ['files']);
    return created;
  });
}

export async function applyOptimizeAsset(
  asset: { id: string; checksum: string | null; filename: string; storageKey: string; contentType: string; byteSize: bigint; folderId: string | null },
  ownerId: string,
  options: OptimizeOptions,
  mode: 'replace' | 'copy',
  draftId?: string,
) {
  if (draftId) {
    return applyOptimizeFromDraft(asset, ownerId, draftId, options, mode);
  }
  return withAssetTempFile(asset, async originalPath => {
    const geometry = await optimizationMetadata(originalPath);
    const stagedPath = path.join(tmpdir(), `priobangla-opt-${randomUUID()}`);

    try {
      const encoded = await encodeOptimizeToFile(originalPath, asset.contentType, options, geometry, stagedPath);
      const nextName = replaceExtension(asset.filename, encoded.targetMime, asset.contentType);
      const digest = await hashFile(stagedPath);

      if (mode === 'replace') {
        return await replaceAssetInPlace(
          asset.id,
          asset.storageKey,
          asset.checksum,
          stagedPath,
          nextName,
          encoded.targetMime,
          encoded.size,
          digest,
          encoded.width,
          encoded.height,
        );
      }

      const copyName = nextName.replace(/(\.[^.]+)$/, '-optimized$1');
      const created = await ingestStoredFile({
        sourcePath: stagedPath,
        filename: copyName,
        folderId: asset.folderId,
        ownerId,
        imageOnly: false,
        bytes: encoded.size,
        digest,
      });
      return created.asset;
    } finally {
      await rm(stagedPath, { force: true }).catch(() => {});
    }
  });
}

export async function editImageAdvanced(
  asset: { id: string; checksum: string | null; storageKey: string; filename: string; contentType: string; folderId: string | null },
  ownerId: string,
  options: ImageEditOptions,
) {
  return withAssetTempFile(asset, async originalPath => {
    const stagedPath = path.join(tmpdir(), `priobangla-edit-${randomUUID()}`);
    const format: OptimizeFormat = options.format ?? 'keep';
    const targetMime = resolveTargetMime(asset.contentType, format);
    const quality = options.quality ?? 90;
    const mode = options.mode === 'replace' ? 'replace' : 'copy';
    const nextName = replaceExtension(asset.filename, targetMime, asset.contentType);

    try {
      const info = await withSharpSlot(async () => {
        let pipelineInstance = sharp(originalPath, sharpOptions).autoOrient();
        if (options.stripMetadata === false) {
          pipelineInstance = pipelineInstance.keepMetadata();
        }

        const rotate = Number(options.rotate ?? 0);
        if (Number.isFinite(rotate) && rotate !== 0) {
          pipelineInstance = pipelineInstance.rotate(rotate);
        }
        if (options.flipY) pipelineInstance = pipelineInstance.flip();
        if (options.flipX) pipelineInstance = pipelineInstance.flop();

        if (options.crop) {
          const left = Math.max(0, Math.round(options.crop.x));
          const top = Math.max(0, Math.round(options.crop.y));
          const width = Math.max(1, Math.round(options.crop.width));
          const height = Math.max(1, Math.round(options.crop.height));
          pipelineInstance = pipelineInstance.extract({ left, top, width, height });
        } else if (options.square) {
          const buffer = await pipelineInstance.toBuffer();
          pipelineInstance = sharp(buffer, sharpOptions);
          const meta = await pipelineInstance.metadata();
          const side = Math.min(meta.width ?? 0, meta.height ?? 0);
          if (side < 1) throw new MediaError(422, 'Image dimensions are unavailable.');
          pipelineInstance = pipelineInstance.resize({ width: side, height: side, fit: 'cover', position: sharp.strategy.attention });
        }

        if (options.resize && (options.resize.width || options.resize.height)) {
          const w = options.resize.width ? Math.max(1, Math.min(12000, Math.round(options.resize.width))) : undefined;
          const h = options.resize.height ? Math.max(1, Math.min(12000, Math.round(options.resize.height))) : undefined;
          const fit: ResizeFitMode = options.resize.fit ?? 'inside';
          pipelineInstance = applyResizeFit(pipelineInstance, w, h, fit, targetMime);
        }

        const brightness = options.brightness ?? 1;
        const saturation = options.saturation ?? 1;
        if (brightness !== 1 || saturation !== 1) {
          pipelineInstance = pipelineInstance.modulate({
            brightness: Math.max(0.2, Math.min(2.5, brightness)),
            saturation: Math.max(0, Math.min(2.5, saturation)),
          });
        }

        const contrast = options.contrast ?? 1;
        if (contrast !== 1) {
          const c = Math.max(0.2, Math.min(2.5, contrast));
          pipelineInstance = pipelineInstance.linear(c, -(128 * c) + 128);
        }

        return encodeSharpOutput(pipelineInstance, targetMime, quality).toFile(stagedPath);
      });

      const digest = await hashFile(stagedPath);

      if (mode === 'replace') {
        return await replaceAssetInPlace(
          asset.id,
          asset.storageKey,
          asset.checksum,
          stagedPath,
          nextName,
          targetMime,
          info.size,
          digest,
          info.width,
          info.height,
        );
      }

      const editedName = nextName.replace(/(\.[^.]+)$/, '-edited$1');
      const created = await ingestStoredFile({
        sourcePath: stagedPath,
        filename: editedName,
        folderId: asset.folderId,
        ownerId,
        imageOnly: false,
        bytes: info.size,
        digest,
      });
      return created.asset;
    } finally {
      await rm(stagedPath, { force: true }).catch(() => {});
    }
  });
}

export function buildMediaEtag(
  asset: {
    id: string;
    checksum?: string | null;
    contentRevision?: number;
    updatedAt?: Date;
  },
  variantName = '',
): string {
  const revTag = asset.contentRevision ? `-r${asset.contentRevision}` : '';
  return `"${asset.checksum || asset.id}${revTag}${asset.updatedAt ? '-' + asset.updatedAt.getTime() : ''}${variantName ? '-' + variantName : ''}"`;
}

export async function streamFile(
  req: Request,
  asset: {
    id: string;
    storageKey: string;
    contentType: string;
    byteSize: bigint;
    checksum?: string | null;
    contentRevision?: number;
    updatedAt?: Date;
  },
  filename: string,
  download: boolean,
  variantName = '',
  cachePublic = false,
): Promise<Response> {
  const size = Number(asset.byteSize);
  const etag = buildMediaEtag(asset, variantName);
  const hasVersionParam = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams.has('v');
  const cacheControl = !cachePublic
    ? 'private, no-cache'
    : hasVersionParam
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=60, must-revalidate';

  const rangeHeader = req.headers.get('range');
  if (!rangeHeader && req.headers.get('if-none-match') === etag) {
    return new Response(null, {
      status: 304,
      headers: {
        ETag: etag,
        'Cache-Control': cacheControl,
      },
    });
  }

  const resolved = resolveByteRange(size, rangeHeader);
  if (resolved.status === 416) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${size}` },
    });
  }

  const contentLength = size > 0 ? resolved.end - resolved.start + 1 : 0;
  const headers: Record<string, string> = {
    'Content-Type': asset.contentType,
    'Content-Length': String(contentLength),
    'Accept-Ranges': 'bytes',
    'Cache-Control': cacheControl,
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition':
      (download || asset.contentType === 'application/pdf' || asset.contentType === 'application/zip' ? 'attachment' : 'inline') +
      "; filename*=UTF-8''" +
      encodeURIComponent(filename.replace(/[!'()*]/g, '_')),
  };

  if (resolved.status === 206) {
    headers['Content-Range'] = `bytes ${resolved.start}-${resolved.end}/${size}`;
  }
  if (req.method === 'HEAD') {
    const ready = await hydrateLegacyAssetIfPresent(asset.id, asset.storageKey, variantName);
    if (!ready) throw new MediaError(404, 'File is unavailable.');
    return new Response(null, { status: resolved.status, headers });
  }

  let initialBatch = size > 0
    ? await readChunkBatch(asset.id, Math.floor(resolved.start / BLOB_CHUNK_SIZE), Math.floor(resolved.end / BLOB_CHUNK_SIZE), variantName, 8)
    : [];
  if (size > 0 && !initialBatch.length) {
    const hydrated = await hydrateLegacyAssetIfPresent(asset.id, asset.storageKey, variantName);
    if (!hydrated) throw new MediaError(404, 'File is unavailable.');
    initialBatch = await readChunkBatch(asset.id, Math.floor(resolved.start / BLOB_CHUNK_SIZE), Math.floor(resolved.end / BLOB_CHUNK_SIZE), variantName, 8);
    if (!initialBatch.length) throw new MediaError(404, 'File is unavailable.');
  }

  return new Response(
    streamAssetFromDb(asset.id, size, resolved.start, resolved.end, variantName, initialBatch),
    { status: resolved.status, headers },
  );
}
