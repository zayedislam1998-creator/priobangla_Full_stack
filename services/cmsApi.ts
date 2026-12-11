import { localRequest } from './libraryApi.ts';
import { syncClient } from './syncClient.ts';

export type CmsKind = 'site' | 'layout' | 'sections' | 'display' | 'post-gadget' | 'project-gadget' | 'content-gadget';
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
};

const eventToScope: Record<string, string[]> = {
  'prio-site-changed': ['cms:site'],
  'prio-layout-changed': ['cms:layout'],
  'prio-page-sections-changed': ['cms:sections'],
  'prio-displays-changed': ['cms:display', 'public_media'],
  'prio-post-gadgets-changed': ['cms:post-gadget'],
  'prio-project-gadgets-changed': ['cms:project-gadget'],
  'prio-content-gadgets-changed': ['cms:content-gadget'],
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
  'cms:visual': ['prio-visual-changed'],
  posts: ['prio-post-gadgets-changed', 'prio-posts-changed'],
  projects: ['prio-projects-changed'],
  events: ['prio-events-changed'],
  public_media: ['prio-public-media-changed', 'prio-displays-changed'],
};

let bridgeRegistered = false;

function dispatchLocalEvent(eventName: string) {
  if (typeof window === 'undefined' || !eventName) return;
  window.dispatchEvent(new Event(eventName));
}

function ensureSyncBridge() {
  if (typeof window === 'undefined' || bridgeRegistered) return;
  bridgeRegistered = true;
  syncClient.subscribeScope(Object.keys(scopeWindowEvents), scope => {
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
  list: <T>(kind: CmsKind, manage = false) => localRequest<T[]>(route(kind, undefined, manage)),
  get: <T>(kind: CmsKind, id: string, manage = false) => localRequest<T | null>(route(kind, id, manage)),
  async put<T>(kind: CmsKind, id: string, data: T, publication: Publication) {
    ensureSyncBridge();
    const result = await localRequest<T>(route(kind, id), 'PUT', { data, publication });
    dispatchLocalEvent(kindSyncEvent[kind]);
    syncClient.commitLocal(`cms:${kind}`);
    return result;
  },
  async remove(kind: CmsKind, id: string) {
    ensureSyncBridge();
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
