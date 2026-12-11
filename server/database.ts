import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { requireDatabaseUrl } from './database-env.ts';
import { PrismaClient } from './generated/prisma/client.ts';

const { Pool } = pg;

interface DatabaseHandle {
  client: PrismaClient;
  pool: pg.Pool;
  url: string;
}

const globalForDb = globalThis as typeof globalThis & { __prioDb?: DatabaseHandle };
let handle: DatabaseHandle | undefined = globalForDb.__prioDb;

function ensureHandle(): DatabaseHandle {
  const url = requireDatabaseUrl();
  if (handle && handle.url === url) return handle;
  if (handle) {
    void handle.client.$disconnect().catch(() => {});
    void handle.pool.end().catch(() => {});
    handle = undefined;
    globalForDb.__prioDb = undefined;
  }

  const pool = new Pool({
    connectionString: url,
    max: 10,
    connectionTimeoutMillis: 5_000,
  });
  pool.on('error', err => {
    console.error('PostgreSQL pool error', err?.name || 'Error');
  });

  const adapter = new PrismaPg(pool);
  const client = new PrismaClient({ adapter });
  handle = { client, pool, url };
  if (process.env.NODE_ENV !== 'production') globalForDb.__prioDb = handle;
  return handle;
}

export function getDatabase(): PrismaClient {
  return ensureHandle().client;
}

export function getDatabasePool(): pg.Pool {
  return ensureHandle().pool;
}

export async function resetDatabase(): Promise<void> {
  const active = handle ?? globalForDb.__prioDb;
  handle = undefined;
  globalForDb.__prioDb = undefined;
  if (!active) return;
  await active.client.$disconnect().catch(() => {});
  await active.pool.end().catch(() => {});
}
