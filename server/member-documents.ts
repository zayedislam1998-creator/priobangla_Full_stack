import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileTypeFromFile } from 'file-type';
import { getDatabase } from './database.ts';
import { MediaError, json, requestStream } from './media-http.ts';
import { cleanFilename, storageRoot } from './media-storage.ts';
import { writableStorageRoot } from './media-tree.ts';

const accepted = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const limit = 20 * 1024 * 1024;
let active = 0;
const root = () => resolve(storageRoot(), 'member-documents');

export async function uploadMemberDocument(req: Request, accountId: string, filename: string) {
  if (active >= 2) throw new MediaError(429, 'Uploads are busy. Try again soon.');
  if (Number(req.headers.get('content-length')) > limit) throw new MediaError(413, 'Documents may be up to 20 MB.');
  const id = randomUUID();
  const path = resolve(writableStorageRoot(), 'member-documents', id);
  const stream = requestStream(req);
  active++;
  let saved = false;
  let bytes = 0;
  try {
    await mkdir(dirname(path), { recursive: true });
    async function* bounded() {
      for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
        bytes += chunk.length;
        if (bytes > limit) throw new MediaError(413, 'Documents may be up to 20 MB.');
        yield chunk;
      }
    }
    const timeout = AbortSignal.timeout(120_000);
    const disconnect = () => stream.destroy(new Error('Document upload timed out.'));
    timeout.addEventListener('abort', disconnect, { once: true });
    req.signal.addEventListener('abort', disconnect, { once: true });
    if (req.signal.aborted) disconnect();
    try { await pipeline(bounded(), createWriteStream(path, { flags: 'wx' })); }
    finally {
      timeout.removeEventListener('abort', disconnect);
      req.signal.removeEventListener('abort', disconnect);
    }
    const mime = (await fileTypeFromFile(path).catch(() => undefined))?.mime;
    if (!mime || !accepted.has(mime)) throw new MediaError(415, 'Choose a PDF, JPEG or PNG document.');
    const row = await getDatabase().memberDocument.create({ data: { id, accountId, name: cleanFilename(filename), contentType: mime, byteSize: bytes } });
    saved = true;
    return documentRecord(row);
  } finally {
    active--;
    if (!saved) await rm(path, { force: true }).catch(() => {});
  }
}

export const documentRecord = (row: {id: string; name: string; byteSize: number; createdAt: Date}) => ({
  id: row.id, name: row.name, byteSize: row.byteSize, createdAt: row.createdAt, url: '/api/membership/documents/' + row.id,
});

export async function downloadMemberDocument(documentId: string, accountId: string, administrator: boolean): Promise<Response> {
  const row = await getDatabase().memberDocument.findFirst({ where: { id: documentId, ...(administrator ? {} : { accountId }) } });
  if (!row) return json(404, { error: 'Document was not found.' });
  const stream = createReadStream(resolve(root(), row.id));
  try { await new Promise<void>((resolve, reject) => { stream.once('open', () => resolve()); stream.once('error', reject); }); }
  catch { return json(404, { error: 'Document was not found.' }); }
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
    status: 200,
    headers: {
      'Content-Type': row.contentType, 'Content-Length': String(row.byteSize), 'Cache-Control': 'private, no-store',
      'Content-Disposition': 'attachment; filename*=UTF-8' + String.fromCharCode(39, 39) + encodeURIComponent(row.name.replace(/[!'()*]/g, '_')),
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
