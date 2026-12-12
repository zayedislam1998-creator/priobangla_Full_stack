import { localRequest } from './libraryApi.ts';
import { syncClient } from './syncClient.ts';

export type CmsKind = 'site' | 'layout' | 'sections' | 'display' | 'post-gadget' | 'project-gadget' | 'content-gadget' | 'event-gadget';
type Publication = 'publish' | 'draft' | 'unpublish';
const route = (kind: CmsKind, id?: string, manage?: boolean) =>
  '/api/cms/' + kind + (id ? '/' + encodeURIComponent(id) : '') + (manage ? '?manage=1' : '');

const kindSyncEvent: Record<CmsKind, string> = {
  site: 'prio-site-changed',
  layout: 'prio-layout-changed',
  sections: 'prio-page-sections-changed',
  display: 'prio-displays-changed',
  'post-gadget': 'prio-post-gadgets-changed',
  'project-gadget': 'prio-project-gadgets-changed',
  'content-gadget': 'prio-content-gadgets-changed',
  'event-gadget': 'prio-event-gadgets-changed',
};

const eventToScope: Record<string, string[]> = {
  'prio-site-changed': ['cms:site'],
  'prio-layout-changed': ['cms:layout'],
  'prio-page-sections-changed': ['cms:sections'],
  'prio-displays-changed': ['cms:display', 'public_media'],
  'prio-post-gadgets-changed': ['cms:post-gadget'],
  'prio-project-gadgets-changed': ['cms:project-gadget'],
  'prio-content-gadgets-changed': ['cms:content-gadget'],
  'prio-event-gadgets-changed': ['cms:event-gadget'],
  'prio-visual-changed': ['cms:visual'],
  'prio-posts-changed': ['posts'],
  'prio-projects-changed': ['projects'],
  'prio-events-changed': ['events'],
  'prio-public-media-changed': ['public_media'],
};

const scopeWindowEvents: Record<string, string[]> = {
  'cms:site': ['prio-site-changed'],
  'cms:layout': ['prio-layout-changed'],
  'cms:sections': ['prio-page-sections-changed'],
  'cms:display': ['prio-displays-changed'],
  'cms:post-gadget': ['prio-post-gadgets-changed'],
  'cms:project-gadget': ['prio-project-gadgets-changed'],
  'cms:content-gadget': ['prio-content-gadgets-changed'],
  'cms:event-gadget': ['prio-event-gadgets-changed'],
  'cms:visual': ['prio-visual-changed'],
  posts: ['prio-post-gadgets-changed', 'prio-posts-changed'],
  projects: ['prio-projects-changed'],
  events: ['prio-events-changed'],
  public_media: ['prio-public-media-changed', 'prio-displays-changed'],
};

let bridgeRegistered = false;

interface CmsBootstrapPayload {
  kinds: Record<string, unknown[]>;
  entries: Record<string, unknown>;
}

let bootstrapPromise: Promise<CmsBootstrapPayload | null> | null = null;
let bootstrapData: CmsBootstrapPayload | null = null;
const invalidatedKinds = new Set<string>();

function invalidateBootstrapKind(kind: CmsKind) {
  invalidatedKinds.add(kind);
  if (bootstrapData) {
    delete bootstrapData.kinds[kind];
    for (const key of Object.keys(bootstrapData.entries)) {
      if (key.startsWith(`${kind}:`)) delete bootstrapData.entries[key];
    }
  }
}

function dispatchLocalEvent(eventName: string) {
  if (typeof window === 'undefined' || !eventName) return;
  window.dispatchEvent(new Event(eventName));
}

function ensureSyncBridge() {
  if (typeof window === 'undefined' || bridgeRegistered) return;
  bridgeRegistered = true;
  syncClient.subscribeScope(Object.keys(scopeWindowEvents), scope => {
    for (const [k, ev] of Object.entries(kindSyncEvent)) {
      if (scope === `cms:${k}` || (scopeWindowEvents[scope] ?? []).includes(ev)) {
        invalidateBootstrapKind(k as CmsKind);
      }
    }
    for (const eventName of scopeWindowEvents[scope] ?? []) {
      dispatchLocalEvent(eventName);
    }
  });
}

/** Notify local and subscribed views of a committed CMS/content change. */
export function emitCmsSync(eventName: string) {
  ensureSyncBridge();
  dispatchLocalEvent(eventName);
  const scopes = eventToScope[eventName];
  if (scopes?.length) {
    syncClient.commitLocal(scopes);
  }
}

export const cmsApi = {
  async bootstrap(): Promise<void> {
    if (bootstrapData) return;
    if (!bootstrapPromise) {
      bootstrapPromise = localRequest<CmsBootstrapPayload>('/api/cms/bootstrap')
        .then(payload => {
          bootstrapData = payload;
          return payload;
        })
        .catch(() => null);
    }
    await bootstrapPromise;
  },
  async list<T>(kind: CmsKind, manage = false): Promise<T[]> {
    if (!manage && !invalidatedKinds.has(kind) && (bootstrapData || bootstrapPromise)) {
      if (!bootstrapData && bootstrapPromise) await bootstrapPromise;
      const seeded = bootstrapData?.kinds[kind];
      if (seeded) {
        delete bootstrapData!.kinds[kind];
        return seeded as T[];
      }
    }
    return localRequest<T[]>(route(kind, undefined, manage));
  },
  async get<T>(kind: CmsKind, id: string, manage = false): Promise<T | null> {
    const fullKey = `${kind}:${id}`;
    if (!manage && !invalidatedKinds.has(kind) && (bootstrapData || bootstrapPromise)) {
      if (!bootstrapData && bootstrapPromise) await bootstrapPromise;
      if (bootstrapData && Object.hasOwn(bootstrapData.entries, fullKey)) {
        const seeded = bootstrapData.entries[fullKey];
        delete bootstrapData.entries[fullKey];
        return (seeded ?? null) as T | null;
      }
    }
    return localRequest<T | null>(route(kind, id, manage));
  },
  async put<T>(kind: CmsKind, id: string, data: T, publication: Publication) {
    ensureSyncBridge();
    invalidateBootstrapKind(kind);
    const result = await localRequest<T>(route(kind, id), 'PUT', { data, publication });
    dispatchLocalEvent(kindSyncEvent[kind]);
    syncClient.commitLocal(`cms:${kind}`);
    return result;
  },
  async remove(kind: CmsKind, id: string) {
    ensureSyncBridge();
    invalidateBootstrapKind(kind);
    const result = await localRequest<null>(route(kind, id), 'DELETE');
    dispatchLocalEvent(kindSyncEvent[kind]);
    syncClient.commitLocal(`cms:${kind}`);
    return result;
  },
};

export function subscribeCms<T>(
  load: () => Promise<T>,
  change: (value: T) => void,
  onError?: (cause: Error) => void,
  event?: string,
) {
  ensureSyncBridge();
  let request = 0;
  let active = true;
  const refresh = () => {
    const current = ++request;
    return load()
      .then(value => {
        if (active && current === request) change(value);
      })
      .catch(cause => {
        if (active && current === request) onError?.(cause);
      });
  };
  void refresh();
  if (event && typeof window !== 'undefined') window.addEventListener(event, refresh);
  return () => {
    active = false;
    if (event && typeof window !== 'undefined') window.removeEventListener(event, refresh);
  };
}
