import { localRequest } from './libraryApi';

export type CmsKind = 'site' | 'layout' | 'sections' | 'display' | 'post-gadget' | 'project-gadget' | 'content-gadget';
type Publication = 'publish' | 'draft' | 'unpublish';
const route = (kind: CmsKind, id?: string, manage?: boolean) => '/api/cms/' + kind + (id ? '/' + encodeURIComponent(id) : '') + (manage ? '?manage=1' : '');

const SYNC_CHANNEL = 'prio-cms-sync';
const SYNC_STORAGE_KEY = 'prio-cms-sync-event';
const kindSyncEvent: Record<CmsKind, string> = {
  site: 'prio-site-changed',
  layout: 'prio-layout-changed',
  sections: 'prio-page-sections-changed',
  display: 'prio-displays-changed',
  'post-gadget': 'prio-post-gadgets-changed',
  'project-gadget': 'prio-project-gadgets-changed',
  'content-gadget': 'prio-content-gadgets-changed',
};

const syncKeyEvents: Record<string, string[]> = {
  site: ['prio-site-changed'],
  layout: ['prio-layout-changed'],
  sections: ['prio-page-sections-changed'],
  display: ['prio-displays-changed'],
  'post-gadget': ['prio-post-gadgets-changed'],
  'project-gadget': ['prio-project-gadgets-changed'],
  'content-gadget': ['prio-content-gadgets-changed'],
  visual: ['prio-visual-changed'],
  post: ['prio-post-gadgets-changed', 'prio-posts-changed'],
  project: ['prio-projects-changed'],
  event: ['prio-events-changed'],
  'media-files': ['prio-library-remote-files'],
  'media-folders': ['prio-library-remote-folders'],
  'media-albums': ['prio-library-remote-albums'],
};

const REMOTE_SYNC_INTERVAL_MS = 5000;
let syncChannel: BroadcastChannel | null = null;
let syncListenerRegistered = false;
let lastSyncVersions: Record<string, string> | null = null;
let remoteSyncInFlight = false;
let lastSyncCheckAt = 0;
let remoteSyncTimer: number | undefined;

function dispatchLocalEvent(event: string) {
  if (typeof window === 'undefined' || !event) return;
  window.dispatchEvent(new Event(event));
}

async function fetchSyncVersions(): Promise<Record<string, string> | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  try {
    const response = await fetch('/api/cms/sync', { cache: 'no-store' });
    if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) return null;
    const payload = (await response.json()) as { versions?: Record<string, string> };
    return payload?.versions && typeof payload.versions === 'object' ? payload.versions : null;
  } catch {
    return null;
  }
}

async function checkRemoteSync(seedOnly = false) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.visibilityState !== 'visible' || remoteSyncInFlight) return;
  const now = Date.now();
  if (!seedOnly && now - lastSyncCheckAt < 1000) return;
  lastSyncCheckAt = now;
  remoteSyncInFlight = true;
  try {
    const nextVersions = await fetchSyncVersions();
    if (!nextVersions) return;
    if (!lastSyncVersions || seedOnly) {
      lastSyncVersions = nextVersions;
      return;
    }
    const eventsToFire = new Set<string>();
    const allKeys = new Set([...Object.keys(lastSyncVersions), ...Object.keys(nextVersions)]);
    for (const key of allKeys) {
      if ((lastSyncVersions[key] ?? '') !== (nextVersions[key] ?? '')) {
        for (const eventName of syncKeyEvents[key] ?? []) {
          eventsToFire.add(eventName);
        }
      }
    }
    lastSyncVersions = nextVersions;
    eventsToFire.forEach(dispatchLocalEvent);
  } finally {
    remoteSyncInFlight = false;
  }
}

async function refreshSyncBaselineKey(key?: string) {
  if (typeof window === 'undefined' || !lastSyncVersions) return;
  const nextVersions = await fetchSyncVersions();
  if (!nextVersions || !lastSyncVersions) return;
  if (key) {
    if (key in nextVersions) lastSyncVersions[key] = nextVersions[key];
    else delete lastSyncVersions[key];
  } else {
    lastSyncVersions = nextVersions;
  }
}

function updateRemoteSyncTimer() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.visibilityState === 'visible') {
    if (remoteSyncTimer === undefined) {
      remoteSyncTimer = window.setInterval(() => {
        void checkRemoteSync(false);
      }, REMOTE_SYNC_INTERVAL_MS);
    }
  } else if (remoteSyncTimer !== undefined) {
    window.clearInterval(remoteSyncTimer);
    remoteSyncTimer = undefined;
  }
}

function ensureSyncListener() {
  if (typeof window === 'undefined' || syncListenerRegistered) return;
  syncListenerRegistered = true;

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      syncChannel = new BroadcastChannel(SYNC_CHANNEL);
      syncChannel.addEventListener('message', message => {
        const eventName = typeof message.data?.event === 'string' ? message.data.event : '';
        if (eventName) {
          dispatchLocalEvent(eventName);
          void refreshSyncBaselineKey();
        }
      });
    } catch {
      syncChannel = null;
    }
  }

  window.addEventListener('storage', storageEvent => {
    if (storageEvent.key !== SYNC_STORAGE_KEY || !storageEvent.newValue) return;
    try {
      const parsed = JSON.parse(storageEvent.newValue) as { event?: string };
      if (typeof parsed.event === 'string' && parsed.event) {
        dispatchLocalEvent(parsed.event);
        void refreshSyncBaselineKey();
      }
    } catch {
      // Ignore malformed cross-tab sync payloads.
    }
  });

  if (typeof document !== 'undefined') {
    window.addEventListener('prio-library-change', event => {
      const area = (event as CustomEvent<string>).detail;
      const key = area === 'folders' ? 'media-folders' : area === 'albums' ? 'media-albums' : 'media-files';
      void refreshSyncBaselineKey(key);
    });
    document.addEventListener('visibilitychange', () => {
      updateRemoteSyncTimer();
      if (document.visibilityState === 'visible') {
        void checkRemoteSync(lastSyncVersions === null);
      }
    });
    window.addEventListener('focus', () => {
      void checkRemoteSync(lastSyncVersions === null);
    });
    window.setTimeout(() => {
      updateRemoteSyncTimer();
      void checkRemoteSync(true);
    }, 1200);
  }
}

function broadcastRemoteSync(event: string) {
  if (typeof window === 'undefined' || !event) return;
  ensureSyncListener();
  const payload = { event, at: Date.now(), nonce: Math.random().toString(36).slice(2, 8) };
  try {
    syncChannel?.postMessage(payload);
  } catch {
    // Fallback to storage event below.
  }
  try {
    window.localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/privacy restrictions.
  }
}

/** Notify both the current tab and any other open tabs/windows immediately. */
export function emitCmsSync(event: string) {
  dispatchLocalEvent(event);
  broadcastRemoteSync(event);
  void refreshSyncBaselineKey();
}

ensureSyncListener();

export const cmsApi = {
  list: <T>(kind: CmsKind, manage = false) => localRequest<T[]>(route(kind, undefined, manage)),
  get: <T>(kind: CmsKind, id: string, manage = false) => localRequest<T | null>(route(kind, id, manage)),
  async put<T>(kind: CmsKind, id: string, data: T, publication: Publication) {
    const result = await localRequest<T>(route(kind, id), 'PUT', { data, publication });
    broadcastRemoteSync(kindSyncEvent[kind]);
    void refreshSyncBaselineKey(kind);
    return result;
  },
  async remove(kind: CmsKind, id: string) {
    const result = await localRequest<null>(route(kind, id), 'DELETE');
    broadcastRemoteSync(kindSyncEvent[kind]);
    void refreshSyncBaselineKey(kind);
    return result;
  },
};

export function subscribeCms<T>(load: () => Promise<T>, change: (value: T) => void, onError?: (cause: Error) => void, event?: string) {
  ensureSyncListener();
  let request = 0;
  let active = true;
  const refresh = () => {
    const current = ++request;
    load().then(value => { if (active && current === request) change(value); })
      .catch(cause => { if (active && current === request) onError?.(cause); });
  };
  refresh();
  if (event && typeof window !== 'undefined') window.addEventListener(event, refresh);
  return () => { active = false; if (event && typeof window !== 'undefined') window.removeEventListener(event, refresh); };
}
