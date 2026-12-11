import type { PostRecord } from './posts';
import { normalizeMobileLayout, type MobileLayoutConfig } from './mobileLayout';

export const DEFAULT_POST_MOBILE_LAYOUT: MobileLayoutConfig = {
  mode: 'grid',
  columns: 2,
  rows: 2,
};

export type PostGadgetDesign = 'newsroom' | 'magazine' | 'bento' | 'portal';
export type PostGadgetSourceMode = 'latest' | 'featured' | 'category' | 'tag';
export type PostGadgetRegionId = 'leftPrimary' | 'leftSecondary' | 'centerPrimary' | 'centerSecondary' | 'rightPrimary' | 'rightSecondary';

export interface PostGadgetSource {
  title: string;
  mode: PostGadgetSourceMode;
  value: string;
  limit: number;
}

export interface PostGadgetAd {
  enabled: boolean;
  eyebrow: string;
  title: string;
  imageUrl: string;
  linkUrl: string;
  openNewTab: boolean;
}

export interface PostGadgetConfig {
  id: string;
  instanceCode: string;
  name: string;
  design: PostGadgetDesign;
  status: 'active' | 'inactive';
  accentColor: string;
  backgroundColor: string;
  showMetadata: boolean;
  mobile?: MobileLayoutConfig;
  regions: Record<PostGadgetRegionId, PostGadgetSource>;
  ad: PostGadgetAd;
  updatedAt: Date;
}

const source = (title: string, mode: PostGadgetSourceMode, value = '', limit = 5): PostGadgetSource => ({
  title, mode, value, limit,
});

export const createPostGadgetConfig = (sequence = 1): PostGadgetConfig => ({
  id: sequence === 1 ? 'post-grid-default' : `post_grid_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  instanceCode: `P-GRID-${String(sequence).padStart(3, '0')}`,
  name: sequence === 1 ? 'Editorial Newsroom Grid' : `Post Grid ${sequence}`,
  design: 'newsroom',
  status: 'active',
  accentColor: '#ea580c',
  backgroundColor: '#f8fafc',
  showMetadata: true,
  mobile: { ...DEFAULT_POST_MOBILE_LAYOUT },
  regions: {
    leftPrimary: source('Latest', 'latest', '', 6),
    leftSecondary: source('Popular', 'featured', '', 4),
    centerPrimary: source('Lead Story', 'featured', '', 1),
    centerSecondary: source('Top Stories', 'latest', '', 4),
    rightPrimary: source('More News', 'latest', '', 5),
    rightSecondary: source('Community', 'category', 'Community', 4),
  },
  ad: {
    enabled: true,
    eyebrow: 'Partner message',
    title: 'Banner advertisement or campaign link',
    imageUrl: '',
    linkUrl: '',
    openNewTab: true,
  },
  updatedAt: new Date(),
});

export const normalizePostGadgetMobile = (config?: Partial<PostGadgetConfig> | null): MobileLayoutConfig => (
  normalizeMobileLayout(config?.mobile, DEFAULT_POST_MOBILE_LAYOUT, [1, 2])
);

const demoPost = (index: number, categoryName: string, title: string, featured = false): PostRecord => ({
  id: `demo-post-${index}`,
  title,
  slug: `demo-post-${index}`,
  excerpt: 'A concise editorial summary appears here to demonstrate the complete post gadget layout.',
  format: index % 3 === 0 ? 'news' : 'article',
  status: 'published',
  categoryId: categoryName.toLowerCase(),
  categoryName,
  categorySlug: categoryName.toLowerCase(),
  tags: index % 2 ? ['community'] : ['featured'],
  blocks: [],
  featuredMediaId: '',
  featuredImageUrl: '',
  featuredImageAlt: title,
  authorId: 'preview',
  authorName: index % 2 ? 'Editorial Desk' : 'Staff Reporter',
  publishAt: new Date(Date.now() - index * 3_600_000),
  featured,
  allowSharing: true,
  seo: { metaTitle: title, metaDescription: '', focusKeyword: '', canonicalUrl: '', socialImageUrl: '', noIndex: false },
  readingMinutes: 2 + (index % 5),
  revision: 1,
  createdAt: new Date(),
  updatedAt: new Date(),
});

export const POST_GADGET_DEMO_POSTS: PostRecord[] = [
  demoPost(1, 'International', 'Community leaders gather for a landmark cultural initiative', true),
  demoPost(2, 'Community', 'Local artists bring language and heritage stories to life'),
  demoPost(3, 'Events', 'Annual festival program announces its complete new schedule', true),
  demoPost(4, 'Culture', 'A new generation reconnects with music, art and identity'),
  demoPost(5, 'International', 'Global partners expand support for community programs'),
  demoPost(6, 'Community', 'Volunteers launch a neighborhood learning campaign'),
  demoPost(7, 'Events', 'Special report: behind the scenes of the cultural showcase'),
  demoPost(8, 'Culture', 'Writers and performers share stories across generations'),
  demoPost(9, 'International', 'Regional organizations join the collaborative network'),
  demoPost(10, 'Community', 'Youth-led projects create meaningful local impact'),
  demoPost(11, 'Events', 'Photo story captures the highlights of a memorable evening'),
  demoPost(12, 'Culture', 'Editorial: preserving heritage through modern storytelling'),
];
