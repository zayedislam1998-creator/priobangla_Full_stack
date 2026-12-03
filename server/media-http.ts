import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';

export class MediaError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(status: number, data: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

export async function body(req: Request, maximum = 64 * 1024): Promise<Record<string, unknown>> {
  if (!req.headers.get('content-type')?.startsWith('application/json')) throw new MediaError(415, 'Expected JSON.');
  const chunks: Buffer[] = [];
  let size = 0;
  const reader = req.body?.getReader();
  if (!reader) throw new MediaError(400, 'Invalid JSON.');
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) {
        await reader.cancel();
        throw new MediaError(413, 'Request is too large.');
      }
      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value;
  } catch {
    throw new MediaError(400, 'Invalid JSON.');
  }
}

export function requestStream(req: Request) {
  return req.body ? Readable.fromWeb(req.body as unknown as NodeReadableStream<Uint8Array>) : Readable.from([]);
}

export function id(value: unknown) {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    throw new MediaError(400, 'Invalid ID.');
  }
  return value.toLowerCase();
}

export function optionalId(value: unknown) {
  return value === null || value === undefined || value === '' ? null : id(value);
}

export function text(value: unknown, limit: number, label: string, required = true) {
  if (typeof value !== 'string' || value.trim().length > limit || (required && !value.trim()) || /[\u0000-\u001F\u007F]/.test(value)) {
    throw new MediaError(400, 'Invalid ' + label + '.');
  }
  return value.trim();
}

export function pageSize(url: URL, max = 100) {
  const value = Number(url.searchParams.get('limit') ?? 40);
  return Number.isInteger(value) ? Math.max(1, Math.min(max, value)) : 40;
}

export function page<T extends { id: string }>(items: T[], limit: number) {
  return { items: items.slice(0, limit), hasMore: items.length > limit, cursor: items.length > limit ? items[limit - 1].id : null };
}
