import { emitCmsSync } from './cmsApi.ts';
import { localRequest } from './libraryApi.ts';
import type { PostDraft, PostRecord, PostRevision, PostTaxonomy } from '../domain/posts';

type TaxonomyKind = 'categories' | 'tags';

export interface PostEngineAdapter {
  readonly storageMode: string;
  listAdmin(): Promise<PostRecord[]>;
  getAdmin(postId: string): Promise<PostRecord | null>;
  listPublic(pageSize?: number): Promise<PostRecord[]>;
  getPublicBySlug(slug: string): Promise<PostRecord | null>;
  save(draft: PostDraft, postId?: string): Promise<string>;
  archive(post: PostRecord): Promise<void>;
  duplicate(post: PostRecord): Promise<string>;
  remove(postId: string): Promise<void>;
  listRevisions(postId: string): Promise<PostRevision[]>;
  listTaxonomies(kind: TaxonomyKind): Promise<PostTaxonomy[]>;
  saveTaxonomy(kind: TaxonomyKind, input: Omit<PostTaxonomy, 'id' | 'createdAt' | 'updatedAt' | 'postCount'> & { id?: string }): Promise<string>;
  removeTaxonomy(kind: TaxonomyKind, taxonomyId: string): Promise<void>;
}

export const slugifyPost = (value: string): string => value
  .normalize('NFKD')
  .toLowerCase()
  .trim()
  .replace(/[^\p{L}\p{N}]+/gu, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 120);

export const estimateReadingMinutes = (draft: Pick<PostDraft, 'blocks'>): number => {
  const words = draft.blocks.flatMap(block => [
    block.text || '',
    ...(block.items || []),
    block.caption || '',
  ]).join(' ').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
};

export const validatePostDraft = (draft: PostDraft): string[] => {
  const errors: string[] = [];
  if (draft.title.trim().length < 4) errors.push('Title must contain at least 4 characters.');
  if (!slugifyPost(draft.slug || draft.title)) errors.push('A valid URL slug is required.');
  if (draft.excerpt.trim().length < 20) errors.push('Excerpt must contain at least 20 characters.');
  if (!draft.blocks.some(block => (block.text || '').trim() || (block.items || []).some(Boolean) || block.url)) {
    errors.push('Post content cannot be empty.');
  }
  if (draft.status === 'published' && !draft.publishAt) errors.push('Published posts require a publication date.');
  if ((draft.seo.metaTitle || draft.title).length > 70) errors.push('SEO title should not exceed 70 characters.');
  if ((draft.seo.metaDescription || draft.excerpt).length > 170) errors.push('SEO description should not exceed 170 characters.');
  return errors;
};

function revivePost(post: PostRecord): PostRecord {
  return { ...post, publishAt: post.publishAt ? new Date(post.publishAt) : null, createdAt: post.createdAt ? new Date(post.createdAt) : null, updatedAt: post.updatedAt ? new Date(post.updatedAt) : null };
}

export const postEngine: PostEngineAdapter = {
  storageMode: 'postgresql',
  async listAdmin() { return (await localRequest<PostRecord[]>('/api/posts/manage')).map(revivePost); },
  async getAdmin(id) { const post = await localRequest<PostRecord | null>('/api/posts/manage/' + id); return post && revivePost(post); },
  async listPublic(limit = 24) { return (await localRequest<PostRecord[]>('/api/posts?limit=' + limit)).map(revivePost); },
  async getPublicBySlug(slug) { const post = await localRequest<PostRecord | null>('/api/posts/published/' + encodeURIComponent(slug)); return post && revivePost(post); },
  async save(draft, id) {
    const savedId = await localRequest<string>('/api/posts/manage' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', draft);
    emitCmsSync('prio-post-gadgets-changed');
    emitCmsSync('prio-posts-changed');
    return savedId;
  },
  async archive(post) { await this.save({ ...post, status: 'archived' }, post.id); },
  duplicate(post) { return this.save({ ...post, title: post.title + ' (Copy)', slug: post.slug.slice(0, 100) + '-copy-' + crypto.randomUUID().slice(0, 8), status: 'draft', publishAt: null, revision: 0 }); },
  async remove(id) {
    await localRequest('/api/posts/manage/' + id, 'DELETE');
    emitCmsSync('prio-post-gadgets-changed');
    emitCmsSync('prio-posts-changed');
  },
  async listRevisions(id) {
    const revisions = await localRequest<PostRevision[]>('/api/posts/manage/' + id + '/revisions');
    return revisions.map(item => ({...item, savedAt:item.savedAt ? new Date(item.savedAt) : null, snapshot:{...item.snapshot, publishAt:item.snapshot.publishAt ? new Date(item.snapshot.publishAt) : null}}));
  },
  listTaxonomies(kind) { return localRequest('/api/posts/taxonomy/' + kind); },
  async saveTaxonomy(kind, input) {
    const savedId = await localRequest<string>('/api/posts/taxonomy/' + kind, 'POST', input);
    emitCmsSync('prio-post-gadgets-changed');
    emitCmsSync('prio-posts-changed');
    return savedId;
  },
  async removeTaxonomy(kind, id) {
    await localRequest('/api/posts/taxonomy/' + kind + '/' + id, 'DELETE');
    emitCmsSync('prio-post-gadgets-changed');
    emitCmsSync('prio-posts-changed');
  },
};
