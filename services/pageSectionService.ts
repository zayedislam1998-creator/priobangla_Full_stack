import { cmsApi, subscribeCms } from './cmsApi';
import type { DisplayLoadStrategy } from '../domain/media';
import type { MobileLayoutConfig } from '../domain/mobileLayout';

export type SectionType =
  | 'video_gallery'
  | 'image_grid'
  | 'image_slider'
  | 'banner'
  | 'tabs'
  | 'medical_support_project';

export interface MedicalProjectConfig {
  eyebrow: string;
  summary: string;
  organizationTitle: string;
  organizationDescription: string;
  benefits: string[];
  coverImageUrl: string;
  cardFrontUrl: string;
  cardBackUrl: string;
  downloadUrl: string;
  requestButtonLabel: string;
  approvalMode: 'automatic' | 'manual';
}

export interface TabConfig {
  id: string;
  label: string;
  videoUrls: string[];
}

export interface PageSection {
  id: string;
  title: string;
  type: SectionType;
  /** e.g. 'home' | 'about' | 'events' | 'gallery' */
  page: string;
  /** Unique key within the page, e.g. 'home_video_gallery'. Auto-derived from page+type. */
  slot: string;
  status: 'active' | 'draft';
  order: number;

  // ── Media sources (direct — no intermediary album layer needed) ──
  /** Album IDs from Media Manager (optional). Each album's items are resolved at render time. */
  albumIds: string[];
  /** Direct file IDs from Media Manager (optional). */
  fileIds: string[];
  /** External video/image URLs (YouTube, Facebook, etc.). */
  videoUrls: string[];

  // ── Simple flat settings (no nested behavior object) ──
  style: string;
  aspect?: string;
  maxItems: number;
  mobileLayout?: MobileLayoutConfig;
  /** Shared media policy for standalone page sections. */
  loadStrategy?: DisplayLoadStrategy;
  /** Master switch for automatic movement such as tab cycling. */
  autoplay?: boolean;

  // ── Tab & Playlist Extensions ──
  playlistStyle?: 'general' | 'tabs';
  tabs?: TabConfig[];
  autoPlayTabs?: boolean;
  featuredUrls?: string[];
  visibleTabsLimit?: number;
  project?: MedicalProjectConfig;

  updatedBy?: string;
  updatedAt?: unknown;
}

export type SectionInput = Omit<PageSection, 'id' | 'updatedBy' | 'updatedAt'> & { id?: string };

const SECTION_CHANGED = 'prio-page-sections-changed';
const sectionsByPage = new Map<string, PageSection[]>();
const ordered = (items: PageSection[]) => items.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

export const pageSectionService = {
  readCache(page: string): PageSection[] { return structuredClone(sectionsByPage.get(page) ?? []); },
  writeCache(page: string, sections: PageSection[]): void { sectionsByPage.set(page, structuredClone(sections)); },

  async listByPage(page: string): Promise<PageSection[]> {
    const items = ordered((await cmsApi.list<PageSection>('sections')).filter(item => item.page === page));
    this.writeCache(page, items);
    return items;
  },

  subscribeByPage(page: string, onChange: (sections: PageSection[]) => void, onError?: (error: Error) => void) {
    return subscribeCms(() => this.listByPage(page), onChange, onError, SECTION_CHANGED);
  },

  async listAll(): Promise<PageSection[]> { return ordered(await cmsApi.list<PageSection>('sections', true)); },

  async save(input: SectionInput): Promise<string> {
    const id = input.id ?? crypto.randomUUID();
    await cmsApi.put('sections', id, { ...input, id }, input.status === 'active' ? 'publish' : 'unpublish');
    window.dispatchEvent(new Event(SECTION_CHANGED));
    return id;
  },

  async remove(id: string): Promise<void> {
    await cmsApi.remove('sections', id);
    window.dispatchEvent(new Event(SECTION_CHANGED));
  },
};

export const makeSlot = (page: string, type: SectionType): string => `${page}_${type}`;

export const PAGE_OPTIONS = [
  { value: 'home', label: 'Home Page' },
  { value: 'registration', label: 'Registration Page' },
  { value: 'events', label: 'Events Page' },
  { value: 'gallery', label: 'Gallery Page' },
  { value: 'projects', label: 'Projects Page' },
  { value: 'our-teams', label: 'Our Teams Page' },
  { value: 'about', label: 'About Us Page' },
  { value: 'contact', label: 'Contact Page' },
  { value: 'donate', label: 'Donate Page' },
  { value: 'become-volunteer', label: 'Become A Volunteer' },
  { value: 'sponsor-registration', label: 'Sponsor Registration' },
  { value: 'vendor-registration', label: 'Vendor Registration' },
  { value: 'performance-registration', label: 'Performance Registration' },
  { value: 'upcoming-events', label: 'Upcoming Events' },
  { value: 'recent-events', label: 'Recent Events' },
  { value: 'imld-2026', label: 'IMLD 2026' },
  { value: 'events-2026', label: 'Events 2026' },
  { value: 'events-2025', label: 'Events 2025' },
  { value: 'events-2024', label: 'Events 2024' },
  { value: 'events-2023', label: 'Events 2023' },
  { value: 'events-2022', label: 'Events 2022' },
  { value: 'photo-gallery', label: 'Photo Gallery' },
  { value: 'video-gallery', label: 'Video Gallery' },
  { value: 'book-publications', label: 'Book Publications' },
  { value: 'medical-support', label: 'Medical Support Page' },
  { value: 'management-team', label: 'Management Team' },
  { value: 'executive-team', label: 'Executive Team' },
  { value: 'media-executive-team', label: 'Media Executive Team' },
  { value: 'festival-operation-team', label: 'Festival Operation Team' },
  { value: 'technical-team', label: 'Technical Team' },
  { value: 'professional-photography-team', label: 'Professional Photography Team' },
  { value: 'publication-editorial-board', label: 'Publication Editorial Board' },
  { value: 'advisory-members', label: 'Advisory Members' },
  { value: 'about-priobangla', label: 'About PrioBangla' },
  { value: 'our-awards', label: 'Our Awards' },
  { value: 'our-partners', label: 'Our Partners' },
  { value: 'faqs', label: 'FAQs' },
];

export const SECTION_TYPE_META: Record<SectionType, { label: string; desc: string; defaultStyle: string }> = {
  video_gallery: { label: 'Video Gallery', desc: 'YouTube / Facebook video playlist', defaultStyle: 'modern-playlist' },
  image_grid:    { label: 'Image Grid',    desc: 'Responsive photo grid',             defaultStyle: 'bento' },
  image_slider:  { label: 'Image Slider',  desc: 'Auto-scrolling photo carousel',     defaultStyle: 'classic' },
  banner:        { label: 'Banner',        desc: 'Full-width promotional banner',     defaultStyle: 'cinematic' },
  tabs:          { label: 'Tabbed Gallery',desc: 'Albums displayed as tabs',          defaultStyle: 'glass-pills' },
  medical_support_project: { label: 'Medical Support Project', desc: 'Project details, request form and card assets', defaultStyle: 'compact-project' },
};
