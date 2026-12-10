import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { getDatabase } from './database.ts';
import { MediaError, json, requestStream } from './media-http.ts';
import { cleanFilename } from './media-storage.ts';
import { legacyMediaRoot } from './media-tree.ts';

const accepted = new Set(['application/pdf', 'image/jpeg', 'image/png']);
const limit = 20 * 1024 * 1024;
let active = 0;

export async function uploadMemberDocument(req: Request, accountId: string, filename: string) {
  if (active >= 2) throw new MediaError(429, 'Uploads are busy. Try again soon.');
  if (Number(req.headers.get('content-length')) > limit) throw new MediaError(413, 'Documents may be up to 20 MB.');
  const id = randomUUID();
  const stream = requestStream(req);
  active++;
  try {
    const chunks: Buffer[] = [];
    let bytes = 0;
    const timeout = AbortSignal.timeout(120_000);
    const disconnect = () => stream.destroy(new Error('Document upload timed out.'));
    timeout.addEventListener('abort', disconnect, { once: true });
    req.signal.addEventListener('abort', disconnect, { once: true });
    if (req.signal.aborted) disconnect();
    try {
      for await (const chunk of stream.iterator({ destroyOnReturn: false })) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        bytes += buf.byteLength;
        if (bytes > limit) throw new MediaError(413, 'Documents may be up to 20 MB.');
        chunks.push(buf);
      }
    } finally {
      timeout.removeEventListener('abort', disconnect);
      req.signal.removeEventListener('abort', disconnect);
    }
    const buffer = Buffer.concat(chunks, bytes);
    const mime = (await fileTypeFromBuffer(buffer).catch(() => undefined))?.mime;
    if (!mime || !accepted.has(mime)) throw new MediaError(415, 'Choose a PDF, JPEG or PNG document.');
    const data = Uint8Array.from(buffer);
    const row = await getDatabase().memberDocument.create({
      data: { id, accountId, name: cleanFilename(filename), contentType: mime, byteSize: bytes, data },
    });
    return documentRecord(row);
  } finally {
    active--;
  }
}

export const documentRecord = (row: { id: string; name: string; byteSize: number; createdAt: Date }) => ({
  id: row.id,
  name: row.name,
  byteSize: row.byteSize,
  createdAt: row.createdAt,
  url: '/api/membership/documents/' + row.id,
});

export async function downloadMemberDocument(documentId: string, accountId: string, administrator: boolean): Promise<Response> {
  const db = getDatabase();
  const row = await db.memberDocument.findFirst({ where: { id: documentId, ...(administrator ? {} : { accountId }) } });
  if (!row) return json(404, { error: 'Document was not found.' });
  const headers = {
    'Content-Type': row.contentType,
    'Content-Length': String(row.byteSize),
    'Cache-Control': 'private, no-store',
    'Content-Disposition': 'attachment; filename*=UTF-8' + String.fromCharCode(39, 39) + encodeURIComponent(row.name.replace(/[!'()*]/g, '_')),
    'X-Content-Type-Options': 'nosniff',
  };

  if (row.data) {
    return new Response(Uint8Array.from(row.data), { status: 200, headers });
  }

  const legacyRoot = legacyMediaRoot();
  if (legacyRoot) {
    const legacyData = await readFile(resolve(legacyRoot, 'member-documents', row.id)).catch(() => null);
    if (legacyData) {
      const bytes = Uint8Array.from(legacyData);
      void db.memberDocument.update({ where: { id: row.id }, data: { data: bytes } }).catch(() => {});
      return new Response(bytes, { status: 200, headers });
    }
  }

  return json(404, { error: 'Document was not found.' });
}
