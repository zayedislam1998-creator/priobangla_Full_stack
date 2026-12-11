import { normalizeMobileLayout, type MobileLayoutConfig } from './mobileLayout.ts';

export type ContentGadgetKind = 'text-section' | 'page-banner';
export type ContentGadgetTheme = 'white' | 'light' | 'dark' | 'brand';
export type ContentGadgetAlign = 'left' | 'center';
export type ContentGadgetColumns = 1 | 2 | 3 | 4;

export interface ContentGadgetCard {
  id: string;
  badge?: string;
  title: string;
  text: string;
  ctaLabel?: string;
  ctaLink?: string;
}

export interface ContentGadgetConfig {
  id: string;
  instanceCode: string;
  name: string;
  kind: ContentGadgetKind;
  status: 'active' | 'inactive';
  theme: ContentGadgetTheme;
  align: ContentGadgetAlign;
  eyebrow: string;
  title: string;
  subtitle: string;
  body: string;
  bgImageUrl: string;
  ctaLabel: string;
  ctaLink: string;
  ctaNewTab: boolean;
  columns: ContentGadgetColumns;
  mobile: MobileLayoutConfig;
  cards: ContentGadgetCard[];
  updatedAt: string;
}

export const DEFAULT_CONTENT_MOBILE_LAYOUT: MobileLayoutConfig = {
  mode: 'grid',
  columns: 2,
  rows: 0,
};

const text = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);

export const formatContentGadgetCode = (kind: ContentGadgetKind, sequence: number): string => {
  const prefix = kind === 'page-banner' ? 'P-BANNER' : 'T-CONTENT';
  return `${prefix}-${String(Math.max(1, Math.trunc(sequence))).padStart(3, '0')}`;
};

export const createContentGadgetConfig = (
  kind: ContentGadgetKind = 'text-section',
  sequence = 1,
  overrides: Partial<ContentGadgetConfig> = {},
): ContentGadgetConfig => ({
  id: `${kind === 'page-banner' ? 'page-banner' : 'text-section'}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  instanceCode: formatContentGadgetCode(kind, sequence),
  name: kind === 'page-banner' ? `Page Banner ${sequence}` : `Text Section ${sequence}`,
  kind,
  status: 'active',
  theme: kind === 'page-banner' ? 'dark' : 'white',
  align: 'center',
  eyebrow: '',
  title: kind === 'page-banner' ? 'Page Title' : 'Section Heading',
  subtitle: kind === 'page-banner' ? 'A concise subtitle describing this page.' : '',
  body: kind === 'text-section' ? 'Write your page content here. Changes publish live across all open tabs.' : '',
  bgImageUrl: kind === 'page-banner' ? '/images/prio-bangla-logo-cutout.png' : '',
  ctaLabel: '',
  ctaLink: '',
  ctaNewTab: false,
  columns: 2,
  mobile: { ...DEFAULT_CONTENT_MOBILE_LAYOUT },
  cards: [],
  updatedAt: new Date().toISOString(),
  ...overrides,
});

export const normalizeContentGadgetConfig = (
  value: unknown,
  sequence = 1,
): ContentGadgetConfig => {
  const source = value && typeof value === 'object' ? (value as Partial<ContentGadgetConfig>) : {};
  const kind: ContentGadgetKind = source.kind === 'page-banner' ? 'page-banner' : 'text-section';
  const fallback = createContentGadgetConfig(kind, sequence);
  const rawTheme = source.theme;
  const theme: ContentGadgetTheme =
    rawTheme === 'light' || rawTheme === 'dark' || rawTheme === 'brand' || rawTheme === 'white'
      ? rawTheme
      : fallback.theme;
  const rawCols = Number(source.columns);
  const columns: ContentGadgetColumns =
    rawCols === 1 || rawCols === 2 || rawCols === 3 || rawCols === 4 ? (rawCols as ContentGadgetColumns) : 2;
  const rawCards: unknown[] = Array.isArray(source.cards) ? source.cards : [];
  const cards: ContentGadgetCard[] = rawCards
    .filter((item): item is Partial<ContentGadgetCard> => Boolean(item && typeof item === 'object'))
    .slice(0, 12)
    .map((card, idx) => ({
      id: text(card.id, `card-${idx + 1}`),
      badge: text(card.badge).slice(0, 80),
      title: text(card.title).slice(0, 200),
      text: text(card.text).slice(0, 2000),
      ctaLabel: text(card.ctaLabel).slice(0, 80),
      ctaLink: text(card.ctaLink).slice(0, 500),
    }));

  return {
    id: text(source.id, fallback.id),
    instanceCode: text(source.instanceCode, fallback.instanceCode),
    name: text(source.name, fallback.name),
    kind,
    status: source.status === 'inactive' ? 'inactive' : 'active',
    theme,
    align: source.align === 'left' ? 'left' : 'center',
    eyebrow: text(source.eyebrow).slice(0, 120),
    title: text(source.title, fallback.title).slice(0, 240),
    subtitle: text(source.subtitle).slice(0, 500),
    body: text(source.body).slice(0, 10_000),
    bgImageUrl: text(source.bgImageUrl).slice(0, 1000),
    ctaLabel: text(source.ctaLabel).slice(0, 80),
    ctaLink: text(source.ctaLink).slice(0, 500),
    ctaNewTab: source.ctaNewTab === true,
    columns,
    mobile: normalizeMobileLayout(source.mobile, DEFAULT_CONTENT_MOBILE_LAYOUT, [1, 2]),
    cards,
    updatedAt: text(source.updatedAt, fallback.updatedAt),
  };
};

export interface LegacyPageSeed {
  pageKey: string;
  banner: { title: string; subtitle: string; eyebrow?: string };
  content: {
    eyebrow?: string;
    title: string;
    subtitle?: string;
    body?: string;
    columns: ContentGadgetColumns;
    cards: Array<{ title: string; text: string; badge?: string }>;
  };
}

/**
 * Exact text extracted from legacy hardcoded components so the owner can
 * convert any Visual / Info page into live editable CMS gadgets in one click
 * without losing a single word of existing copy.
 */
export const LEGACY_PAGE_SEEDS: Record<string, LegacyPageSeed> = {
  about: {
    pageKey: 'about',
    banner: { eyebrow: 'About Prio Bangla', title: 'Our Story', subtitle: 'A legacy of culture and community.' },
    content: {
      eyebrow: 'Who We Are',
      title: 'Mission & Vision',
      subtitle: 'Prio Bangla is a tax-exempt 501(c)3 non-profit organization based in Arlington, Virginia.',
      body: 'Preserving Bangla language, arts, music, and cultural heritage through inclusive community festivals, educational programs, and civic partnerships.',
      columns: 2,
      cards: [
        { badge: 'Core Value', title: 'Authentic Value', text: 'We maintain the highest standards of cultural authenticity.' },
        { badge: 'Core Value', title: 'Equity for All', text: 'Promoting arts equity across all communities.' },
      ],
    },
  },
  'about-priobangla': {
    pageKey: 'about-priobangla',
    banner: { eyebrow: 'Organization', title: 'About PrioBangla', subtitle: 'Community arts, heritage programs and civic collaboration rooted in Bangla culture.' },
    content: {
      eyebrow: 'Overview',
      title: 'About PrioBangla',
      subtitle: 'Community arts, heritage programs and civic collaboration rooted in Bangla culture.',
      columns: 2,
      cards: [
        { title: 'Who We Are', text: 'Prio Bangla is a community arts organization connecting families, artists and cultural leaders.' },
        { title: 'What We Do', text: 'We organize cultural events, language celebrations, exhibitions, youth programs and community partnerships.' },
      ],
    },
  },
  'our-awards': {
    pageKey: 'our-awards',
    banner: { eyebrow: 'Honors', title: 'Our Awards', subtitle: 'Recognition for cultural service, volunteer leadership and community impact.' },
    content: {
      eyebrow: 'Recognition',
      title: 'Our Awards',
      subtitle: 'Recognition for cultural service, volunteer leadership and community impact.',
      columns: 2,
      cards: [
        { title: 'Community Excellence', text: 'Celebrating contributors whose service strengthens cultural identity and public engagement.' },
        { title: 'Arts & Heritage', text: 'Honoring programs that preserve language, music, visual arts and intergenerational learning.' },
      ],
    },
  },
  'our-partners': {
    pageKey: 'our-partners',
    banner: { eyebrow: 'Collaboration', title: 'Our Partners', subtitle: 'Organizations and supporters who help us deliver meaningful cultural programs.' },
    content: {
      eyebrow: 'Partnerships',
      title: 'Our Partners',
      subtitle: 'Organizations and supporters who help us deliver meaningful cultural programs.',
      columns: 2,
      cards: [
        { title: 'Civic Partners', text: 'We collaborate with public agencies, schools and community organizations.' },
        { title: 'Creative Partners', text: 'Artists, educators, sponsors and volunteers help bring each program to life.' },
      ],
    },
  },
  faqs: {
    pageKey: 'faqs',
    banner: { eyebrow: 'Help Center', title: 'FAQs', subtitle: 'Quick answers about programs, participation, sponsorship and volunteering.' },
    content: {
      eyebrow: 'Frequently Asked Questions',
      title: 'Common Questions',
      subtitle: 'Quick answers about programs, participation, sponsorship and volunteering.',
      columns: 2,
      cards: [
        { title: 'How can I join?', text: 'Use the registration menu to volunteer, sponsor, perform or support upcoming programs.' },
        { title: 'How do I contact the team?', text: 'Use the contact page for general questions, partnership requests and event inquiries.' },
      ],
    },
  },
  'imld-2026': {
    pageKey: 'imld-2026',
    banner: { eyebrow: '21st February', title: 'IMLD 2026', subtitle: 'Celebrating the 21st February: International Mother Language Day.' },
    content: {
      eyebrow: 'Global Heritage',
      title: 'Preserving the Soul of Humanity.',
      body: 'International Mother Language Day honors the sacrifice made by students in Bangladesh in 1952, who gave their lives for the right to speak their mother tongue.',
      columns: 3,
      cards: [
        { badge: '25+ Languages', title: 'Multilingual Education', text: 'Promoting multilingual education worldwide.' },
        { badge: '100+ Volunteers', title: 'Endangered Languages', text: 'Supporting endangered and indigenous languages.' },
        { badge: '15+ Performances', title: 'Cultural Bridges', text: 'Building bridges across diverse cultural communities.' },
      ],
    },
  },
  'book-publications': {
    pageKey: 'book-publications',
    banner: { eyebrow: 'Publications', title: 'Book Publications', subtitle: 'Publication projects, cultural writing and learning materials.' },
    content: {
      eyebrow: 'Editorial Archive',
      title: 'Book Publications',
      subtitle: 'Publication projects, cultural writing and learning materials.',
      columns: 3,
      cards: [
        { title: 'Editorial Work', text: 'Organize publications, contributors and release information.' },
        { title: 'Community Stories', text: 'Feature heritage stories and creative writing from the community.' },
        { title: 'Archive Ready', text: 'Manage and expand cultural publication releases directly from the CMS.' },
      ],
    },
  },
  'become-volunteer': {
    pageKey: 'become-volunteer',
    banner: { eyebrow: 'Get Involved', title: 'Volunteer Registration', subtitle: 'Join Prio Bangla as a volunteer and support community programs.' },
    content: {
      eyebrow: 'Volunteer Paths',
      title: 'How You Can Help',
      columns: 3,
      cards: [
        { title: 'Event Support', text: 'Help with guest services, staging, registration and cultural programs.' },
        { title: 'Creative Teams', text: 'Support media, photography, content and outreach.' },
        { title: 'Community Service', text: 'Stay connected with future volunteer opportunities.' },
      ],
    },
  },
  'sponsor-registration': {
    pageKey: 'sponsor-registration',
    banner: { eyebrow: 'Partnerships', title: 'Sponsor Registration', subtitle: 'Partner with Prio Bangla to support arts, culture and community impact.' },
    content: {
      eyebrow: 'Sponsorship Benefits',
      title: 'Partner With Us',
      columns: 3,
      cards: [
        { title: 'Program Sponsorship', text: 'Support cultural events, exhibitions and education programs.' },
        { title: 'Community Visibility', text: 'Connect your organization with a vibrant community audience.' },
        { title: 'Partnership Path', text: 'Sponsor forms and package details can be updated right here.' },
      ],
    },
  },
  'vendor-registration': {
    pageKey: 'vendor-registration',
    banner: { eyebrow: 'Marketplace', title: 'Vendor Registration', subtitle: 'Register interest for cultural fairs, food stalls and community marketplaces.' },
    content: {
      eyebrow: 'Vendor Info',
      title: 'Exhibit at Our Festivals',
      columns: 3,
      cards: [
        { title: 'Vendor Booths', text: 'Share food, crafts, services or cultural products.' },
        { title: 'Event Coordination', text: 'Prepare booth details and participation requirements.' },
        { title: 'Easy Updates', text: 'Update booth guidelines and registration links live from the CMS.' },
      ],
    },
  },
  'performance-registration': {
    pageKey: 'performance-registration',
    banner: { eyebrow: 'Stage & Arts', title: 'Performance Registration', subtitle: 'Artists and performers can prepare to participate in future cultural programs.' },
    content: {
      eyebrow: 'Performers',
      title: 'Showcase Your Art',
      columns: 3,
      cards: [
        { title: 'Music & Dance', text: 'Register performances for community stages and cultural showcases.' },
        { title: 'Spoken Word', text: 'Support poetry, storytelling and language celebration.' },
        { title: 'Program Review', text: 'Share audition details and stage timelines directly from the CMS.' },
      ],
    },
  },
};
