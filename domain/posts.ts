export type PostStatus = 'draft' | 'published' | 'archived';
export type PostFormat = 'article' | 'news' | 'story' | 'announcement';
export type PostBlockType = 'paragraph' | 'heading' | 'quote' | 'list' | 'image' | 'embed' | 'divider';

export interface PostBlock {
  id: string;
  type: PostBlockType;
  text?: string;
  level?: 2 | 3;
  items?: string[];
  ordered?: boolean;
  mediaId?: string;
  url?: string;
  alt?: string;
  caption?: string;
}

export interface PostSeo {
  metaTitle: string;
  metaDescription: string;
  focusKeyword: string;
  canonicalUrl: string;
  socialImageUrl: string;
  noIndex: boolean;
}

export interface PostRecord {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  format: PostFormat;
  status: PostStatus;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  tags: string[];
  blocks: PostBlock[];
  featuredMediaId: string;
  featuredImageUrl: string;
  featuredImageAlt: string;
  authorId: string;
  authorName: string;
  publishAt: Date | null;
  featured: boolean;
  allowSharing: boolean;
  seo: PostSeo;
  readingMinutes: number;
  revision: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export type PostDraft = Omit<PostRecord, 'id' | 'createdAt' | 'updatedAt'>;

export interface PostTaxonomy {
  id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  postCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface PostRevision {
  id: string;
  revision: number;
  title: string;
  status: PostStatus;
  snapshot: PostDraft;
  savedBy: string;
  savedAt: Date | null;
}

export const emptyPostSeo = (): PostSeo => ({
  metaTitle: '',
  metaDescription: '',
  focusKeyword: '',
  canonicalUrl: '',
  socialImageUrl: '',
  noIndex: false,
});

export const newPostBlock = (type: PostBlockType = 'paragraph'): PostBlock => ({
  id: `block_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  type,
  text: type === 'heading' ? 'Section heading' : '',
  level: 2,
  items: type === 'list' ? [''] : undefined,
  ordered: false,
});

export const createPostDraft = (authorId: string, authorName: string): PostDraft => ({
  title: '',
  slug: '',
  excerpt: '',
  format: 'article',
  status: 'draft',
  categoryId: '',
  categoryName: '',
  categorySlug: '',
  tags: [],
  blocks: [newPostBlock()],
  featuredMediaId: '',
  featuredImageUrl: '',
  featuredImageAlt: '',
  authorId,
  authorName,
  publishAt: null,
  featured: false,
  allowSharing: true,
  seo: emptyPostSeo(),
  readingMinutes: 1,
  revision: 0,
});
