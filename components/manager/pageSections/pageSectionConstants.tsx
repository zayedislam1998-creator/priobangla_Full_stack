import React from 'react';
import { BookOpen, Film, Grid, Image as ImageIcon, Layers, LayoutTemplate } from 'lucide-react';
import { PAGE_OPTIONS, SECTION_TYPE_META, makeSlot, type SectionInput, type SectionType } from '../../../services/pageSectionService';
import { Page } from '../../../types';

export const TYPE_ICONS: Record<SectionType, React.ReactNode> = {
  video_gallery: <Film size={18} />,
  image_grid:    <Grid size={18} />,
  image_slider:  <ImageIcon size={18} />,
  banner:        <LayoutTemplate size={18} />,
  tabs:          <Layers size={18} />,
  medical_support_project: <BookOpen size={18} />,
};

export const PAGE_LABELS: Record<string, string> = Object.fromEntries(PAGE_OPTIONS.map(p => [p.value, p.label]));
export const PAGE_CATEGORIES = [
  {
    id: 'visual',
    label: 'Visual Pages',
    description: 'Visual storytelling and gadget-composed pages. Home is 100% CMS section-driven; other visual pages are being migrated to CMS gadgets.',
    pages: ['home', 'imld-2026', 'about', 'about-priobangla', 'our-awards', 'our-partners', 'faqs', 'book-publications'],
  },
  {
    id: 'collections',
    label: 'Collection & Portal',
    description: 'Database-driven listing portals (Projects, Events, Gallery, Teams). Sections added here render above the live directory.',
    pages: ['projects', 'medical-support', 'events', 'gallery', 'photo-gallery', 'video-gallery', 'our-teams'],
  },
  {
    id: 'actions',
    label: 'Action & Forms',
    description: 'Interactive registration, donation, and contact workflows. Sections added here render above the main form.',
    pages: ['registration', 'become-volunteer', 'sponsor-registration', 'vendor-registration', 'performance-registration', 'donate', 'contact'],
  },
  {
    id: 'filtered',
    label: 'Filtered Sub-Views',
    description: 'Category- and year-filtered views of Events and Teams. They work automatically without custom sections.',
    pages: [
      'upcoming-events', 'recent-events', 'events-2026', 'events-2025', 'events-2024', 'events-2023', 'events-2022',
      'management-team', 'executive-team', 'media-executive-team', 'festival-operation-team',
      'technical-team', 'professional-photography-team', 'publication-editorial-board', 'advisory-members',
    ],
  },
] as const;
export type PageCategoryId = typeof PAGE_CATEGORIES[number]['id'];

export const PAGE_KIND_LABELS: Record<string, string> = {
  home: 'Full CMS',
  'imld-2026': 'Visual',
  about: 'Visual',
  'about-priobangla': 'Visual',
  'our-awards': 'Visual',
  'our-partners': 'Visual',
  faqs: 'Visual',
  'book-publications': 'Visual',
  projects: 'Collection',
  'medical-support': 'Project',
  events: 'Collection',
  gallery: 'Portal',
  'photo-gallery': 'Collection',
  'video-gallery': 'Collection',
  'our-teams': 'Collection',
  registration: 'Form',
  'become-volunteer': 'Form',
  'sponsor-registration': 'Form',
  'vendor-registration': 'Form',
  'performance-registration': 'Form',
  donate: 'Action',
  contact: 'Form',
  'upcoming-events': 'Filtered',
  'recent-events': 'Filtered',
  'events-2026': 'Filtered',
  'events-2025': 'Filtered',
  'events-2024': 'Filtered',
  'events-2023': 'Filtered',
  'events-2022': 'Filtered',
  'management-team': 'Filtered',
  'executive-team': 'Filtered',
  'media-executive-team': 'Filtered',
  'festival-operation-team': 'Filtered',
  'technical-team': 'Filtered',
  'professional-photography-team': 'Filtered',
  'publication-editorial-board': 'Filtered',
  'advisory-members': 'Filtered',
};

export const PAGE_ROLE_HINTS: Record<PageCategoryId, { badge: string; tone: string }> = {
  visual: { badge: 'Visual Page', tone: 'bg-orange-50 text-orange-700 border-orange-200' },
  collections: { badge: 'Collection Portal', tone: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  actions: { badge: 'Action / Form', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  filtered: { badge: 'Filtered View', tone: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const PAGE_VALUE_TO_PAGE: Record<string, Page> = {
  home: Page.HOME,
  registration: Page.REGISTRATION,
  events: Page.EVENTS,
  gallery: Page.GALLERY,
  projects: Page.PROJECTS,
  'our-teams': Page.OUR_TEAMS,
  about: Page.ABOUT_US,
  contact: Page.CONTACT,
  donate: Page.DONATE,
  'become-volunteer': Page.BECOME_VOLUNTEER,
  'sponsor-registration': Page.SPONSOR_REG,
  'vendor-registration': Page.VENDOR_REG,
  'performance-registration': Page.PERFORMANCE_REG,
  'upcoming-events': Page.UPCOMING_EVENTS,
  'recent-events': Page.RECENT_EVENTS,
  'imld-2026': Page.IMLD_2026,
  'events-2026': Page.EVENTS_2026,
  'events-2025': Page.EVENTS_2025,
  'events-2024': Page.EVENTS_2024,
  'events-2023': Page.EVENTS_2023,
  'events-2022': Page.EVENTS_2022,
  'photo-gallery': Page.PHOTO_GALLERY,
  'video-gallery': Page.VIDEO_GALLERY,
  'book-publications': Page.BOOK_PUBLICATIONS,
  'medical-support': Page.MEDICAL_SUPPORT,
  'management-team': Page.MANAGEMENT_TEAM,
  'executive-team': Page.EXECUTIVE_TEAM,
  'media-executive-team': Page.MEDIA_EXECUTIVE_TEAM,
  'festival-operation-team': Page.FESTIVAL_OPERATION_TEAM,
  'technical-team': Page.TECHNICAL_TEAM,
  'professional-photography-team': Page.PROFESSIONAL_PHOTOGRAPHY_TEAM,
  'publication-editorial-board': Page.PUBLICATION_EDITORIAL_BOARD,
  'advisory-members': Page.ADVISORY_MEMBERS,
  'about-priobangla': Page.ABOUT_PRIOBANGLA,
  'our-awards': Page.OUR_AWARDS,
  'our-partners': Page.OUR_PARTNERS,
  faqs: Page.FAQS,
};

export const STYLE_OPTIONS: Record<SectionType, { value: string; label: string }[]> = {
  video_gallery: [
    { value: 'modern-playlist',  label: 'Modern Playlist (Featured + list)' },
    { value: 'cinematic-grid',   label: 'Cinematic Grid (hover play)' },
    { value: 'horizontal-reel',  label: 'Horizontal Carousel Reel' },
    { value: 'bento-showcase',   label: 'Bento Grid Showcase' },
  ],
  image_grid: [
    { value: 'bento',   label: 'Bento / Pinterest' },
    { value: 'masonry', label: 'Masonry (waterfall)' },
    { value: 'columns', label: 'Columns (uniform)' },
  ],
  image_slider: [
    { value: 'classic',       label: 'Classic Clean' },
    { value: 'glassmorphism', label: 'Glassmorphism' },
    { value: 'cinematic',     label: 'Cinematic 3D' },
  ],
  banner: [
    { value: 'compact',   label: 'Compact strip' },
    { value: 'cinematic', label: 'Cinematic banner' },
    { value: 'hero',      label: 'Large hero' },
  ],
  tabs: [
    { value: 'glass-pills',      label: 'Modern pills' },
    { value: 'modern-underline', label: 'Minimal underline' },
    { value: 'segmented',        label: 'Segmented control' },
  ],
  medical_support_project: [{ value: 'compact-project', label: 'Compact Project Layout' }],
};

// ─────────────────────────────────────────────
// Default form values
// ─────────────────────────────────────────────

export const blankForm = (): Omit<SectionInput, 'id'> => ({
  title: '',
  type: 'video_gallery',
  page: 'home',
  slot: makeSlot('home', 'video_gallery'),
  status: 'active',
  order: 0,
  albumIds: [],
  fileIds: [],
  videoUrls: [],
  style: SECTION_TYPE_META.video_gallery.defaultStyle,
  maxItems: 12,
  loadStrategy: 'viewport',
  autoplay: true,
  playlistStyle: 'general',
  tabs: [{ id: 'all', label: 'All', videoUrls: [] }],
  autoPlayTabs: false,
  featuredUrls: [],
  visibleTabsLimit: 4,
  project: {
    eyebrow: 'Community Assistance Program', summary: 'A practical community resource with a simple request and card-download process.',
    organizationTitle: 'Program information', organizationDescription: 'Add company, partner, eligibility and usage information here.',
    benefits: ['Simple request process', 'Bilingual support', 'Printable wallet card'], coverImageUrl: '', cardFrontUrl: '', cardBackUrl: '', downloadUrl: '',
    requestButtonLabel: 'Request Card', approvalMode: 'automatic',
  },
});
