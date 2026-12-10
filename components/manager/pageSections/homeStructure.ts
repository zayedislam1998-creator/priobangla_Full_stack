import { normalizeSectionLayout, normalizeSectionSeparator } from '../../../services/sectionService';
import { getHomeGadget, getHomeGadgetByComponent, HOME_GADGET_CATALOG, type HomeGadgetCategory } from '../../../services/homeGadgetCatalog';
import type { PageSection as LayoutPageSection, SectionLayout, SectionSeparator } from '../../../types';

export type HomeStructureItem = {
  id: string;
  sectionCode: string;
  title: string;
  source: 'Main Gadgets' | 'Smart Sections';
  order: number;
  gadgetCode: string;
  gadgetId: string;
  gadgetInstanceId?: string;
  gadgetTitle: string;
  gadgetCategory: HomeGadgetCategory;
  sourceKey: string;
  adminLocation: string;
  placement?: string;
  componentName: string;
  sectionType: string;
  visible: boolean;
  height: string;
  maxWidth: string;
  padding: string;
  backgroundColor: string;
  layout: SectionLayout;
  separator: SectionSeparator;
  subSections: SectionSeparator[];
  builderManaged: boolean;
  builderDraft: boolean;
  note: string;
};

export type HomeGadgetHealth = {
  state: 'checking' | 'ready' | 'missing';
  label: string;
};

export const HOME_GADGET_GROUPS = HOME_GADGET_CATALOG.reduce(
  (groups, gadget) => {
    (groups[gadget.category] ??= []).push(gadget);
    return groups;
  },
  {} as Record<HomeGadgetCategory, Array<(typeof HOME_GADGET_CATALOG)[number]>>,
);

const mapLayoutSection = (section: LayoutPageSection): HomeStructureItem => {
  const gadget = getHomeGadget(section.gadgetId)
    ?? getHomeGadgetByComponent(section.componentName)
    ?? HOME_GADGET_CATALOG[0];
  const legacySeparator = normalizeSectionSeparator(section.separator);
  const subSections = Array.isArray(section.subSections)
    ? section.subSections.map(normalizeSectionSeparator)
    : legacySeparator.enabled ? [legacySeparator] : [];
  return {
    id: section.id,
    sectionCode: section.sectionCode || section.id.toUpperCase(),
    title: section.title,
    source: gadget.source,
    order: section.order,
    gadgetCode: gadget.codePrefix,
    gadgetId: gadget.id,
    gadgetInstanceId: section.gadgetInstanceId,
    gadgetTitle: gadget.title,
    gadgetCategory: gadget.category,
    sourceKey: gadget.sourceKey,
    adminLocation: gadget.adminLocation,
    placement: gadget.placement,
    componentName: gadget.componentName,
    sectionType: gadget.sectionType,
    visible: section.visible,
    height: section.height,
    maxWidth: section.maxWidth,
    padding: section.padding,
    backgroundColor: String(section.backgroundColor),
    layout: normalizeSectionLayout(section.layout),
    separator: subSections[0] ?? legacySeparator,
    subSections,
    builderManaged: section.builderManaged === true,
    builderDraft: section.builderDraft === true,
    note: gadget.note,
  };
};

export const buildHomeStructure = (layoutSections: LayoutPageSection[]): HomeStructureItem[] => {
  return layoutSections.map(mapLayoutSection).sort((a, b) => a.order - b.order);
};

export type GadgetInstanceOption = {
  id: string;
  code: string;
  name: string;
  status: 'active' | 'inactive' | 'built-in';
};
