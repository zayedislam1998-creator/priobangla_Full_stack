import { cmsApi } from './cmsApi';
import {
  Page,
  PageConfig,
  PageSection,
  SectionLayout,
  SectionCodeColumnCount,
  SectionPadding,
  SectionSeparator,
} from '../types';

import { getHomeGadget, getHomeGadgetByComponent } from './homeGadgetCatalog';

export const PADDING_MAP: Record<SectionPadding, string> = {
  none: 'py-0',
  compact: 'py-2 md:py-3',
  normal: 'py-4 md:py-6',
  spacious: 'py-8 md:py-12',
};

export const DEFAULT_SECTION_LAYOUT: SectionLayout = {
  mode: 'section-width',
  widthPercent: 100,
  gutterX: 32,
  paddingX: 0,
  paddingTop: 0,
  paddingBottom: 0,
  mobilePaddingX: undefined,
  mobilePaddingY: undefined,
  deviceVisibility: 'all',
  pagePlacement: 'above',
  gapAfter: 0,
  minHeight: 'auto',
  overflow: 'visible',
};

export const DEFAULT_SECTION_SEPARATOR: SectionSeparator = {
  id: 'subsection-1',
  enabled: false,
  kind: 'space',
  size: 24,
  thickness: 1,
  color: '#e2e8f0',
  style: 'solid',
  widthPercent: 100,
  columns: 1,
  codeColumns: [{ id: 'column-1', html: '', customCss: '' }],
  html: '',
  customCss: '',
};

const clampPixels = (value: unknown, maximum = 400): number => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(maximum, Math.max(0, Math.round(numeric)));
};

export const normalizeSectionLayout = (layout?: Partial<SectionLayout>): SectionLayout => {
  const hasMobX = layout?.mobilePaddingX !== undefined && layout?.mobilePaddingX !== null && Number.isFinite(Number(layout.mobilePaddingX));
  const hasMobY = layout?.mobilePaddingY !== undefined && layout?.mobilePaddingY !== null && Number.isFinite(Number(layout.mobilePaddingY));
  return {
    ...DEFAULT_SECTION_LAYOUT,
    ...layout,
    mode: layout?.mode === 'gadget-full-width' ? 'gadget-full-width' : 'section-width',
    widthPercent: Math.min(100, Math.max(1, Number(layout?.widthPercent) || 100)),
    gutterX: clampPixels(layout?.gutterX ?? DEFAULT_SECTION_LAYOUT.gutterX, 160),
    paddingX: clampPixels(layout?.paddingX),
    paddingTop: clampPixels(layout?.paddingTop),
    paddingBottom: clampPixels(layout?.paddingBottom),
    mobilePaddingX: hasMobX ? clampPixels(layout!.mobilePaddingX, 80) : undefined,
    mobilePaddingY: hasMobY ? clampPixels(layout!.mobilePaddingY, 160) : undefined,
    deviceVisibility: layout?.deviceVisibility === 'desktop' || layout?.deviceVisibility === 'mobile'
      ? layout.deviceVisibility
      : 'all',
    pagePlacement: layout?.pagePlacement === 'below' ? 'below' : 'above',
    gapAfter: clampPixels(layout?.gapAfter),
    minHeight: typeof layout?.minHeight === 'string' && layout.minHeight.trim()
      ? layout.minHeight.trim()
      : 'auto',
    overflow: ['visible', 'hidden', 'auto'].includes(String(layout?.overflow))
      ? layout!.overflow!
      : 'visible',
  };
};

export const normalizeSectionSeparator = (
  separator?: Partial<SectionSeparator>,
): SectionSeparator => {
  const requestedColumns = Math.min(4, Math.max(1, Math.round(Number(separator?.columns) || 1))) as SectionCodeColumnCount;
  const savedColumns = Array.isArray(separator?.codeColumns) && separator.codeColumns.length
    ? separator.codeColumns
    : [{
        id: 'column-1',
        html: typeof separator?.html === 'string' ? separator.html : '',
        customCss: typeof separator?.customCss === 'string' ? separator.customCss : '',
      }];
  const codeColumns = Array.from({ length: requestedColumns }, (_, index) => {
    const source = savedColumns[index];
    return {
      id: typeof source?.id === 'string' && source.id.trim() ? source.id : `column-${index + 1}`,
      html: typeof source?.html === 'string' ? source.html.slice(0, 50_000) : '',
      customCss: typeof source?.customCss === 'string' ? source.customCss.slice(0, 20_000) : '',
    };
  });

  return {
    ...DEFAULT_SECTION_SEPARATOR,
    ...separator,
    id: typeof separator?.id === 'string' && separator.id.trim()
      ? separator.id
      : DEFAULT_SECTION_SEPARATOR.id,
    enabled: separator?.enabled === true,
    kind: separator?.kind === 'divider' || separator?.kind === 'code' ? separator.kind : 'space',
    size: Math.min(100, Math.max(1, clampPixels(separator?.size ?? DEFAULT_SECTION_SEPARATOR.size, 100))),
    thickness: Math.min(12, Math.max(1, clampPixels(
      separator?.thickness ?? DEFAULT_SECTION_SEPARATOR.thickness,
      12,
    ))),
    color: typeof separator?.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(separator.color)
      ? separator.color
      : DEFAULT_SECTION_SEPARATOR.color,
    style: ['solid', 'dashed', 'dotted'].includes(String(separator?.style))
      ? separator!.style!
      : 'solid',
    widthPercent: Math.min(100, Math.max(1, Number(separator?.widthPercent) || 100)),
    columns: requestedColumns,
    codeColumns,
    html: codeColumns[0]?.html ?? '',
    customCss: codeColumns[0]?.customCss ?? '',
  };
};

const normalizeBuilderSubSections = (section: PageSection): SectionSeparator[] => {
  if (Array.isArray(section.subSections)) {
    return section.subSections.map(normalizeSectionSeparator);
  }
  return section.separator?.enabled ? [normalizeSectionSeparator(section.separator)] : [];
};

export const HOME_SECTION_BLUEPRINTS: PageSection[] = [
  { id: 'home-hero', sectionCode: 'HOME-HERO', pageId: Page.HOME, sectionType: 'hero', title: 'Home Hero', order: 1, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'hero-banner', componentName: 'HomeHero', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT, mode: 'gadget-full-width' } },
  { id: 'home-sponsor', sectionCode: 'HOME-SPONSOR', pageId: Page.HOME, sectionType: 'sponsor', title: 'Home Sponsor', order: 2, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'program-sponsor', componentName: 'SponsorMarquee', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT, mode: 'gadget-full-width' } },
  { id: 'home-quick-actions', sectionCode: 'HOME-ACTION-PROJECT', pageId: Page.HOME, sectionType: 'action-project', title: 'Home Action Projects', order: 3, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'action-project', componentName: 'HomeActionProject', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT } },
  { id: 'home-smart-gallery', sectionCode: 'HOME-SHOWCASE', pageId: Page.HOME, sectionType: 'gallery-display', title: 'Home Showcase', order: 4, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'showcase-gallery', componentName: 'HomeSmartGallery', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT } },
  { id: 'home-banner-gallery', sectionCode: 'HOME-BANNER', pageId: Page.HOME, sectionType: 'banner-display', title: 'Home Banner', order: 5, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'banner-gallery', componentName: 'HomeBannerGallery', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT } },
  { id: 'home-team-gallery', sectionCode: 'HOME-TEAM', pageId: Page.HOME, sectionType: 'team', title: 'Home Team', order: 6, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'our-team', componentName: 'HomeTeamGallery', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT, mode: 'gadget-full-width' } },
  { id: 'home-social-magic', sectionCode: 'HOME-SOCIAL', pageId: Page.HOME, sectionType: 'social-magic', title: 'Home Social', order: 7, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'reels-show', componentName: 'HomeSocialMagic', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT } },
  { id: 'home-photo-gallery', sectionCode: 'HOME-TABS-GALLERY', pageId: Page.HOME, sectionType: 'tabs-gallery', title: 'Home Tabs Gallery', order: 8, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'imld-gallery', componentName: 'HomePhotoGalleryTabs', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT } },
  { id: 'home-gallery-grid', sectionCode: 'HOME-GRID-GALLERY', pageId: Page.HOME, sectionType: 'grid-gallery', title: 'Home Grid Gallery', order: 9, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'photo-gallery', componentName: 'HomeGalleryGrid', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT } },
  { id: 'home-facebook', sectionCode: 'HOME-FACEBOOK', pageId: Page.HOME, sectionType: 'social-community', title: 'Home Facebook', order: 10, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'facebook-community', componentName: 'HomeFacebook', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT, mode: 'gadget-full-width' } },
  { id: 'home-youtube-gallery', sectionCode: 'HOME-VIDEO', pageId: Page.HOME, sectionType: 'video-gallery', title: 'Home Video', order: 11, visible: true, height: 'auto', maxWidth: 'full', padding: 'none', backgroundColor: 'white', gadgetId: 'video-gallery', componentName: 'HomeVideoGallery', contentKeys: [], layout: { ...DEFAULT_SECTION_LAYOUT, mode: 'gadget-full-width' } },
];

const defaultConfigs: PageConfig[] = [
  {
    pageId: Page.HOME,
    pageName: 'Home',
    sections: HOME_SECTION_BLUEPRINTS.map(section => ({
      ...section,
      separator: { ...DEFAULT_SECTION_SEPARATOR },
      subSections: [],
    })),
  },
  {
    pageId: Page.IMLD_2026,
    pageName: 'IMLD 2026',
    sections: [
      { id: 'imld-banner', pageId: Page.IMLD_2026, sectionType: 'banner', title: 'Page Banner', order: 1, visible: true, height: '280px', maxWidth: 'full', padding: 'none', backgroundColor: 'dark', componentName: 'PageBanner', contentKeys: ['imld_subtitle'] },
      { id: 'imld-stats', pageId: Page.IMLD_2026, sectionType: 'stats', title: 'Stats Row', order: 2, visible: true, height: 'auto', maxWidth: '1280px', padding: 'compact', backgroundColor: 'white', componentName: 'StatsRow', contentKeys: [] },
      { id: 'imld-spotlight', pageId: Page.IMLD_2026, sectionType: 'spotlight', title: 'Live Spotlight', order: 3, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'ImldSpotlight', contentKeys: ['imld_history_title', 'imld_history_desc'] },
      { id: 'imld-timeline', pageId: Page.IMLD_2026, sectionType: 'timeline', title: 'Event Timeline', order: 4, visible: true, height: 'auto', maxWidth: 'full', padding: 'normal', backgroundColor: 'dark', componentName: 'EventTimeline', contentKeys: [] },
      { id: 'imld-action', pageId: Page.IMLD_2026, sectionType: 'action', title: 'Join the Tribe', order: 5, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'ActionCards', contentKeys: [] },
      { id: 'imld-gallery', pageId: Page.IMLD_2026, sectionType: 'gallery', title: 'Diversity Gallery', order: 6, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'DiversityGallery', contentKeys: [] },
    ]
  },
  {
    pageId: Page.ABOUT_US,
    pageName: 'About Us',
    sections: [
      { id: 'about-banner', pageId: Page.ABOUT_US, sectionType: 'banner', title: 'Page Banner', order: 1, visible: true, height: '280px', maxWidth: 'full', padding: 'none', backgroundColor: 'dark', componentName: 'PageBanner', contentKeys: ['about_subtitle'] },
      { id: 'about-content', pageId: Page.ABOUT_US, sectionType: 'content', title: 'Mission & Vision', order: 2, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'AboutContent', contentKeys: ['mission_title', 'mission_desc', 'value1_title', 'value1_desc', 'value2_title', 'value2_desc'] }
    ]
  },
  {
    pageId: Page.EVENTS,
    pageName: 'Events',
    sections: [
      { id: 'events-banner', pageId: Page.EVENTS, sectionType: 'banner', title: 'Page Banner', order: 1, visible: true, height: '280px', maxWidth: 'full', padding: 'none', backgroundColor: 'dark', componentName: 'PageBanner', contentKeys: ['events_subtitle'] },
      { id: 'events-list', pageId: Page.EVENTS, sectionType: 'list', title: 'Events List', order: 2, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'EventsList', contentKeys: [] }
    ]
  },
  {
    pageId: Page.OUR_TEAMS,
    pageName: 'Our Teams',
    sections: [
      { id: 'teams-banner', pageId: Page.OUR_TEAMS, sectionType: 'banner', title: 'Page Banner', order: 1, visible: true, height: '280px', maxWidth: 'full', padding: 'none', backgroundColor: 'dark', componentName: 'PageBanner', contentKeys: ['teams_subtitle'] },
      { id: 'teams-directory', pageId: Page.OUR_TEAMS, sectionType: 'directory', title: 'Team Directory', order: 2, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'TeamDirectory', contentKeys: [] },
      { id: 'teams-cta', pageId: Page.OUR_TEAMS, sectionType: 'cta', title: 'Join Leadership CTA', order: 3, visible: true, height: 'auto', maxWidth: 'full', padding: 'normal', backgroundColor: 'brand', componentName: 'JoinLeadership', contentKeys: ['join_leadership_title', 'join_leadership_desc'] }
    ]
  },
  {
    pageId: Page.CONTACT,
    pageName: 'Contact',
    sections: [
      { id: 'contact-banner', pageId: Page.CONTACT, sectionType: 'banner', title: 'Page Banner', order: 1, visible: true, height: '280px', maxWidth: 'full', padding: 'none', backgroundColor: 'dark', componentName: 'PageBanner', contentKeys: ['contact_subtitle'] },
      { id: 'contact-content', pageId: Page.CONTACT, sectionType: 'content', title: 'Contact Content', order: 2, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'ContactContent', contentKeys: ['contact_email', 'contact_phone', 'contact_address'] }
    ]
  },
  {
    pageId: Page.DONATE,
    pageName: 'Donate',
    sections: [
      { id: 'donate-banner', pageId: Page.DONATE, sectionType: 'banner', title: 'Page Banner', order: 1, visible: true, height: '280px', maxWidth: 'full', padding: 'none', backgroundColor: 'dark', componentName: 'PageBanner', contentKeys: ['donate_subtitle'] },
      { id: 'donate-content', pageId: Page.DONATE, sectionType: 'content', title: 'Donate Content', order: 2, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'DonateContent', contentKeys: ['donate_tax_info', 'donate_main_title_line1', 'donate_main_title_line2', 'donate_contribution_title'] }
    ]
  },
  {
    pageId: Page.REGISTRATION,
    pageName: 'Registration',
    sections: [
      { id: 'registration-banner', pageId: Page.REGISTRATION, sectionType: 'banner', title: 'Page Banner', order: 1, visible: true, height: '280px', maxWidth: 'full', padding: 'none', backgroundColor: 'dark', componentName: 'PageBanner', contentKeys: ['registration_subtitle'] },
      { id: 'registration-form', pageId: Page.REGISTRATION, sectionType: 'form', title: 'Registration Form', order: 2, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'RegistrationForm', contentKeys: [] }
    ]
  },
  {
    pageId: Page.GALLERY,
    pageName: 'Gallery',
    sections: [
      { id: 'gallery-banner', pageId: Page.GALLERY, sectionType: 'banner', title: 'Page Banner', order: 1, visible: true, height: '280px', maxWidth: 'full', padding: 'none', backgroundColor: 'dark', componentName: 'PageBanner', contentKeys: [] },
      { id: 'gallery-grid', pageId: Page.GALLERY, sectionType: 'grid', title: 'Gallery Grid', order: 2, visible: true, height: 'auto', maxWidth: '1280px', padding: 'normal', backgroundColor: 'white', componentName: 'GalleryGrid', contentKeys: [] }
    ]
  }
];

const normalizeHomeConfig = (stored?: PageConfig): PageConfig => {
  const storedSections = new Map((stored?.sections ?? []).map(section => [section.id, section]));
  const blueprintIds = new Set(HOME_SECTION_BLUEPRINTS.map(section => section.id));
  // Defaults seed an unconfigured page only. A saved list can intentionally omit any slot.
  const blueprints = HOME_SECTION_BLUEPRINTS.filter(section => !stored || storedSections.has(section.id));

  const sections = blueprints.map(blueprint => {
    const saved = storedSections.get(blueprint.id);
    const hasIndependentLayout = Boolean(saved?.layout);
    const gadget = getHomeGadget(saved?.gadgetId)
      ?? getHomeGadgetByComponent(saved?.componentName)
      ?? getHomeGadget(blueprint.gadgetId)
      ?? getHomeGadgetByComponent(blueprint.componentName);
    const merged = {
      ...blueprint,
      ...saved,
      id: blueprint.id,
      sectionCode: blueprint.sectionCode,
      pageId: Page.HOME,
      // Section identity belongs to the page; gadget identity is independent.
      title: blueprint.title,
      gadgetId: gadget?.id ?? blueprint.gadgetId,
      sectionType: gadget?.sectionType ?? blueprint.sectionType,
      componentName: gadget?.componentName ?? blueprint.componentName,
      contentKeys: blueprint.contentKeys,
      // Old configs used implicit Tailwind padding/max-width. Upgrade those
      // frames in memory to the explicit zero-default layout without writing.
      padding: hasIndependentLayout ? saved!.padding : 'none',
      maxWidth: hasIndependentLayout ? saved!.maxWidth : 'full',
      layout: normalizeSectionLayout({
        ...(hasIndependentLayout ? saved!.layout : blueprint.layout),
        gapAfter: 0,
      }),
      separator: normalizeSectionSeparator(saved?.separator),
    };
    const subSections = normalizeBuilderSubSections(merged);
    return {
      ...merged,
      separator: subSections[0] ?? normalizeSectionSeparator(saved?.separator),
      subSections,
    };
  });
  const customSections = stored
    ? (stored?.sections ?? []).filter(section => !blueprintIds.has(section.id)).map(section => {
        const gadget = getHomeGadget(section.gadgetId)
          ?? getHomeGadgetByComponent(section.componentName)
          ?? getHomeGadget(HOME_SECTION_BLUEPRINTS[0].gadgetId);
        const merged = {
          ...section,
          pageId: Page.HOME,
          sectionCode: section.sectionCode || `HOME-CUSTOM-${section.id.slice(-6).toUpperCase()}`,
          gadgetId: gadget?.id ?? section.gadgetId,
          sectionType: gadget?.sectionType ?? section.sectionType,
          componentName: gadget?.componentName ?? section.componentName,
          padding: 'none' as const,
          maxWidth: section.maxWidth || 'full',
          layout: normalizeSectionLayout({ ...section.layout, gapAfter: 0 }),
          separator: normalizeSectionSeparator(section.separator),
        };
        const subSections = normalizeBuilderSubSections(merged);
        return {
          ...merged,
          separator: subSections[0] ?? normalizeSectionSeparator(section.separator),
          subSections,
        };
      })
    : [];
  sections.push(...customSections);
  sections.sort((a, b) => a.order - b.order);

  return {
    pageId: Page.HOME,
    pageName: stored?.pageName || 'Home',
    sections,
  };
};

const normalizeConfigs = (configs: PageConfig[]): PageConfig[] => {
  const source = configs.length ? configs : defaultConfigs;
  const storedHome = source.find(config => config.pageId === Page.HOME);
  return [
    normalizeHomeConfig(storedHome),
    ...source
      .filter(config => config.pageId !== Page.HOME)
      .map(config => ({ ...config, sections: config.sections.map(section => ({ ...section })) })),
  ];
};

let savedConfigs: PageConfig[] | null = null;
let normalizedConfigsCache: PageConfig[] | null = null;
const pageBuilderSectionsCache = new Map<Page, PageSection[]>();
const setSavedConfigs = (configs: PageConfig[] | null) => {
  savedConfigs = configs;
  normalizedConfigsCache = null;
  pageBuilderSectionsCache.clear();
};
let initialization: Promise<void> | undefined;
let layoutWrites: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

export const sectionService = {
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  notify() { listeners.forEach(listener => listener()); },
  startRealtimeSubscription(): void {},
  stopRealtimeSubscription(): void {},
  initialize(force = false): Promise<void> {
    if (force) initialization = undefined;
    return initialization ??= cmsApi.get<PageConfig[]>('layout', 'main').then(configs => {
      setSavedConfigs(configs);
      this.notify();
    }).catch(error => { initialization = undefined; throw error; });
  },

  getConfigs(): PageConfig[] { return normalizedConfigsCache ??= normalizeConfigs(savedConfigs ?? defaultConfigs); },

  getPageConfig(pageId: Page): PageConfig | undefined {
    const configs = this.getConfigs();
    const config = configs.find(c => c.pageId === pageId);
    if (!config || !config.sections || (pageId !== Page.HOME && config.sections.length === 0)) {
      return defaultConfigs.find(c => c.pageId === pageId);
    }
    return config;
  },

  getPageBuilderSections(pageId: Page): PageSection[] {
    const cached = pageBuilderSectionsCache.get(pageId);
    if (cached) return cached;
    const config = this.getPageConfig(pageId);
    if (!config) return [];
    const sections = pageId === Page.HOME
      ? config.sections
      : config.sections.filter(section => section.builderManaged === true);
    const result = sections
      .map(section => {
        const subSections = normalizeBuilderSubSections(section);
        return {
          ...section,
          layout: normalizeSectionLayout(section.layout),
          separator: subSections[0] ?? normalizeSectionSeparator(section.separator),
          subSections,
        };
      })
      .sort((a, b) => a.order - b.order);
    pageBuilderSectionsCache.set(pageId, result);
    return result;
  },

  saveConfigs(configs: PageConfig[]) {
    return changeLayouts(() => configs);
  },

  updateSection(pageId: Page, sectionId: string, updates: Partial<PageSection>) {
    return this.updateSectionAndWait(pageId, sectionId, updates).catch(reportLayoutFailure);
  },

  async updateSectionAndWait(pageId: Page, sectionId: string, updates: Partial<PageSection>): Promise<PageSection | null> {
    let updated: PageSection | null = null;
    await editLayout(pageId, sections => sections.map(section => {
      if (section.id !== sectionId) return section;
      updated = { ...section, ...updates };
      return updated;
    }));
    return updated;
  },

  reorderSections(pageId: Page, ids: string[]) {
    return editLayout(pageId, sections => {
      const ranks = new Map(ids.map((id,index) => [id,index]));
      const ordered = sections.filter(item => ranks.has(item.id)).sort((a,b) => ranks.get(a.id)! - ranks.get(b.id)!);
      let next = 0;
      return [...sections].sort((a,b) => a.order - b.order)
        .map(item => ranks.has(item.id) ? ordered[next++] : item).map((item,index) => ({...item, order:index + 1}));
    }).catch(reportLayoutFailure);
  },

  reorderPageBuilderSections(pageId: Page, ids: string[]) { return this.reorderSections(pageId, ids); },
  toggleVisibility(pageId: Page, sectionId: string) {
    return editLayout(pageId, sections => sections.map(item=>item.id===sectionId?{...item,visible:!item.visible}:item)).catch(reportLayoutFailure);
  },
  addSection(pageId: Page, section: PageSection) {
    return editLayout(pageId, sections => [...sections, section]).catch(reportLayoutFailure);
  },
  async addSectionsAndConfigure(pageId: Page, newSections: PageSection[], replaceLegacyBody?: boolean) {
    await changeLayouts(configs => {
      const exists = configs.some(config => config.pageId === pageId);
      if (!exists) {
        return [...configs, { pageId, pageName: String(pageId), replaceLegacyBody, sections: newSections }];
      }
      return configs.map(config => config.pageId === pageId ? {
        ...config,
        replaceLegacyBody: replaceLegacyBody !== undefined ? replaceLegacyBody : config.replaceLegacyBody,
        sections: [...config.sections, ...newSections],
      } : config);
    });
  },
  async setPageReplaceLegacyBody(pageId: Page, replaceLegacyBody: boolean) {
    await changeLayouts(configs => {
      const exists = configs.some(config => config.pageId === pageId);
      if (!exists) {
        return [...configs, { pageId, pageName: String(pageId), replaceLegacyBody, sections: [] }];
      }
      return configs.map(config => config.pageId === pageId ? { ...config, replaceLegacyBody } : config);
    });
  },
};

function changeLayouts(update: (configs: PageConfig[]) => PageConfig[]) {
  const operation = layoutWrites.catch(() => undefined).then(async () => {
    await sectionService.initialize();
    const configs = update(structuredClone(sectionService.getConfigs()));
    await cmsApi.put('layout', 'main', configs, 'publish');
    setSavedConfigs(configs);
    sectionService.notify();
  });
  layoutWrites = operation;
  return operation;
}

function editLayout(pageId: Page, update: (sections: PageSection[]) => PageSection[]) {
  return changeLayouts(configs => {
    if (!configs.some(config => config.pageId === pageId)) {
      return [...configs, { pageId, sections:update([]) } as PageConfig];
    }
    return configs.map(config => config.pageId === pageId ? { ...config, sections:update(config.sections) } : config);
  });
}

function reportLayoutFailure(error: unknown) {
  window.dispatchEvent(new CustomEvent('prio-cms-error', { detail: error instanceof Error ? error.message : 'Page layout could not be saved.' }));
}

if (typeof window !== 'undefined') {
  window.addEventListener('prio-layout-changed', () => {
    void sectionService.initialize(true).catch(() => undefined);
  });
}
