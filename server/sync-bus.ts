import type pg from 'pg';
import { getDatabase, getDatabasePool } from './database.ts';
import type { Prisma, PrismaClient } from './generated/prisma/client.ts';
import { localPermissionsForAccount, readLocalUser } from './local-auth.ts';

export const SYNC_CHANNEL = 'prio_sync';

export const PUBLIC_SYNC_SCOPES = new Set([
  'public_media',
  'cms:site',
  'cms:layout',
  'cms:sections',
  'cms:display',
  'cms:post-gadget',
  'cms:project-gadget',
  'cms:content-gadget',
  'cms:event-gadget',
  'cms:visual',
  'posts',
  'projects',
  'events',
]);

export interface SyncRevisionUpdate {
  scope: string;
  revision: number;
}

type DbExecutor = PrismaClient | Prisma.TransactionClient;

interface SyncSubscriber {
  id: string;
  actorId: string | null;
  req: Request;
  allowedScopes: Set<string>;
  ready: boolean;
  buffer: SyncRevisionUpdate[];
  deliver: (updates: SyncRevisionUpdate[]) => void;
  close: () => void;
}

interface SyncBusState {
  subscribers: Map<string, SyncSubscriber>;
  listenerClient: pg.PoolClient | null;
  listenerReady: Promise<void> | null;
}

const globalForSync = globalThis as typeof globalThis & { __prioSyncBus?: SyncBusState };

function getSyncState(): SyncBusState {
  if (!globalForSync.__prioSyncBus) {
    globalForSync.__prioSyncBus = {
      subscribers: new Map(),
      listenerClient: null,
      listenerReady: null,
    };
  }
  return globalForSync.__prioSyncBus;
}

export async function bumpRevisions(db: DbExecutor, rawScopes: string[]): Promise<Record<string, number>> {
  const scopes = [...new Set(rawScopes.map(s => s.trim()).filter(Boolean))].sort();
  if (!scopes.length) return {};

  const updates: SyncRevisionUpdate[] = [];
  const result: Record<string, number> = {};
  for (const scope of scopes) {
    const rows = await db.$queryRaw<Array<{ revision: bigint }>>`
      INSERT INTO "SyncRevision" ("scope", "revision", "updatedAt")
      VALUES (${scope}, 1, CURRENT_TIMESTAMP)
      ON CONFLICT ("scope")
      DO UPDATE SET "revision" = "SyncRevision"."revision" + 1, "updatedAt" = CURRENT_TIMESTAMP
      RETURNING "revision"
    `;
    const revision = Number(rows[0]?.revision ?? 1n);
    updates.push({ scope, revision });
    result[scope] = revision;
  }

  await db.$executeRaw`SELECT pg_notify(${SYNC_CHANNEL}, ${JSON.stringify({ updates })})`;
  return result;
}

export async function readRevisionSnapshot(scopes: Iterable<string>): Promise<Record<string, number>> {
  const list = [...new Set([...scopes].filter(Boolean))];
  if (!list.length) return {};
  const rows = await getDatabase().syncRevision.findMany({
    where: { scope: { in: list } },
    select: { scope: true, revision: true },
  });
  const revisions: Record<string, number> = {};
  for (const scope of list) revisions[scope] = 0;
  for (const row of rows) {
    revisions[row.scope] = Number(row.revision);
  }
  return revisions;
}

function dropAllSubscribersAndListener(destroyClient = true) {
  const state = getSyncState();
  const currentSubs = [...state.subscribers.values()];
  state.subscribers.clear();
  const client = state.listenerClient;
  state.listenerClient = null;
  state.listenerReady = null;
  if (client) {
    client.removeAllListeners('notification');
    client.removeAllListeners('error');
    client.removeAllListeners('end');
    try {
      client.release(destroyClient);
    } catch {
      // Ignore already-released pool clients.
    }
  }
  for (const sub of currentSubs) {
    try {
      sub.close();
    } catch {
      // Ignore closed stream errors.
    }
  }
}

async function releaseListenerIfIdle() {
  const state = getSyncState();
  if (state.subscribers.size > 0) return;
  const client = state.listenerClient;
  state.listenerClient = null;
  state.listenerReady = null;
  if (!client) return;
  client.removeAllListeners('notification');
  client.removeAllListeners('error');
  client.removeAllListeners('end');
  try {
    await client.query(`UNLISTEN ${SYNC_CHANNEL}`).catch(() => {});
    client.release();
  } catch {
    try {
      client.release(true);
    } catch {
      // Ignore already-released client.
    }
  }
}

async function ensureListener(): Promise<void> {
  const state = getSyncState();
  if (state.listenerClient && state.listenerReady) {
    return state.listenerReady;
  }
  const startup = (async () => {
    const pool = getDatabasePool();
    const client = await pool.connect();
    if (state.subscribers.size === 0) {
      client.release();
      return;
    }
    state.listenerClient = client;

    client.on('notification', msg => {
      if (msg.channel !== SYNC_CHANNEL || !msg.payload) return;
      let parsed: { updates?: SyncRevisionUpdate[] };
      try {
        parsed = JSON.parse(msg.payload) as { updates?: SyncRevisionUpdate[] };
      } catch {
        return;
      }
      const updates = Array.isArray(parsed?.updates) ? parsed.updates : [];
      if (!updates.length) return;

      for (const sub of [...state.subscribers.values()]) {
        const matched = updates.filter(u => sub.allowedScopes.has(u.scope));
        if (!matched.length) continue;
        if (!sub.ready) {
          sub.buffer.push(...matched);
          if (sub.buffer.length > 500) sub.close();
        } else {
          void deliverAuthorized(sub, matched);
        }
      }
    });

    client.on('error', () => {
      dropAllSubscribersAndListener(true);
    });
    client.on('end', () => {
      dropAllSubscribersAndListener(true);
    });

    await client.query(`LISTEN ${SYNC_CHANNEL}`);
  })().catch(err => {
    dropAllSubscribersAndListener(true);
    throw err;
  });

  state.listenerReady = startup;
  return startup;
}

async function deliverAuthorized(sub: SyncSubscriber, updates: SyncRevisionUpdate[]) {
  const hasProtected = updates.some(u => !PUBLIC_SYNC_SCOPES.has(u.scope));
  if (hasProtected) {
    const actor = await readLocalUser(sub.req).catch(() => null);
    if (!actor || actor.id !== sub.actorId) {
      sub.close();
      return;
    }
  }
  sub.deliver(updates);
}

async function resolveAllowedScopes(req: Request): Promise<{ actorId: string | null; scopes: Set<string> }> {
  const scopes = new Set(PUBLIC_SYNC_SCOPES);
  const actor = await readLocalUser(req).catch(() => null);
  if (!actor) return { actorId: null, scopes };

  scopes.add(`ticket:user:${actor.id}`);
  scopes.add(`dm:user:${actor.id}`);

  if (actor.role !== 'Member') {
    const perms = await localPermissionsForAccount(actor.id, actor.role).catch(() => new Set<string>());
    if (['content', 'posts', 'builder', 'pageSections'].some(area => perms.has(area))) {
      scopes.add('files');
      scopes.add('folders');
      scopes.add('albums');
    }
    if (perms.has('dashboard')) {
      scopes.add('tickets:staff');
    }
  }
  return { actorId: actor.id, scopes };
}

export async function handleSyncStream(req: Request): Promise<Response> {
  if (req.method !== 'GET') {
    return new Response('Method not allowed', { status: 405 });
  }

  const { actorId, scopes } = await resolveAllowedScopes(req);
  const encoder = new TextEncoder();
  const subId = crypto.randomUUID();
  const state = getSyncState();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const cleanup = () => {
        if (closed) return;
        closed = true;
        state.subscribers.delete(subId);
        req.signal.removeEventListener('abort', cleanup);
        try {
          controller.close();
        } catch {
          // Stream may already be closed.
        }
        void releaseListenerIfIdle();
      };

      const sendEvent = (event: string, data: unknown) => {
        if (closed) return;
        if (controller.desiredSize !== null && controller.desiredSize < -100) {
          cleanup();
          return;
        }
        try {
          controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
        } catch {
          cleanup();
        }
      };

      const subscriber: SyncSubscriber = {
        id: subId,
        actorId,
        req,
        allowedScopes: scopes,
        ready: false,
        buffer: [],
        deliver: updates => {
          sendEvent('change', { updates });
        },
        close: cleanup,
      };

      req.signal.addEventListener('abort', cleanup, { once: true });
      if (req.signal.aborted) {
        cleanup();
        return;
      }

      // Register subscriber before starting LISTEN and reading initial snapshot so zero events are lost.
      state.subscribers.set(subId, subscriber);

      try {
        await ensureListener();
        if (closed) return;
        const snapshot = await readRevisionSnapshot(scopes);
        if (closed) return;

        sendEvent('snapshot', { revisions: snapshot });
        subscriber.ready = true;

        if (subscriber.buffer.length) {
          const missed = subscriber.buffer.filter(u => u.revision > (snapshot[u.scope] ?? 0));
          subscriber.buffer = [];
          if (missed.length) {
            await deliverAuthorized(subscriber, missed);
          }
        }
      } catch {
        cleanup();
      }
    },
    cancel() {
      const sub = state.subscribers.get(subId);
      sub?.close();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
      Connection: 'keep-alive',
    },
  });
}
