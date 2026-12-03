import { createHash } from 'node:crypto';
import { MediaError } from './media-http.ts';

const windows = new Map<string, { expiresAt: number; count: number }>();

export function rateLimit(key: string, maximum: number, durationMs: number) {
  const now = Date.now();
  let window = windows.get(key);
  if (!window || window.expiresAt <= now) {
    window = { expiresAt: now + durationMs, count: 0 };
    windows.set(key, window);
  }
  if (++window.count > maximum) throw new MediaError(429, 'Too many requests. Please try again later.');
  if (windows.size > 5000) {
    for (const [entry, value] of windows) if (value.expiresAt <= now) windows.delete(entry);
  }
}

export function requesterKey(request: Request) {
  const address = request.headers.get('x-real-ip')
    || request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || 'unknown';
  return createHash('sha256').update(address).digest('hex');
}