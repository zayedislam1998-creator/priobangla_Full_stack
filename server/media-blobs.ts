import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { open, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Prisma } from './generated/prisma/client.ts';
import { getDatabase } from './database.ts';
import { MediaError } from './media-http.ts';
import { legacyMediaRoot, legacyStorePath } from './media-tree.ts';

type Tx = Prisma.TransactionClient;

export const BLOB_CHUNK_SIZE = 1024 * 1024; // 1 MB per PostgreSQL chunk row
const inFlightHydrations = new Map<string, Promise<boolean>>();

export async function hasAssetDbBlob(assetId: string, variantName = ''): Promise<boolean> {
  const row = await getDatabase().mediaBlobChunk.findFirst({
    where: { assetId, variantName },
    select: { id: true },
  });
  return Boolean(row);
}

export async function saveFileToDbBlobs(tx: Tx, assetId: string, filePath: string, variantName = '') {
  await tx.mediaBlobChunk.deleteMany({ where: { assetId, variantName } });
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.allocUnsafe(BLOB_CHUNK_SIZE);
    let chunkIndex = 0;
    let batch: Array<{
      id: string;
      assetId: string;
      variantName: string;
      chunkIndex: number;
      data: Uint8Array<ArrayBuffer>;
    }> = [];

    while (true) {
      const { bytesRead } = await handle.read(buffer, 0, BLOB_CHUNK_SIZE, null);
      if (bytesRead <= 0) break;
      const slice = Uint8Array.from(buffer.subarray(0, bytesRead));
      batch.push({
        id: randomUUID(),
        assetId,
        variantName,
        chunkIndex: chunkIndex++,
        data: slice,
      });
      if (batch.length >= 4) {
        await tx.mediaBlobChunk.createMany({ data: batch });
        batch = [];
      }
    }
    if (batch.length) {
      await tx.mediaBlobChunk.createMany({ data: batch });
    }
  } finally {
    await handle.close();
  }
}

export async function deleteAssetVariantBlobs(tx: Tx, assetId: string) {
  await tx.mediaBlobChunk.deleteMany({ where: { assetId, variantName: { not: '' } } });
}

export async function saveFileToDraftChunks(tx: Tx, draftId: string, filePath: string) {
  const handle = await open(filePath, 'r');
  try {
    const buffer = Buffer.allocUnsafe(BLOB_CHUNK_SIZE);
    let chunkIndex = 0;
    let batch: Array<{
      id: string;
      draftId: string;
      chunkIndex: number;
      data: Uint8Array<ArrayBuffer>;
    }> = [];

    while (true) {
      const { bytesRead } = await handle.read(buffer, 0, BLOB_CHUNK_SIZE, null);
      if (bytesRead <= 0) break;
      batch.push({
        id: randomUUID(),
        draftId,
        chunkIndex: chunkIndex++,
        data: Uint8Array.from(buffer.subarray(0, bytesRead)),
      });
      if (batch.length >= 4) {
        await tx.mediaOptDraftChunk.createMany({ data: batch });
        batch = [];
      }
    }
    if (batch.length) {
      await tx.mediaOptDraftChunk.createMany({ data: batch });
    }
  } finally {
    await handle.close();
  }
}

export async function copyDraftChunksToAsset(tx: Tx, draftId: string, assetId: string) {
  await tx.mediaBlobChunk.deleteMany({ where: { assetId, variantName: '' } });
  let nextIndex = 0;
  while (true) {
    const batch = await tx.mediaOptDraftChunk.findMany({
      where: { draftId, chunkIndex: { gte: nextIndex } },
      orderBy: { chunkIndex: 'asc' },
      take: 4,
      select: { chunkIndex: true, data: true },
    });
    if (!batch.length) break;
    await tx.mediaBlobChunk.createMany({
      data: batch.map(row => ({
        id: randomUUID(),
        assetId,
        variantName: '',
        chunkIndex: row.chunkIndex,
        data: Uint8Array.from(row.data),
      })),
    });
    if (batch.length < 4) break;
    nextIndex = batch[batch.length - 1].chunkIndex + 1;
  }
}

export async function withDraftTempFile<T>(draftId: string, work: (tempPath: string) => Promise<T>): Promise<T> {
  const db = getDatabase();
  const tempPath = path.join(tmpdir(), `priobangla-draft-${randomUUID()}`);
  async function* iterateDraftChunks() {
    let nextIndex = 0;
    while (true) {
      const batch = await db.mediaOptDraftChunk.findMany({
        where: { draftId, chunkIndex: { gte: nextIndex } },
        orderBy: { chunkIndex: 'asc' },
        take: 4,
        select: { chunkIndex: true, data: true },
      });
      if (!batch.length) break;
      for (const row of batch) yield Uint8Array.from(row.data);
      if (batch.length < 4) break;
      nextIndex = batch[batch.length - 1].chunkIndex + 1;
    }
  }
  try {
    await pipeline(Readable.from(iterateDraftChunks()), createWriteStream(tempPath, { flags: 'wx' }));
    return await work(tempPath);
  } finally {
    await rm(tempPath, { force: true }).catch(() => {});
  }
}

/**
 * Ensures an asset's binary exists in PostgreSQL `MediaBlobChunk`.
 * If missing in PostgreSQL, checks only an existing external legacy directory (such as Hostinger's
 * site media path) to adopt pre-migration files into PostgreSQL without ever creating `.media-data`.
 */
export async function hydrateLegacyAssetIfPresent(
  assetId: string,
  storageKey: string,
  variantName = '',
): Promise<boolean> {
  if (await hasAssetDbBlob(assetId, variantName)) return true;

  const root = legacyMediaRoot();
  if (!root) return false;

  const lockKey = `${assetId}:${variantName}:${storageKey}`;
  const active = inFlightHydrations.get(lockKey);
  if (active) return active;

  const task = (async () => {
    try {
      const legacyPath = legacyStorePath(root, storageKey);
      const info = await stat(legacyPath).catch(() => null);
      if (!info?.isFile() || info.nlink !== 1 || info.size < 1) return false;
      if (await hasAssetDbBlob(assetId, variantName)) return true;
      await getDatabase().$transaction(
        tx => saveFileToDbBlobs(tx, assetId, legacyPath, variantName),
        { timeout: 60000 },
      );
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    inFlightHydrations.delete(lockKey);
  });

  inFlightHydrations.set(lockKey, task);
  return task;
}

export type ByteRangeResolution =
  | { status: 200 | 206; start: number; end: number }
  | { status: 416 };

export function resolveByteRange(totalSize: number, rangeHeader: string | null): ByteRangeResolution {
  if (!rangeHeader) {
    return { status: 200, start: 0, end: Math.max(0, totalSize - 1) };
  }
  if (totalSize <= 0) return { status: 416 };
  const match = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) return { status: 416 };

  let start = 0;
  let end = totalSize - 1;
  if (match[1]) {
    start = Number(match[1]);
    if (match[2]) end = Math.min(Number(match[2]), end);
  } else {
    const suffixLength = Number(match[2]);
    if (suffixLength <= 0) return { status: 416 };
    start = Math.max(0, totalSize - suffixLength);
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= totalSize || end < start) {
    return { status: 416 };
  }
  return { status: 206, start, end };
}

export async function* iterateAssetChunks(assetId: string, variantName = ''): AsyncGenerator<Uint8Array> {
  const db = getDatabase();
  let nextIndex = 0;
  while (true) {
    const batch = await db.mediaBlobChunk.findMany({
      where: { assetId, variantName, chunkIndex: { gte: nextIndex } },
      orderBy: { chunkIndex: 'asc' },
      take: 4,
      select: { chunkIndex: true, data: true },
    });
    if (!batch.length) break;
    for (const row of batch) {
      yield Uint8Array.from(row.data);
    }
    if (batch.length < 4) break;
    nextIndex = batch[batch.length - 1].chunkIndex + 1;
  }
}

export interface BlobChunkRow {
  chunkIndex: number;
  data: Uint8Array;
}

export async function readChunkBatch(
  assetId: string,
  firstChunk: number,
  lastChunk: number,
  variantName = '',
  take = 8,
): Promise<BlobChunkRow[]> {
  if (lastChunk < firstChunk) return [];
  const rows = await getDatabase().mediaBlobChunk.findMany({
    where: {
      assetId,
      variantName,
      chunkIndex: { gte: firstChunk, lte: Math.min(lastChunk, firstChunk + take - 1) },
    },
    orderBy: { chunkIndex: 'asc' },
    select: { chunkIndex: true, data: true },
  });
  return rows.map(row => ({ chunkIndex: row.chunkIndex, data: Uint8Array.from(row.data) }));
}

export function streamAssetFromDb(
  assetId: string,
  totalSize: number,
  start: number,
  end: number,
  variantName = '',
  initialBatch?: BlobChunkRow[],
): ReadableStream<Uint8Array> {
  if (totalSize <= 0 || end < start) {
    return new ReadableStream<Uint8Array>({
      start(controller) {
        controller.close();
      },
    });
  }

  const db = getDatabase();
  const firstChunk = Math.floor(start / BLOB_CHUNK_SIZE);
  const lastChunk = Math.floor(end / BLOB_CHUNK_SIZE);

  async function* generateSlices() {
    let cursor = firstChunk;
    let firstPass = true;
    while (cursor <= lastChunk) {
      const batch = firstPass && initialBatch
        ? initialBatch
        : await db.mediaBlobChunk.findMany({
            where: {
              assetId,
              variantName,
              chunkIndex: { gte: cursor, lte: lastChunk },
            },
            orderBy: { chunkIndex: 'asc' },
            take: 8,
            select: { chunkIndex: true, data: true },
          });
      firstPass = false;
      if (!batch.length) break;
      for (const row of batch) {
        const chunkStartOffset = row.chunkIndex * BLOB_CHUNK_SIZE;
        const sliceFrom = row.chunkIndex === firstChunk ? Math.max(0, start - chunkStartOffset) : 0;
        const sliceTo = row.chunkIndex === lastChunk
          ? Math.min(row.data.byteLength, end - chunkStartOffset + 1)
          : row.data.byteLength;
        if (sliceTo > sliceFrom) {
          yield Uint8Array.from(row.data.subarray(sliceFrom, sliceTo));
        }
      }
      const lastFetchedIndex = batch[batch.length - 1].chunkIndex;
      if (lastFetchedIndex >= lastChunk || batch.length < 8) break;
      cursor = lastFetchedIndex + 1;
    }
  }

  return Readable.toWeb(Readable.from(generateSlices())) as ReadableStream<Uint8Array>;
}

/**
 * Materializes an asset from PostgreSQL into an OS temporary file (`os.tmpdir()`) strictly for the
 * duration of a Sharp transformation (optimize/crop/edit), cleaning up immediately afterwards.
 */
export async function withAssetTempFile<T>(
  asset: { id: string; storageKey: string },
  work: (tempPath: string) => Promise<T>,
  variantName = '',
): Promise<T> {
  const ready = await hydrateLegacyAssetIfPresent(asset.id, asset.storageKey, variantName);
  if (!ready) {
    throw new MediaError(404, 'File binary is unavailable in PostgreSQL. Run Sync storage on the host that holds it.');
  }
  const tempPath = path.join(tmpdir(), `priobangla-asset-${randomUUID()}`);
  try {
    await pipeline(Readable.from(iterateAssetChunks(asset.id, variantName)), createWriteStream(tempPath, { flags: 'wx' }));
    return await work(tempPath);
  } finally {
    await rm(tempPath, { force: true }).catch(() => {});
  }
}
