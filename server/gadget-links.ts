import { getHomeGadget, getHomeGadgetByComponent } from '../services/homeGadgetCatalog.ts';
import type { PageConfig } from '../types';

type Entry = { kind: string; draft: unknown; published: unknown };
type Source = { id: string; kind?: string; placement?: string };

export function retainsSections(before: unknown, after: unknown) {
  if (!Array.isArray(after)) return false;
  const keys = new Set<string>();
  for (const page of after) {
    if (!page?.pageId || !Array.isArray(page.sections)) return false;
    for (const section of page.sections) {
      const key = JSON.stringify([page.pageId, section?.id]);
      if (!section?.id || keys.has(key)) return false;
      keys.add(key);
    }
  }
  return !Array.isArray(before) || before.every(page =>
    page.sections.every((s: {id:string}) => keys.has(JSON.stringify([page.pageId, s.id]))));
}

export function usesGadget(entries: Entry[], kind: string, id: string, active?: Source, firstProject?: string) {
  const block = kind === 'display' ? 'Gallery' : kind === 'project-gadget' ? 'Projects' : 'Posts';
  for (const entry of entries) {
    for (const data of [entry.draft, entry.published]) {
      if (entry.kind === 'layout') {
        if (!Array.isArray(data)) continue;
        for (const page of data as PageConfig[]) for (const section of page.sections) {
          const gadget = getHomeGadget(section.gadgetId) ?? getHomeGadgetByComponent(section.componentName);
          if (!gadget) continue;
          if (kind === 'display' ? !gadget.displayKind :
              kind === 'content-gadget' ? (gadget.id !== 'text-content' && gadget.id !== 'page-banner') :
              kind === 'event-gadget' ? gadget.id !== 'event-showcase' :
              gadget.id !== (kind === 'project-gadget' ? 'action-project' : 'post-grid')) continue;
          if (section.gadgetInstanceId) {
            if (section.gadgetInstanceId === id) return true;
          } else if (kind === 'display' ? active && active.kind === gadget.displayKind && active.placement === gadget.placement
            : kind === 'project-gadget' ? firstProject === id
            : kind === 'content-gadget' ? false
            : kind === 'event-gadget' ? id === 'event-showcase-default'
            : id === 'post-grid-default') return true;
        }
      } else {
        // Includes visual drafts, current and previous layouts, templates and nested slots.
        const pending: unknown[] = [data];
        while (pending.length) {
          const item = pending.pop() as { type?: string; props?: {source?:string} };
          if (!item || typeof item !== 'object') continue;
          if (item.type === block && item.props?.source === id) return true;
          pending.push(...Object.values(item));
        }
      }
    }
  }
  return false;
}
