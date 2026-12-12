import type { DisplayKind, GalleryDisplayRecord } from '../domain/media';

export type HomeGadgetSource = 'Main Gadgets' | 'Smart Sections';
export type HomeGadgetCategory = 'Main Gadgets' | 'Smart Sections';

export interface HomeGadgetDefinition {
  /** Stable gadget-type identity. This is not a page-slot identity. */
  id: string;
  title: string;
  codePrefix: string;
  componentName: string;
  sectionType: string;
  sourceKey: string;
  adminLocation: string;
  displayKind?: DisplayKind;
  /** Legacy homepage placement used only when an old section has no instance id. */
  placement?: GalleryDisplayRecord['placement'];
  category: HomeGadgetCategory;
  source: HomeGadgetSource;
  note: string;
}

/**
 * Reusable gadget types. A page section first selects one of these types and
 * then selects a saved instance of that type. Page names never leak into the
 * gadget identity, so every instance can be reused on any page.
 */
export const HOME_GADGET_CATALOG: readonly HomeGadgetDefinition[] = [
  {
    id: 'hero-banner',
    title: 'Wide Slider',
    codePrefix: 'W-SLIDER',
    componentName: 'HomeHero',
    sectionType: 'hero',
    sourceKey: 'gallery_displays(kind=wide_slider)',
    displayKind: 'wide_slider',
    placement: 'home_hero',
    adminLocation: 'Legacy UI Builder → Wide Slider',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable wide-slider instances created in Legacy UI Builder.',
  },
  {
    id: 'showcase-gallery',
    title: 'Smart Slider',
    codePrefix: 'S-SLIDER',
    componentName: 'HomeSmartGallery',
    sectionType: 'gallery-display',
    sourceKey: 'gallery_displays(kind=slider)',
    displayKind: 'slider',
    placement: 'home_showcase',
    adminLocation: 'Legacy UI Builder → Smart Slider',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable smart-slider instances created in Legacy UI Builder.',
  },
  {
    id: 'banner-gallery',
    title: 'Banner Gallery',
    codePrefix: 'B-GALLERY',
    componentName: 'HomeBannerGallery',
    sectionType: 'banner-display',
    sourceKey: 'gallery_displays(kind=banner)',
    displayKind: 'banner',
    placement: 'home_banner',
    adminLocation: 'Legacy UI Builder → Banner Gallery',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable banner-gallery instances created in Legacy UI Builder.',
  },
  {
    id: 'imld-gallery',
    title: 'Tab Gallery',
    codePrefix: 'T-GALLERY',
    componentName: 'HomePhotoGalleryTabs',
    sectionType: 'tabs-gallery',
    sourceKey: 'gallery_displays(kind=tabs)',
    displayKind: 'tabs',
    placement: 'home_tabs',
    adminLocation: 'Legacy UI Builder → Tab Gallery',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable tab-gallery instances created in Legacy UI Builder.',
  },
  {
    id: 'photo-gallery',
    title: 'Grid Gallery',
    codePrefix: 'G-GALLERY',
    componentName: 'HomeGalleryGrid',
    sectionType: 'grid-gallery',
    sourceKey: 'gallery_displays(kind=grid)',
    displayKind: 'grid',
    placement: 'home_grid',
    adminLocation: 'Legacy UI Builder → Grid Gallery',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable grid-gallery instances created in Legacy UI Builder.',
  },
  {
    id: 'video-gallery',
    title: 'Video Playlist',
    codePrefix: 'V-PLAYLIST',
    componentName: 'HomeVideoGallery',
    sectionType: 'video-gallery',
    sourceKey: 'gallery_displays(kind=video_gallery)',
    displayKind: 'video_gallery',
    placement: 'home_video_gallery',
    adminLocation: 'Legacy UI Builder → Video Playlist',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable video-playlist instances created in Legacy UI Builder.',
  },
  {
    id: 'reels-show',
    title: 'Social Magic',
    codePrefix: 'S-MAGIC',
    componentName: 'HomeSocialMagic',
    sectionType: 'social-magic',
    sourceKey: 'gallery_displays(kind=social_magic)',
    displayKind: 'social_magic',
    placement: 'home_social_magic',
    adminLocation: 'Legacy UI Builder → Social Magic',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable social-card and reels instances created in Social Magic.',
  },
  {
    id: 'post-grid',
    title: 'Post Grid',
    codePrefix: 'P-GRID',
    componentName: 'HomePostGrid',
    sectionType: 'post-grid',
    sourceKey: 'postGadgetEngine',
    adminLocation: 'Legacy UI Builder → Post Gadgets',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable multi-region post grids with four selectable design presets.',
  },
  {
    id: 'action-project',
    title: 'Project Visualizer',
    codePrefix: 'P-ACTION',
    componentName: 'HomeActionProject',
    sectionType: 'action-project',
    sourceKey: 'projectGadgetService',
    adminLocation: 'Projects → Project Visualizer',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable project showcase and gallery cards built in Projects → Project Visualizer.',
  },
  {
    id: 'event-showcase',
    title: 'Event & Ticket Showcase',
    codePrefix: 'E-SHOWCASE',
    componentName: 'HomeEventShowcase',
    sectionType: 'event-showcase',
    sourceKey: 'eventGadgetService',
    adminLocation: 'Events → Event Visualizer',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable event banner, countdown, and ticket/stall booking gadget built in Events → Event Visualizer.',
  },
  {
    id: 'text-content',
    title: 'Text & Content Section',
    codePrefix: 'T-CONTENT',
    componentName: 'HomeTextSection',
    sectionType: 'text-content',
    sourceKey: 'contentGadgetService',
    adminLocation: 'Legacy UI Builder → Text & Banners',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable text, headings, paragraphs and feature cards with desktop and mobile layout controls.',
  },
  {
    id: 'page-banner',
    title: 'Page Banner',
    codePrefix: 'P-BANNER',
    componentName: 'HomePageBanner',
    sectionType: 'page-banner',
    sourceKey: 'contentGadgetService',
    adminLocation: 'Legacy UI Builder → Text & Banners',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Reusable hero page banner for Visual, Collection and Action pages.',
  },
  {
    id: 'our-team',
    title: 'Team Tabs & Layout',
    codePrefix: 'TEAM-TABS',
    componentName: 'HomeTeamGallery',
    sectionType: 'team',
    sourceKey: 'teamTabGroups',
    adminLocation: 'People & Teams → Manage Tabs',
    category: 'Main Gadgets',
    source: 'Main Gadgets',
    note: 'Each saved team-tab group is an independently selectable instance.',
  },
  {
    id: 'program-sponsor',
    title: 'Program Sponsor',
    codePrefix: 'SPONSOR',
    componentName: 'SponsorMarquee',
    sectionType: 'sponsor',
    sourceKey: 'SponsorMarquee',
    adminLocation: 'Smart Sections → Program Sponsor',
    category: 'Smart Sections',
    source: 'Smart Sections',
    note: 'Built-in program sponsor component.',
  },
  {
    id: 'facebook-community',
    title: 'Facebook Community',
    codePrefix: 'FACEBOOK',
    componentName: 'HomeFacebook',
    sectionType: 'social-community',
    sourceKey: 'FacebookCommunitySection',
    adminLocation: 'Smart Sections → Facebook Community',
    category: 'Smart Sections',
    source: 'Smart Sections',
    note: 'Built-in Facebook community component.',
  },
] as const;

/** Buildable content source that has its own identity but is not yet a page renderer. */
export const EVENT_GALLERY_TYPE = {
  id: 'event-gallery',
  title: 'Event Gallery',
  codePrefix: 'E-GALLERY',
  adminLocation: 'Legacy UI Builder → Events',
} as const;

const GADGETS_BY_ID = new Map(HOME_GADGET_CATALOG.map(gadget => [gadget.id, gadget]));
const GADGETS_BY_COMPONENT = new Map(HOME_GADGET_CATALOG.map(gadget => [gadget.componentName, gadget]));
const GADGETS_BY_PLACEMENT = new Map(
  HOME_GADGET_CATALOG.filter(gadget => gadget.placement).map(gadget => [gadget.placement!, gadget]),
);
const GADGETS_BY_KIND = new Map(
  HOME_GADGET_CATALOG.filter(gadget => gadget.displayKind).map(gadget => [gadget.displayKind!, gadget]),
);

export const getHomeGadget = (id?: string): HomeGadgetDefinition | undefined => (
  id ? GADGETS_BY_ID.get(id) : undefined
);

export const getHomeGadgetByComponent = (componentName?: string): HomeGadgetDefinition | undefined => (
  componentName ? GADGETS_BY_COMPONENT.get(componentName) : undefined
);

export const getHomeGadgetByPlacement = (placement?: string): HomeGadgetDefinition | undefined => (
  placement ? GADGETS_BY_PLACEMENT.get(placement as GalleryDisplayRecord['placement']) : undefined
);

export const getHomeGadgetByDisplayKind = (kind?: DisplayKind): HomeGadgetDefinition | undefined => (
  kind ? GADGETS_BY_KIND.get(kind) : undefined
);

export const formatGadgetInstanceCode = (prefix: string, sequence: number): string => (
  `${prefix}-${String(Math.max(1, Math.trunc(sequence))).padStart(3, '0')}`
);

const codeSequence = (code: string | undefined, prefix: string): number => {
  const match = code?.match(new RegExp(`^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-(\\d+)$`, 'i'));
  return match ? Number(match[1]) : 0;
};

export const getDisplayInstanceCode = (
  display: GalleryDisplayRecord,
  displays: readonly GalleryDisplayRecord[],
): string => {
  const gadget = getHomeGadgetByDisplayKind(display.kind);
  if (!gadget) return `GADGET-${display.id}`;
  if (display.instanceCode) return display.instanceCode;
  const used = new Set(
    displays
      .filter(item => item.kind === display.kind && item.instanceCode)
      .map(item => codeSequence(item.instanceCode, gadget.codePrefix))
      .filter(Boolean),
  );
  const legacy = displays
    .filter(item => item.kind === display.kind && !item.instanceCode)
    .map(item => item.id)
    .sort();
  const assigned = new Map<string, number>();
  let sequence = 1;
  legacy.forEach(id => {
    while (used.has(sequence)) sequence += 1;
    assigned.set(id, sequence);
    used.add(sequence);
    sequence += 1;
  });
  return formatGadgetInstanceCode(gadget.codePrefix, assigned.get(display.id) || sequence);
};

export const nextDisplayInstanceCode = (
  kind: DisplayKind,
  displays: readonly GalleryDisplayRecord[],
): string => {
  const gadget = getHomeGadgetByDisplayKind(kind);
  const prefix = gadget?.codePrefix ?? 'GADGET';
  const typeDisplays = displays.filter(item => item.kind === kind);
  const highest = typeDisplays.reduce((current, item) => {
    const assignedCode = item.instanceCode || getDisplayInstanceCode(item, typeDisplays);
    return Math.max(current, codeSequence(assignedCode, prefix));
  }, 0);
  return formatGadgetInstanceCode(prefix, highest + 1);
};

export const getHomeGadgetPlacementLabel = (placement: string): string => {
  if (placement === 'unassigned') return 'Saved component · Not placed';
  const gadget = getHomeGadgetByPlacement(placement);
  return gadget ? `${gadget.title} · Legacy slot` : placement;
};
