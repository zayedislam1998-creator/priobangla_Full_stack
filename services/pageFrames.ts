import type { PageSection } from '../types';
import type { GalleryDisplayRecord } from '../domain/media';
import type { ProjectGadgetConfig } from '../domain/projectGadgets';
import { getHomeGadget, getHomeGadgetByComponent } from './homeGadgetCatalog.ts';

export function displayForSection(section: PageSection, displays: readonly GalleryDisplayRecord[]) {
  const gadget = getHomeGadget(section.gadgetId) ?? getHomeGadgetByComponent(section.componentName);
  if (!gadget?.displayKind) return null;
  return displays.find(item => item.kind === gadget.displayKind && item.status === 'active' &&
    (section.gadgetInstanceId ? item.id === section.gadgetInstanceId :
      !!gadget.placement && item.placement === gadget.placement)) ?? null;
}

// Select one frame per published source, retaining the winning frame's layout and order.
export function pageFrames(sections: PageSection[], displays: readonly GalleryDisplayRecord[],
  projects: readonly ProjectGadgetConfig[], legacyVideo = false) {
  const winners = new Map<string, PageSection>();
  for (const section of sections) {
    if (!section.visible || section.builderDraft) continue;
    const gadget = getHomeGadget(section.gadgetId) ?? getHomeGadgetByComponent(section.componentName);
    if (!gadget) continue;
    const instance = section.gadgetInstanceId;
    let source = '';
    if (gadget.displayKind) {
      const display = displayForSection(section, displays);
      if (!display && !(legacyVideo && !instance && gadget.componentName === 'HomeVideoGallery')) continue;
      source = display?.id ?? 'legacy-video';
    } else if (gadget.componentName === 'HomeActionProject') {
      const project = instance ? projects.find(item => item.id === instance) : projects[0];
      if (!project) continue;
      source = project.id;
    } else if (gadget.componentName === 'HomePostGrid') {
      source = instance || 'post-grid-default';
    } else if (gadget.componentName === 'HomeTextSection' || gadget.componentName === 'HomePageBanner') {
      source = instance || section.id;
    } else if (gadget.componentName === 'HomeEventShowcase') {
      source = instance || 'event-showcase-default';
    } else if (gadget.componentName === 'HomeTeamGallery') {
      source = instance || '';
    }
    const key = gadget.componentName + ':' + source;
    const existing = winners.get(key);
    if (!existing || (section.builderManaged && !existing.builderManaged)) winners.set(key, section);
  }
  return [...winners.values()].sort((a, b) => a.order - b.order);
}
