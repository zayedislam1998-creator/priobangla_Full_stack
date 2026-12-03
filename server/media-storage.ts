import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { copyFile, mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileTypeFromFile } from 'file-type';
import sharp, { type Sharp } from 'sharp';
import type { ImageEditOptions, MediaPolicy, OptimizeFormat, OptimizeOptions, OptimizePreviewItem } from '../domain/media';
import { getDatabase } from './database.ts';
import { MediaError } from './media-http.ts';

export const uploadLimit = 150 * 1024 * 1024;
export const importLimit = 20 * 1024 * 1024;
const images = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);
const videos = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const documents = new Set(['application/pdf', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/mp4', 'application/zip']);
// Avoid retaining file handles that block rename and deletion on Windows.
sharp.cache({ files: 0 });
const sharpOptions = { limitInputPixels: 100_000_000 } as const;
let activeUploads = 0;

export async function getMediaPolicy(): Promise<MediaPolicy> {
  try {
    const row = await getDatabase().siteSetting.findUnique({ where: { key: 'admin' }, select: { value: true } });
    const value = (row?.value && typeof row.value === 'object' && !Array.isArray(row.value)) ? row.value as Record<string, unknown> : {};
    const maxFileSizeMb = Number.isInteger(Number(value.mediaMaxFileSizeMb)) && Number(value.mediaMaxFileSizeMb) >= 0
      ? Number(value.mediaMaxFileSizeMb) : 0;
    const chunkSizeMb = Number.isInteger(Number(value.mediaChunkSizeMb)) && Number(value.mediaChunkSizeMb) >= 1 && Number(value.mediaChunkSizeMb) <= 50
      ? Number(value.mediaChunkSizeMb) : 8;
    const defaultOptimizeQuality = Number.isInteger(Number(value.mediaDefaultOptimizeQuality)) && Number(value.mediaDefaultOptimizeQuality) >= 10 && Number(value.mediaDefaultOptimizeQuality) <= 100
      ? Number(value.mediaDefaultOptimizeQuality) : 82;
    return { maxFileSizeMb, chunkSizeMb, defaultOptimizeQuality };
  } catch {
    return { maxFileSizeMb: 0, chunkSizeMb: 8, defaultOptimizeQuality: 82 };
  }
}

export function storageRoot() {
  const configured = process.env.MEDIA_STORAGE_DIR;
  if (!configured && process.env.NODE_ENV === 'production') {
    throw new Error('MEDIA_STORAGE_DIR must point to a persistent directory outside the application.');
  }
  const root = path.resolve(configured || '.media-data');
  if (configured) {
    const relative = path.relative(process.cwd(), root);
    const outsideApplication = path.isAbsolute(relative) || relative === '..' || relative.startsWith('..' + path.sep);
    if (!path.isAbsolute(configured) || !outsideApplication) {
      throw new Error('MEDIA_STORAGE_DIR must be an absolute directory outside the application.');
    }
  }
  return root;
}

export function storePath(key: string) {
  if (!/^[0-9a-f-]{36}\/(original|w320\.webp|w640\.webp|w1280\.webp)$/.test(key)) {
    throw new Error('Invalid storage key.');
  }
  return path.join(storageRoot(), key);
}

function chunkSessionDir(uploadId: string) {
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(uploadId)) {
    throw new MediaError(400, 'Invalid upload session ID.');
  }
  return path.join(storageRoot(), '.uploads', uploadId.toLowerCase());
}

export function cleanFilename(name: string) {
  const clean = name.split(/[\\/]/).at(-1)?.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 240);
  return clean && clean !== '.' && clean !== '..' ? clean : 'untitled';
}

async function moveFileSafely(from: string, to: string) {
  await mkdir(path.dirname(to), { recursive: true });
  try {
    await rename(from, to);
  } catch {
    await copyFile(from, to);
    await rm(from, { force: true }).catch(() => {});
  }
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

async function ingestStoredFile(params: {
  sourcePath: string;
  filename: string;
  folderId: string | null;
  ownerId: string;
  imageOnly?: boolean;
  bytes: number;
  digest: string;
}) {
  const { sourcePath, filename, folderId, ownerId, imageOnly = false, bytes, digest } = params;
  const detected = await fileTypeFromFile(sourcePath).catch(() => undefined);
  const mime = detected?.mime;
  if (!mime || (!images.has(mime) && (imageOnly || (!videos.has(mime) && !documents.has(mime))))) {
    throw new MediaError(415, 'Unsupported file. Use a common image, MP4, WebM, MOV, PDF, MP3, WAV, OGG, or ZIP.');
  }
  if (imageOnly) {
    const existing = await getDatabase().mediaAsset.findFirst({
      where: { folderId, checksum: digest, state: 'READY' }, include: { variants: true },
    });
    if (existing) return { asset: existing, duplicate: true };
  }

  const id = randomUUID();
  const storageKey = id + '/original';
  const original = storePath(storageKey);
  const directory = path.dirname(original);
  let saved = false;

  try {
    await mkdir(directory, { recursive: true });
    if (images.has(mime)) await validateImageFile(sourcePath);
    await moveFileSafely(sourcePath, original);

    const result = await getDatabase().$transaction(async tx => {
      if (folderId) {
        const folders = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "MediaFolder" WHERE id = ${folderId}::uuid AND "trashedAt" IS NULL FOR UPDATE`;
        if (!folders.length) throw new MediaError(404, 'Destination folder no longer exists.');
      }
      if (imageOnly) {
        const scope = (folderId ?? 'root') + ':' + digest;
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${scope}, 0))`;
        const existing = await tx.mediaAsset.findFirst({
          where: { folderId, checksum: digest, state: 'READY' }, include: { variants: true },
        });
        if (existing) return { asset: existing, duplicate: true };
      }
      const asset = await tx.mediaAsset.create({
        data: {
          id, storageKey, filename: cleanFilename(filename), folderId, ownerId,
          kind: images.has(mime) ? 'IMAGE' : videos.has(mime) ? 'VIDEO' : 'OTHER',
          contentType: mime, state: 'READY', checksum: digest, byteSize: BigInt(bytes),
        },
      });
      return {
        asset: await tx.mediaAsset.findUniqueOrThrow({ where: { id: asset.id }, include: { variants: true } }),
        duplicate: false,
      };
    });
    saved = !result.duplicate;
    return result;
  } finally {
    if (!saved) await rm(directory, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }).catch(() => {});
  }
}

export async function storeUpload(
  stream: Readable, filename: string, folderId: string | null, ownerId: string, imageOnly = false,
) {
  if (activeUploads >= 16) {
    if (imageOnly) stream.destroy();
    throw new MediaError(429, 'Too many simultaneous uploads. Retry shortly.');
  }
  activeUploads++;
  const tempDir = path.join(storageRoot(), '.tmp');
  const tempPath = path.join(tempDir, randomUUID());

  try {
    if (folderId && !await getDatabase().mediaFolder.findFirst({ where: { id: folderId, trashedAt: null }, select: { id: true } })) {
      throw new MediaError(404, 'Destination folder no longer exists.');
    }
    const policy = await getMediaPolicy();
    const limit = imageOnly
      ? importLimit
      : (policy.maxFileSizeMb > 0 ? policy.maxFileSizeMb * 1024 * 1024 : Number.POSITIVE_INFINITY);

    await mkdir(tempDir, { recursive: true });
    const checksum = createHash('sha256');
    let bytes = 0;
    // The generator keeps the incoming HTTP socket open long enough to report invalid uploads.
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

interface ChunkUploadMeta {
  id: string;
  ownerId: string;
  filename: string;
  folderId: string | null;
  totalBytes: number;
  createdAt: string;
}

export async function initChunkUpload(filename: string, folderId: string | null, totalBytes: number, ownerId: string) {
  if (!Number.isFinite(totalBytes) || totalBytes <= 0) throw new MediaError(400, 'Invalid file size.');
  if (folderId && !await getDatabase().mediaFolder.findFirst({ where: { id: folderId, trashedAt: null }, select: { id: true } })) {
    throw new MediaError(404, 'Destination folder no longer exists.');
  }
  const policy = await getMediaPolicy();
  const limitBytes = policy.maxFileSizeMb > 0 ? policy.maxFileSizeMb * 1024 * 1024 : Number.POSITIVE_INFINITY;
  if (totalBytes > limitBytes) {
    throw new MediaError(413, `File exceeds your configured limit of ${policy.maxFileSizeMb} MB.`);
  }
  const uploadId = randomUUID();
  const dir = chunkSessionDir(uploadId);
  await mkdir(dir, { recursive: true });
  const meta: ChunkUploadMeta = {
    id: uploadId,
    ownerId,
    filename: cleanFilename(filename),
    folderId,
    totalBytes,
    createdAt: new Date().toISOString(),
  };
  await writeFile(path.join(dir, 'meta.json'), JSON.stringify(meta), 'utf8');
  await writeFile(path.join(dir, 'data.part'), Buffer.alloc(0));
  return { uploadId, chunkSizeBytes: policy.chunkSizeMb * 1024 * 1024, maxFileSizeMb: policy.maxFileSizeMb };
}

async function readChunkMeta(uploadId: string, ownerId: string): Promise<{ dir: string; meta: ChunkUploadMeta; partPath: string }> {
  const dir = chunkSessionDir(uploadId);
  const raw = await readFile(path.join(dir, 'meta.json'), 'utf8').catch(() => null);
  if (!raw) throw new MediaError(404, 'Upload session was not found or expired.');
  const meta = JSON.parse(raw) as ChunkUploadMeta;
  if (meta.ownerId !== ownerId) throw new MediaError(403, 'Upload session does not belong to your account.');
  return { dir, meta, partPath: path.join(dir, 'data.part') };
}

export async function writeUploadChunk(uploadId: string, ownerId: string, offset: number, stream: Readable) {
  const { meta, partPath } = await readChunkMeta(uploadId, ownerId);
  const current = await stat(partPath).catch(() => null);
  if (!current) throw new MediaError(404, 'Upload buffer is missing.');
  if (offset !== current.size) {
    throw new MediaError(409, `Expected chunk offset ${current.size}, got ${offset}.`);
  }
  const policy = await getMediaPolicy();
  const limitBytes = policy.maxFileSizeMb > 0 ? policy.maxFileSizeMb * 1024 * 1024 : Number.POSITIVE_INFINITY;
  let received = current.size;
  async function* bounded() {
    for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
      received += chunk.length;
      if (received > meta.totalBytes || received > limitBytes) {
        throw new MediaError(413, 'Uploaded data exceeds declared or configured file limit.');
      }
      yield chunk;
    }
  }
  await pipeline(bounded(), createWriteStream(partPath, { flags: 'a' }));
  return { received };
}

export async function completeChunkUpload(uploadId: string, ownerId: string) {
  const { dir, meta, partPath } = await readChunkMeta(uploadId, ownerId);
  try {
    const info = await stat(partPath).catch(() => null);
    if (!info || info.size !== meta.totalBytes) {
      throw new MediaError(409, 'Upload is incomplete.');
    }
    const digest = await hashFile(partPath);
    return await ingestStoredFile({
      sourcePath: partPath,
      filename: meta.filename,
      folderId: meta.folderId,
      ownerId,
      imageOnly: false,
      bytes: info.size,
      digest,
    });
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }).catch(() => {});
  }
}

export async function cancelChunkUpload(uploadId: string, ownerId: string) {
  const { dir } = await readChunkMeta(uploadId, ownerId);
  await rm(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }).catch(() => {});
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

export async function previewOptimizeAsset(
  asset: { id: string; filename: string; storageKey: string; contentType: string; byteSize: bigint },
  options: OptimizeOptions,
): Promise<OptimizePreviewItem> {
  const originalPath = storePath(asset.storageKey);
  const metadata = await sharp(originalPath, sharpOptions).metadata();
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
}

async function replaceAssetInPlace(
  assetId: string,
  stagedDir: string,
  stagedOriginal: string,
  nextFilename: string,
  nextMime: string,
  bytes: number,
  digest: string,
) {
  const directory = path.join(storageRoot(), assetId);
  const backupDir = directory + '.replacing-' + randomUUID();
  let dbCommitted = false;

  const updated = await getDatabase().$transaction(async tx => {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "MediaAsset" WHERE id = ${assetId}::uuid FOR UPDATE`;
    if (!rows.length) throw new MediaError(404, 'File was not found.');
    await tx.mediaVariant.deleteMany({ where: { assetId } });
    const result = await tx.mediaAsset.update({
      where: { id: assetId },
      data: {
        filename: cleanFilename(nextFilename),
        contentType: nextMime,
        byteSize: BigInt(bytes),
        checksum: digest,
      },
      include: { variants: true },
    });
    dbCommitted = true;
    return result;
  });

  if (dbCommitted) {
    if (await stat(directory).catch(() => null)) await rename(directory, backupDir);
    try {
      await rename(stagedDir, directory);
      await rm(backupDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }).catch(() => {});
    } catch (error) {
      if (await stat(backupDir).catch(() => null) && !await stat(directory).catch(() => null)) {
        await rename(backupDir, directory).catch(() => {});
      }
      throw error;
    }
  }
  return updated;
}

export async function applyOptimizeAsset(
  asset: { id: string; filename: string; storageKey: string; contentType: string; byteSize: bigint; folderId: string | null },
  ownerId: string,
  options: OptimizeOptions,
  mode: 'replace' | 'copy',
) {
  const originalPath = storePath(asset.storageKey);
  const { pipeline: encoded, targetMime } = buildOptimizePipeline(originalPath, asset.contentType, options);
  const nextName = replaceExtension(asset.filename, targetMime, asset.contentType);

  if (mode === 'replace') {
    const stagedDir = path.join(storageRoot(), '.tmp', 'opt-' + randomUUID());
    const stagedOriginal = path.join(stagedDir, 'original');
    await mkdir(stagedDir, { recursive: true });
    try {
      const info = await encoded.toFile(stagedOriginal);
      const digest = await hashFile(stagedOriginal);
      return await replaceAssetInPlace(asset.id, stagedDir, stagedOriginal, nextName, targetMime, info.size, digest);
    } catch (error) {
      await rm(stagedDir, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  }

  const copyName = nextName.replace(/(\.[^.]+)$/, '-optimized$1');
  const tempPath = path.join(storageRoot(), '.tmp', randomUUID());
  await mkdir(path.dirname(tempPath), { recursive: true });
  try {
    const info = await encoded.toFile(tempPath);
    const digest = await hashFile(tempPath);
    const created = await ingestStoredFile({
      sourcePath: tempPath,
      filename: copyName,
      folderId: asset.folderId,
      ownerId,
      imageOnly: false,
      bytes: info.size,
      digest,
    });
    return created.asset;
  } finally {
    await rm(tempPath, { force: true }).catch(() => {});
  }
}

export async function editImageAdvanced(
  asset: { id: string; storageKey: string; filename: string; contentType: string; folderId: string | null },
  ownerId: string,
  options: ImageEditOptions,
) {
  const originalPath = storePath(asset.storageKey);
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

  if (mode === 'replace') {
    const nextName = replaceExtension(asset.filename, targetMime, asset.contentType);
    const stagedDir = path.join(storageRoot(), '.tmp', 'edit-' + randomUUID());
    const stagedOriginal = path.join(stagedDir, 'original');
    await mkdir(stagedDir, { recursive: true });
    try {
      const info = await encoded.toFile(stagedOriginal);
      const digest = await hashFile(stagedOriginal);
      return await replaceAssetInPlace(asset.id, stagedDir, stagedOriginal, nextName, targetMime, info.size, digest);
    } catch (error) {
      await rm(stagedDir, { recursive: true, force: true }).catch(() => {});
      throw error;
    }
  }

  const baseName = replaceExtension(asset.filename, targetMime, asset.contentType);
  const editedName = baseName.replace(/(\.[^.]+)$/, '-edited$1');
  const tempPath = path.join(storageRoot(), '.tmp', randomUUID());
  await mkdir(path.dirname(tempPath), { recursive: true });
  try {
    const info = await encoded.toFile(tempPath);
    const digest = await hashFile(tempPath);
    const created = await ingestStoredFile({
      sourcePath: tempPath,
      filename: editedName,
      folderId: asset.folderId,
      ownerId,
      imageOnly: false,
      bytes: info.size,
      digest,
    });
    return created.asset;
  } finally {
    await rm(tempPath, { force: true }).catch(() => {});
  }
}

export async function makeImageCopy(key: string, name: string, folderId: string | null, ownerId: string, turn: number, square: boolean) {
  const input = sharp(storePath(key), sharpOptions).autoOrient().rotate(turn);
  if (square) {
    const { width, height } = await input.metadata();
    const side = Math.min(width ?? 0, height ?? 0, 1280);
    if (side < 1) throw new MediaError(422, 'Image dimensions are unavailable.');
    input.resize({ width: side, height: side, fit: 'cover' });
  }
  return storeUpload(input.webp({ quality: 90 }), name.replace(/\.[^.]+$/, '') + '-edited.webp', folderId, ownerId);
}

export async function stageAssetDeletion(storageKey: string) {
  const directory = path.dirname(storePath(storageKey));
  const quarantine = directory + '.deleting';
  if (await stat(directory).catch(() => null)) await rename(directory, quarantine);
  return {
    async undo() { if (await stat(quarantine).catch(() => null)) await rename(quarantine, directory); },
    async commit() { await rm(quarantine, { recursive: true, force: true, maxRetries: 4, retryDelay: 100 }); },
  };
}

export async function streamFile(req: Request, asset: { storageKey: string; contentType: string }, filename: string, download: boolean): Promise<Response> {
  const file = storePath(asset.storageKey);
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) throw new MediaError(404, 'File is unavailable.');
  const size = info.size;
  const headers: Record<string, string> = {
    'Content-Type': asset.contentType, 'Content-Length': String(size), 'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': (download || asset.contentType === 'application/pdf' || asset.contentType === 'application/zip' ? 'attachment' : 'inline')
      + "; filename*=UTF-8''" + encodeURIComponent(filename.replace(/[!'()*]/g, '_')),
  };
  const rangeHeader = req.headers.get('range');
  const range = rangeHeader?.match(/^bytes=(\d*)-(\d*)$/);
  let start = 0, end = size - 1;
  if (rangeHeader) {
    if (range && (range[1] || range[2])) {
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      end = range[1] && range[2] ? Math.min(Number(range[2]), end) : end;
    }
    if (!range || (!range[1] && !range[2]) || start >= size || end < start) {
      return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
    }
    headers['Content-Length'] = String(end - start + 1);
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
  }
  if (req.method === 'HEAD') return new Response(null, { status: range ? 206 : 200, headers });
  const stream = createReadStream(file, { start, end });
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status: range ? 206 : 200, headers });
}
