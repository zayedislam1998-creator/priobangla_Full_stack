import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.ts';
import { databaseUrls } from './database-env.ts';

const globalForDb = globalThis as typeof globalThis & { __prioDb?: PrismaClient };
let client: PrismaClient | undefined = globalForDb.__prioDb;

export function getDatabase() {
  if (client && typeof (client as unknown as { mediaBlobChunk?: unknown }).mediaBlobChunk !== 'object') {
    void client.$disconnect().catch(() => {});
    client = undefined;
    globalForDb.__prioDb = undefined;
  }
  if (client) return client;

  const { url } = databaseUrls();
  if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be configured for the production runtime.');
  }
  if (!url) throw new Error('PostgreSQL connection is not configured.');

  const adapter = new PrismaPg({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 5_000,
  });
  client = new PrismaClient({ adapter });
  if (process.env.NODE_ENV !== 'production') globalForDb.__prioDb = client;
  return client;
}
