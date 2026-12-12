import { cmsApi } from './cmsApi';
import { HeroData, SiteEvent, TeamMember, TeamTab, TeamTabGroup, SiteText, HeaderFooterConfig, MenusConfig, MenuItem, NestedNavItem, Page, QuickActionCard, SiteMainConfig } from "../types";
import { normalizeMobileLayout, type MobileLayoutConfig } from '../domain/mobileLayout';

export const DEFAULT_TEAM_MOBILE_LAYOUT: MobileLayoutConfig = {
  mode: 'grid',
  columns: 2,
  rows: 2,
};

import { defaultNavItems } from '../lib/navConfig';

const defaultHero: HeroData = {
  titleLine1: "Celebrate Art.",
  titleLine2: "Preserve Culture.",
  subtitle: "Promoting cultural equity and arts in Arlington, Virginia.",
  bgImage: "/images/prio-bangla-logo-cutout.png"
};

const convertNestedToMenuItems = (items: NestedNavItem[]): MenuItem[] => {
  return items.map(item => ({
    label: item.label,
    page: item.page,
    url: item.url,
    children: item.children ? convertNestedToMenuItems(item.children) : undefined
  }));
};

const defaultHeaderFooter: HeaderFooterConfig = {
  headerStyle: 'classic',
  siteName: 'Prio Bangla Inc.',
  siteTagline: 'Arts, Culture and Humanity',
  announcementEnabled: true,
  announcementText: 'This site is under development',
  footerText: '© 2026 Prio Bangla. All rights reserved.',
  socialLinks: {
    facebook: 'https://facebook.com/priobangla',
    twitter: 'https://twitter.com/priobangla',
    instagram: 'https://instagram.com/priobangla'
  }
};

const normalizeHeaderFooter = (value?: Partial<HeaderFooterConfig> | null): HeaderFooterConfig => ({
  ...defaultHeaderFooter,
  ...value,
  siteName: value?.siteName?.trim() || defaultHeaderFooter.siteName,
  siteTagline: value?.siteTagline?.trim() || defaultHeaderFooter.siteTagline,
  announcementEnabled: value?.announcementEnabled !== false,
  announcementText: value?.announcementText?.trim() || defaultHeaderFooter.announcementText,
  socialLinks: {
    ...defaultHeaderFooter.socialLinks,
    ...value?.socialLinks,
  },
});

const defaultQuickActions: QuickActionCard[] = [
  { id: 'project-one', title: 'Coming Soon', description: 'Exciting new community project in development. Full program details will be announced soon.', page: Page.HOME, imageUrl: '', enabled: true },
  { id: 'project-two', title: 'Coming Soon', description: 'Exciting new community project in development. Full program details will be announced soon.', page: Page.HOME, imageUrl: '', enabled: true },
  { id: 'project-three', title: 'Coming Soon', description: 'Exciting new community project in development. Full program details will be announced soon.', page: Page.HOME, imageUrl: '', enabled: true },
  { id: 'project-four', title: 'Coming Soon', description: 'Exciting new community project in development. Full program details will be announced soon.', page: Page.HOME, imageUrl: '', enabled: true },
  { id: 'medical-support', title: 'Free Prescription Drug', description: 'A community health initiative providing medical discount cards and healthcare support.', page: Page.MEDICAL_SUPPORT, imageUrl: '/images/projects/medical-discount-card/modern-prio-bangla-concept-v1.png', enabled: true },
];

const defaultMenus: MenusConfig = {
  activeHeaderMenu: 'main_header_menu',
  activeFooterMenu: 'main_footer_menu',
  menusList: [
    {
      menuId: 'main_header_menu',
      menuName: 'Main Header Navigation',
      items: convertNestedToMenuItems(defaultNavItems)
    },
    {
      menuId: 'main_footer_menu',
      menuName: 'Main Footer Navigation',
      items: [
        { label: 'Home', page: Page.HOME },
        { label: 'About Us', page: Page.ABOUT_US },
        { label: 'Contact', page: Page.CONTACT }
      ]
    }
  ]
};

const defaultTeamRoles = ['President', 'Vice President', 'General Secretary', 'Treasurer', 'Coordinator', 'Executive Member', 'Advisor'];

const defaultTeamCategories = ['Management Team', 'Executive Team', 'Media Executive Team', 'Festival Operation Team', 'Technical Team', 'Professional Photography Team', 'Publication Editorial Board', 'Advisory Members'];

const defaultTexts: SiteText[] = [
    { id: 'txt1', section: 'About Us', key: 'about_subtitle', label: 'Banner Subtitle', content: 'A legacy of culture and community.' },
    { id: 'txt30', section: 'Shared', key: 'gallery_title', label: 'Gallery Title', content: 'Unity in Diversity' }
];

export const normalizeTeamTabsAutoplaySpeed = (value: unknown): number => {
  const speed = Number(value);
  if (!Number.isFinite(speed)) return 6;
  return Math.min(30, Math.max(2, Math.round(speed)));
};

const defaults = {
  hero: defaultHero,
  texts: defaultTexts,
  headerFooter: defaultHeaderFooter,
  quickActions: defaultQuickActions,
  menus: defaultMenus,
  team: {
    rows: [] as TeamMember[], groups: [] as TeamTabGroup[], columns: 4,
    mobileLayout: { ...DEFAULT_TEAM_MOBILE_LAYOUT } as MobileLayoutConfig,
    roles: defaultTeamRoles, categories: defaultTeamCategories,
    design: 'design1' as 'design1' | 'design2', autoplay: false, speed: 6,
  },
};
type Settings = typeof defaults;
type Key = keyof Settings;
let settings = structuredClone(defaults);
let initialized: Promise<void> | undefined;
const listeners = new Set<() => void>();
let writes: Promise<unknown> = Promise.resolve();
const value = <K extends Key>(key: K) => settings[key];

function publish<K extends Key>(key: K, change: (previous: Settings[K]) => Settings[K]) {
  const operation = writes.catch(() => undefined).then(async () => {
    await contentService.initialize();
    const next = change(structuredClone(settings[key]));
    await cmsApi.put('site', key, { key, value: next }, 'publish');
    settings[key] = next;
    contentService.notify();
    return next;
  });
  writes = operation;
  return operation;
}

const team = (update: (previous: Settings['team']) => Settings['team']) => publish('team', update).then(() => undefined);
const unique = (items: string[]) => [...new Set(items.map(item => item.trim()).filter(Boolean))];
const memberId = () => crypto.randomUUID();

export const contentService = {
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  notify() { listeners.forEach(listener => listener()); },
  startRealtimeSubscriptions(): void {},
  stopRealtimeSubscriptions(): void {},

  initializeCritical(force?: boolean) { return this.initialize(force); },

  initialize(force = false): Promise<void> {
    if (force) initialized = undefined;
    return initialized ??= cmsApi.list<{key: Key; value: unknown}>('site').then(rows => {
      const next = structuredClone(defaults);
      for (const row of rows) {
        if (Object.hasOwn(next, row.key)) Object.assign(next, { [row.key]: row.value });
      }
      next.headerFooter = normalizeHeaderFooter(next.headerFooter);
      next.team = {
        ...defaults.team,
        ...next.team,
        mobileLayout: normalizeMobileLayout(next.team?.mobileLayout, DEFAULT_TEAM_MOBILE_LAYOUT, [1, 2]),
      };
      settings = next;
      this.notify();
    }).catch(error => { initialized = undefined; throw error; });
  },

  getHero: () => value('hero'),
  async updateHero(data: HeroData) { await publish('hero', () => data); },
  getEvents(): SiteEvent[] { return []; },
  async addEvent(_event: Omit<SiteEvent, 'id'>) { throw new Error('Manage events in the Events workspace.'); },
  async updateEvent(_event: SiteEvent) { throw new Error('Manage events in the Events workspace.'); },
  async deleteEvent(_id: string) { throw new Error('Manage events in the Events workspace.'); },
  getTeams: () => value('team').rows,
  getTeamTabGroups: () => value('team').groups,
  updateTeamTabGroups: (groups: TeamTabGroup[]) => team(previous => ({...previous, groups})),
  getTeamGridColumns: () => value('team').columns,
  updateTeamGridColumns: (columns: number) => team(previous => ({...previous, columns})),
  getTeamMobileLayout: (): MobileLayoutConfig => value('team').mobileLayout,
  updateTeamMobileLayout: (mobileLayout: MobileLayoutConfig) => team(previous => ({
    ...previous,
    mobileLayout: normalizeMobileLayout(mobileLayout, DEFAULT_TEAM_MOBILE_LAYOUT, [1, 2]),
  })),
  getTeamRoles: () => value('team').roles,
  getTeamCategories: () => value('team').categories,
  addTeamRole: (role: string) => team(previous => ({...previous, roles:unique([...previous.roles, role])})),
  addTeamCategory: (category: string) => team(previous => ({...previous, categories:unique([...previous.categories, category])})),
  renameTeamRole: (oldRole: string, newRole: string) => team(previous => ({...previous,
    roles: unique(previous.roles.map(role => role === oldRole ? newRole : role)),
    rows: previous.rows.map(row => row.role === oldRole ? {...row, role:newRole} : row),
  })),
  renameTeamCategory: (oldCategory: string, newCategory: string) => team(previous => ({...previous,
    categories: unique(previous.categories.map(category => category === oldCategory ? newCategory : category)),
    rows: previous.rows.map(row => row.category === oldCategory ? {...row, category:newCategory} : row),
  })),
  addTeamMember: (member: Omit<TeamMember, 'id'>) => team(previous => ({...previous, rows:[...previous.rows,{...member,id:memberId()}], roles:unique([...previous.roles,member.role]), categories:unique([...previous.categories,member.category])})),
  updateTeamMember: (member: TeamMember) => team(previous => ({...previous, rows:previous.rows.map(row => row.id === member.id ? member : row)})),
  deleteTeamMember: (id: string) => team(previous => ({...previous, rows:previous.rows.filter(row => row.id !== id)})),
  replaceTeamMembers: (rows: TeamMember[]) => team(previous => ({...previous, rows, roles:unique([...previous.roles,...rows.map(row=>row.role)]), categories:unique([...previous.categories,...rows.map(row=>row.category)])})),
  getTeamCardDesign: () => value('team').design,
  updateTeamCardDesign: (design: 'design1' | 'design2') => team(previous => ({...previous,design})),
  getTexts: () => value('texts'),
  updateText: (key: string, text: string) => publish('texts', previous => previous.map(item => item.key === key ? {...item, content:text} : item)),
  getHeaderFooter: () => value('headerFooter'),
  async updateHeaderFooter(data: HeaderFooterConfig) { await publish('headerFooter', () => normalizeHeaderFooter(data)); },
  getQuickActions: () => value('quickActions'),
  async updateQuickActions(data: QuickActionCard[]) { await publish('quickActions', () => data); },
  getMenus: () => value('menus'),
  async updateMenus(data: MenusConfig) { await publish('menus', () => data); },
  getTeamTabsAutoplay() { const { autoplay, speed } = value('team'); return {autoplay,speed}; },
  updateTeamTabsAutoplay: (autoplay: boolean, speed: number) => team(previous => ({...previous,autoplay,speed:normalizeTeamTabsAutoplaySpeed(speed)})),
};

if (typeof window !== 'undefined') {
  window.addEventListener('prio-site-changed', () => {
    void contentService.initialize(true).catch(() => undefined);
  });
}
