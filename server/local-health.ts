import { getDatabase } from './database.ts';
import { json } from './media-http.ts';

export async function handleHealth(request: Request) {
  if (request.method !== 'GET') return json(405, { status: 'unavailable' });
  try {
    await getDatabase().$queryRaw`SELECT 1`;
    return json(200, { status: 'ok' });
  } catch (error) {
    console.error('Health check failed', (error as Error)?.name);
    return json(503, { status: 'unavailable' });
  }
}