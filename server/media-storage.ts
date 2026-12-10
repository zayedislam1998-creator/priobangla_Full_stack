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
import type { ImageEditOptions, MediaPolicy, OptimizeFormat, OptimizeOptions, OptimizePreviewItem } from '../domain/media';
import { getDatabase } from './database.ts';
import { MediaError } from './media-http.ts';
import {
  BLOB_CHUNK_SIZE,
  deleteAssetVariantBlobs,
  hydrateLegacyAssetIfPresent,
  iterateAssetChunks,
  resolveByteRange,
  saveFileToDbBlobs,
  streamAssetFromDb,
  withAssetTempFile,
} from './media-blobs.ts';
import { diskName, folderKey, legacyStorePath, treeWrite, virtualPlace } from './media-tree.ts';

export const importLimit = 20 * 1024 * 1024;
const images = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const videos = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const documents = new Set(['application/pdf', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'application/zip']);
// Avoid retaining file handles that block cleanup on Windows.
sharp.cache({ files: 0 });
const sharpOptions = { limitInputPixels: 100_000_000 } as const;
const staleUploadSessionMs = 12 * 3600_000;
let activeUploads = 0;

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

async function validateImageFile(originalPath: string) {
  try {
    await sharp(originalPath, sharpOptions).metadata();
  } catch {
    throw new MediaError(422, 'The image is damaged or exceeds the supported dimensions.');
  }
}

async function detectSupportedMime(sourcePath: string, imageOnly: boolean) {
  const detected = await fileTypeFromFile(sourcePath).catch(() => undefined);
  const mime = detected?.mime;
  if (!mime || (!images.has(mime) && (imageOnly || (!videos.has(mime) && !documents.has(mime))))) {
    throw new MediaError(415, 'Unsupported file. Use a common image, MP4, WebM, MOV, PDF, MP3, WAV, OGG, or ZIP.');
  }
  if (images.has(mime)) await validateImageFile(sourcePath);
  return mime;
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
  const mime = await detectSupportedMime(sourcePath, imageOnly);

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
      },
      include: { variants: true },
    });
    await saveFileToDbBlobs(tx, asset.id, sourcePath);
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
    const mime = await detectSupportedMime(tempPath, false);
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
      return tx.mediaAsset.update({
        where: { id: session.id },
        data: {
          ...location,
          kind: images.has(mime) ? 'IMAGE' : videos.has(mime) ? 'VIDEO' : 'OTHER',
          contentType: mime,
          state: 'READY',
          checksum: digest,
          byteSize: BigInt(totalBytes),
        },
        include: { variants: true },
      });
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

const formatToMime: Record<Exclude<OptimizeFormat, 'keep'>, string> = {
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

function resolveTargetMime(currentMime: string, format: OptimizeFormat): string {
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
    return pipelineInstance.png({ compressionLevel: 9, palette: true, quality: q, effort: 9 });
  }
  if (targetMime === 'image/webp') {
    return pipelineInstance.webp({ quality: q, effort: 5 });
  }
  if (targetMime === 'image/avif') {
    return pipelineInstance.avif({ quality: q, effort: 4 });
  }
  if (targetMime === 'image/gif') {
    return pipelineInstance.gif({ effort: 7 });
  }
  return pipelineInstance.jpeg({ quality: q, mozjpeg: true, progressive: true });
}

function buildOptimizePipeline(originalPath: string, currentMime: string, options: OptimizeOptions) {
  const targetMime = resolveTargetMime(currentMime, options.format);
  let instance = sharp(originalPath, sharpOptions).autoOrient();
  if (options.stripMetadata === false) {
    instance = instance.keepMetadata();
  }
  if (options.maxWidth > 0) {
    instance = instance.resize({ width: options.maxWidth, withoutEnlargement: true });
  }
  return { pipeline: encodeSharpOutput(instance, targetMime, options.quality), targetMime };
}

async function optimizationMetadata(originalPath: string) {
  const metadata = await sharp(originalPath, sharpOptions).metadata();
  if ((metadata.pages ?? 1) > 1) throw new MediaError(422, 'Animated images are kept in their original form.');
  return metadata;
}

export async function previewOptimizeAsset(
  asset: { id: string; checksum: string | null; filename: string; storageKey: string; contentType: string; byteSize: bigint },
  options: OptimizeOptions,
): Promise<OptimizePreviewItem> {
  return withAssetTempFile(asset, async originalPath => {
    const metadata = await optimizationMetadata(originalPath);
    const currentWidth = metadata.width ?? 0;
    const currentHeight = metadata.height ?? 0;
    const currentBytes = Number(asset.byteSize);
    const { pipeline: encoded, targetMime } = buildOptimizePipeline(originalPath, asset.contentType, options);
    const { info } = await encoded.toBuffer({ resolveWithObject: true });
    const optimizedBytes = info.size;
    const savedBytes = currentBytes - optimizedBytes;
    const savedPercent = currentBytes > 0 ? Math.round((savedBytes / currentBytes) * 100) : 0;
    return {
      id: asset.id,
      name: replaceExtension(asset.filename, targetMime, asset.contentType),
      currentBytes,
      optimizedBytes,
      savedBytes,
      savedPercent,
      currentWidth,
      currentHeight,
      width: info.width,
      height: info.height,
      currentMime: asset.contentType,
      targetMime,
    };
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
    return tx.mediaAsset.update({
      where: { id: assetId },
      data: { ...location, contentType: nextMime, byteSize: BigInt(bytes), checksum: digest },
      include: { variants: true },
    });
  });
}

export async function applyOptimizeAsset(
  asset: { id: string; checksum: string | null; filename: string; storageKey: string; contentType: string; byteSize: bigint; folderId: string | null },
  ownerId: string,
  options: OptimizeOptions,
  mode: 'replace' | 'copy',
) {
  return withAssetTempFile(asset, async originalPath => {
    await optimizationMetadata(originalPath);
    const { pipeline: encoded, targetMime } = buildOptimizePipeline(originalPath, asset.contentType, options);
    const nextName = replaceExtension(asset.filename, targetMime, asset.contentType);
    const stagedPath = path.join(tmpdir(), `priobangla-opt-${randomUUID()}`);

    try {
      const info = await encoded.toFile(stagedPath);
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
        );
      }

      const copyName = nextName.replace(/(\.[^.]+)$/, '-optimized$1');
      const created = await ingestStoredFile({
        sourcePath: stagedPath,
        filename: copyName,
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

export async function editImageAdvanced(
  asset: { id: string; checksum: string | null; storageKey: string; filename: string; contentType: string; folderId: string | null },
  ownerId: string,
  options: ImageEditOptions,
) {
  return withAssetTempFile(asset, async originalPath => {
    let pipelineInstance = sharp(originalPath, sharpOptions).autoOrient();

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
      pipelineInstance = pipelineInstance.resize({ width: side, height: side, fit: 'cover' });
    }

    if (options.resize && (options.resize.width || options.resize.height)) {
      const w = options.resize.width ? Math.max(1, Math.min(12000, Math.round(options.resize.width))) : undefined;
      const h = options.resize.height ? Math.max(1, Math.min(12000, Math.round(options.resize.height))) : undefined;
      pipelineInstance = pipelineInstance.resize({ width: w, height: h, fit: w && h ? 'fill' : 'inside', withoutEnlargement: false });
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

    const format: OptimizeFormat = options.format ?? 'keep';
    const targetMime = resolveTargetMime(asset.contentType, format);
    const quality = options.quality ?? 90;
    const encoded = encodeSharpOutput(pipelineInstance, targetMime, quality);
    const mode = options.mode === 'replace' ? 'replace' : 'copy';
    const nextName = replaceExtension(asset.filename, targetMime, asset.contentType);
    const stagedPath = path.join(tmpdir(), `priobangla-edit-${randomUUID()}`);

    try {
      const info = await encoded.toFile(stagedPath);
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

export async function streamFile(
  req: Request,
  asset: {
    id: string;
    storageKey: string;
    contentType: string;
    byteSize: bigint;
    checksum?: string | null;
    updatedAt?: Date;
  },
  filename: string,
  download: boolean,
  variantName = '',
  cachePublic = false,
): Promise<Response> {
  const ready = await hydrateLegacyAssetIfPresent(asset.id, asset.storageKey, variantName);
  if (!ready) throw new MediaError(404, 'File is unavailable.');

  const size = Number(asset.byteSize);
  const etag = `"${asset.checksum || asset.id}${asset.updatedAt ? '-' + asset.updatedAt.getTime() : ''}${variantName ? '-' + variantName : ''}"`;
  const cacheControl = cachePublic ? 'public, max-age=3600, must-revalidate' : 'private, no-cache';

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
    return new Response(null, { status: resolved.status, headers });
  }

  return new Response(
    streamAssetFromDb(asset.id, size, resolved.start, resolved.end, variantName),
    { status: resolved.status, headers },
  );
}
