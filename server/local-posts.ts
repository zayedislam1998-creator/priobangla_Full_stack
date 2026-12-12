import type { PostBlock, PostDraft, PostRecord, PostStatus } from '../domain/posts.ts';
import { emptyPostSeo } from '../domain/posts.ts';
import { slugifyPost, estimateReadingMinutes, validatePostDraft } from '../services/postEngine.ts';
import { getDatabase } from './database.ts';
import type { Prisma } from './generated/prisma/client.ts';
import { requireLocalPermission, sameLocalOrigin } from './local-auth.ts';
import { body, id, json, MediaError, optionalId, text } from './media-http.ts';
import { bumpRevisions } from './sync-bus.ts';

const dbStatus = { draft: 'DRAFT', published: 'PUBLISHED', archived: 'ARCHIVED' } as const;
const postInclude = {
  blocks: { orderBy: { position: 'asc' as const }, include: { asset: { select: { contentRevision: true } } } },
  cover: { select: { contentRevision: true } },
  terms: { include: { term: true } },
} satisfies Prisma.PostInclude;
const mediaUrl = (id: string, rev?: number | null) =>
  '/api/library/files/' + id + '/content' + (rev && rev > 0 ? `?v=${rev}` : '');

function postView(row: Prisma.PostGetPayload<{include: typeof postInclude}>): PostRecord {
  const metadata = (row.metadata ?? {}) as Partial<PostRecord>;
  const category = row.terms.find(link => link.term.kind === 'categories')?.term;
  return {
    id: row.id, title: row.title, slug: row.slug, excerpt: row.summary ?? '', status: row.status.toLowerCase() as PostStatus,
    format: metadata.format ?? 'article', blocks: row.blocks.map(block => {
      const value = block.content as unknown as PostBlock;
      return { ...value, ...(block.assetId && { mediaId: block.assetId, url: mediaUrl(block.assetId, block.asset?.contentRevision) }) };
    }),
    featuredMediaId: row.coverId ?? '', featuredImageUrl: row.coverId ? mediaUrl(row.coverId, row.cover?.contentRevision) : metadata.featuredImageUrl ?? '',
    featuredImageAlt: metadata.featuredImageAlt ?? '', categoryId: category?.id ?? '', categoryName: category?.label ?? '', categorySlug: category?.slug ?? '',
    authorId: row.authorId, authorName: metadata.authorName ?? 'Prio Bangla',
    tags: row.terms.filter(link => link.term.kind === 'tags').map(link => link.term.label),
    publishAt: row.publishedAt, featured: metadata.featured === true, allowSharing: metadata.allowSharing !== false,
    seo: { ...emptyPostSeo(), ...metadata.seo }, readingMinutes: metadata.readingMinutes ?? 1,
    revision: metadata.revision ?? 0, createdAt: row.createdAt, updatedAt: row.updatedAt,
  };
}

function multiline(value: unknown, limit: number, label: string) {
  if (typeof value !== 'string' || value.length > limit || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)) throw new MediaError(400, 'Invalid ' + label + '.');
  return value;
}

function imageId(value: unknown, url: string) {
  const match = url.match(/^\/api\/library\/files\/([0-9a-f-]+)\/content(?:\?|$)/i);
  return optionalId(value || match?.[1]);
}

function safeUrl(value: unknown) {
  const url = text(value ?? '', 2048, 'URL', false);
  if (!url || /^\/(?!\/)[^\\]*$/.test(url) || /^https?:\/\//i.test(url)) return url;
  throw new MediaError(400, 'Use a site-relative or HTTP(S) URL.');
}

function postInput(input: Record<string,unknown>, actor: {id: string; name: string}): PostDraft {
  const status = input.status as PostStatus;
  if (!Object.hasOwn(dbStatus, status)) throw new MediaError(400, 'Invalid post status.');
  const format = input.format;
  if (format !== 'article' && format !== 'news' && format !== 'story' && format !== 'announcement') throw new MediaError(400, 'Invalid post format.');
  if (!Array.isArray(input.blocks) || input.blocks.length > 120 || !Array.isArray(input.tags) || input.tags.length > 20) throw new MediaError(400, 'Use at most 120 blocks and 20 tags.');
  const blocks: PostBlock[] = input.blocks.map(value => {
    const block = value as Partial<PostBlock> | null;
    if (!block?.type || !['paragraph','heading','quote','list','image','embed','divider'].includes(block.type)) throw new MediaError(400, 'Invalid post block.');
    if (block.items !== undefined && (!Array.isArray(block.items) || block.items.length > 100)) throw new MediaError(400, 'Invalid list block.');
    const url = safeUrl(block.url);
    const asset = block.type === 'image' ? imageId(block.mediaId, url) : null;
    return {
      id: text(block.id, 100, 'block ID'), type: block.type,
      text: multiline(block.text ?? '', 16000, 'block text'), level: block.level === 3 ? 3 : 2,
      items: block.items?.map(item => multiline(item, 1000, 'list item')) ?? [],
      ordered: block.ordered === true, mediaId: asset ?? '', url: asset ? mediaUrl(asset) : url,
      alt: text(block.alt ?? '', 500, 'alt text', false), caption: multiline(block.caption ?? '', 1000, 'caption'),
    };
  });
  const title = text(input.title, 255, 'title');
  const excerpt = multiline(input.excerpt, 2000, 'excerpt').trim();
  const slug = slugifyPost(text(input.slug || title, 255, 'slug'));
  const publishAt = input.publishAt && typeof input.publishAt === 'string' ? new Date(input.publishAt) : null;
  if (publishAt && !Number.isFinite(publishAt.getTime())) throw new MediaError(400, 'Invalid publication date.');
  const seo = (input.seo ?? {}) as Partial<PostDraft['seo']>;
  const featuredUrl = safeUrl(input.featuredImageUrl);
  const coverId = imageId(input.featuredMediaId, featuredUrl);
  const draft: PostDraft = {
    title, slug, excerpt, format, status, blocks,
    categoryId: optionalId(input.categoryId) ?? '', categoryName: '', categorySlug: '',
    tags: [...new Set(input.tags.map(tag => text(tag, 100, 'tag')))],
    featuredMediaId: coverId ?? '', featuredImageUrl: coverId ? mediaUrl(coverId) : featuredUrl,
    featuredImageAlt: text(input.featuredImageAlt ?? '', 500, 'alt text', false),
    authorId: actor.id, authorName: actor.name, publishAt, featured: input.featured === true, allowSharing: input.allowSharing !== false,
    seo: { metaTitle: text(seo.metaTitle || title, 255, 'SEO title'), metaDescription: multiline(seo.metaDescription || excerpt, 2000, 'SEO description'),
      focusKeyword: text(seo.focusKeyword ?? '', 120, 'focus keyword', false), canonicalUrl: safeUrl(seo.canonicalUrl),
      socialImageUrl: safeUrl(seo.socialImageUrl), noIndex: seo.noIndex === true },
    readingMinutes: estimateReadingMinutes({blocks}), revision: 0,
  };
  const error = validatePostDraft(draft)[0];
  if (error) throw new MediaError(400, error);
  return draft;
}

async function savePost(postId: string | null, input: Record<string,unknown>, actor: {id: string; name: string}) {
  const draft = postInput(input, actor);
  return getDatabase().$transaction(async tx => {
    let old: {id: string; authorId: string; metadata: unknown; status: string} | undefined;
    if (postId) {
      [old] = await tx.$queryRaw<{id: string; authorId: string; metadata: unknown; status: string}[]>`SELECT id, "authorId", metadata, status FROM "Post" WHERE id = ${postId}::uuid FOR UPDATE`;
      if (!old) throw new MediaError(404, 'Post was not found.');
    }
    const mediaIds = [...new Set([draft.featuredMediaId, ...draft.blocks.map(block => block.mediaId ?? '')].filter(Boolean))].sort();
    if (mediaIds.length) {
      const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "MediaAsset" WHERE id = ANY(${mediaIds}::uuid[]) AND kind = 'IMAGE' AND state = 'READY' ORDER BY id FOR UPDATE`;
      if (rows.length !== mediaIds.length) throw new MediaError(409, 'A post image is unavailable.');
    }
    const category = draft.categoryId ? await tx.taxonomyTerm.findFirst({ where: { id: draft.categoryId, kind: 'categories' } }) : null;
    if (draft.categoryId && !category) throw new MediaError(409, 'The selected category is unavailable.');
    const previous = old?.metadata as {revision?: number; authorName?: string} | undefined;
    const revision = (previous?.revision ?? 0) + 1;
    const {format, featuredImageUrl, featuredImageAlt, featured, allowSharing, seo, readingMinutes} = draft;
    const metadata = { format, featuredImageUrl, featuredImageAlt, featured, allowSharing, seo: {...seo}, readingMinutes, revision, authorName: previous?.authorName ?? actor.name };
    const data = { title: draft.title, slug: draft.slug, summary: draft.excerpt, coverId: draft.featuredMediaId || null, publishedAt: draft.publishAt, status: dbStatus[draft.status], metadata };
    const row = old ? await tx.post.update({ where: { id: old.id }, data }) : await tx.post.create({data:{...data, authorId:actor.id}});
    await tx.postBlock.deleteMany({ where: { postId: row.id } });
    await tx.postTaxonomy.deleteMany({ where: { postId: row.id } });
    const terms = new Set(category ? [category.id] : []);
    const normalizedTags = new Map(draft.tags.map(name => [slugifyPost(name), name]));
    for (const [slug, label] of [...normalizedTags].sort()) {
      if (!slug) throw new MediaError(400, 'Tag names must contain a letter or number.');
      const term = await tx.taxonomyTerm.upsert({ where: { kind_slug: { kind: 'tags', slug } }, create: { kind: 'tags', slug, label }, update: {} });
      terms.add(term.id);
    }
    if (terms.size) await tx.postTaxonomy.createMany({ data: [...terms].map(termId => ({postId:row.id,termId})) });
    if (draft.blocks.length) await tx.postBlock.createMany({ data: draft.blocks.map((block, position) => ({
      postId: row.id, assetId: block.mediaId || null, kind: block.type, position, content: block as unknown as Prisma.InputJsonValue,
    })) });
    await tx.postRevision.create({data:{postId:row.id, editorId:actor.id, version:revision,
      snapshot:{...draft, categoryName:category?.label ?? '', categorySlug:category?.slug ?? '', authorId:row.authorId, authorName:metadata.authorName, publishAt:draft.publishAt?.toISOString() ?? null, revision} as unknown as Prisma.InputJsonValue,
    }});
    await bumpRevisions(tx, ['posts', ...(draft.status === 'published' || old?.status === 'PUBLISHED' ? ['public_media'] : [])]);
    return row.id;
  }, { timeout: 15000 });
}

export async function handlePosts(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const [, , , section, key, tail, extra] = url.pathname.split('/');
    if (extra !== undefined) throw new MediaError(404, 'Post operation was not found.');
    if (req.method !== 'GET' && !sameLocalOrigin(req)) throw new MediaError(403, 'Request origin is not allowed.');
    const db = getDatabase();
    if (req.method === 'GET' && !section) {
      const take = Math.max(1, Math.min(100, Number(url.searchParams.get('limit')) || 24));
      const posts = await db.post.findMany({ where: {status:'PUBLISHED',publishedAt:{lte:new Date()}}, orderBy:[{publishedAt:'desc'},{id:'desc'}], take:Math.floor(take), include:postInclude });
      return json(200, posts.map(postView));
    }
    if (req.method === 'GET' && section === 'published' && key && !tail) {
      const row = await db.post.findFirst({ where:{slug:slugifyPost(decodeURIComponent(key)),status:'PUBLISHED',publishedAt:{lte:new Date()}}, include:postInclude });
      return json(200, row ? postView(row) : null);
    }

    const actor = await requireLocalPermission(req, ['posts']);
    if (section === 'manage') {
      const postId = optionalId(key);
      if (req.method === 'GET' && !postId) {
        const records = await db.post.findMany({ orderBy:[{updatedAt:'desc'},{id:'desc'}], include:postInclude, take:500 });
        return json(200, records.map(postView));
      }
      if (req.method === 'GET' && postId && tail === 'revisions') {
        const records = await db.postRevision.findMany({where:{postId},orderBy:{version:'desc'},take:30});
        return json(200, records.map(record => {
          const snapshot = record.snapshot as unknown as PostDraft;
          return {id:record.id, revision:record.version, title:snapshot.title, status:snapshot.status, snapshot, savedBy:record.editorId ?? '', savedAt:record.createdAt};
        }));
      }
      if (req.method === 'GET' && postId && !tail) {
        const row = await db.post.findUnique({where:{id:postId},include:postInclude});
        return json(200, row ? postView(row) : null);
      }
      if ((req.method === 'POST' && !postId || req.method === 'PUT' && postId) && !tail) {
        return json(200, await savePost(postId, await body(req, 512 * 1024), actor));
      }
      if (req.method === 'DELETE' && postId && !tail) {
        await db.$transaction(async tx => {
          await tx.post.deleteMany({where:{id:postId}});
          await bumpRevisions(tx, ['posts', 'public_media']);
        });
        return json(200, null);
      }
    }
    if (section === 'taxonomy' && (key === 'categories' || key === 'tags')) {
      if (req.method === 'GET' && !tail) {
        const terms = await db.taxonomyTerm.findMany({where:{kind:key},orderBy:{label:'asc'},include:{_count:{select:{posts:true}}}});
        return json(200,terms.map(term=>({id:term.id,name:term.label,slug:term.slug,description:term.description,color:term.color,postCount:term._count.posts,createdAt:null,updatedAt:null})));
      }
      if (req.method === 'POST' && !tail) {
        const input=await body(req);
        const label=text(input.name,160,'name'), slug=slugifyPost(text(input.slug || label,160,'slug')), termId=optionalId(input.id);
        if (label.length < 2 || !slug || !/^#[0-9a-f]{6}$/i.test(String(input.color))) throw new MediaError(400,'Choose a valid name, slug and color.');
        const data={kind:key,label,slug,description:multiline(input.description ?? '',2000,'description'),color:String(input.color)};
        const row = await db.$transaction(async tx => {
          const saved = termId ? await tx.taxonomyTerm.update({where:{id:termId,kind:key},data}) : await tx.taxonomyTerm.create({data});
          await bumpRevisions(tx, ['posts']);
          return saved;
        });
        return json(200,row.id);
      }
      if (req.method === 'DELETE' && tail) {
        const termId=id(tail);
        if (key==='categories' && await db.postTaxonomy.count({where:{termId,term:{kind:key}}})) throw new MediaError(409,'Move posts out of this category before deleting it.');
        await db.$transaction(async tx => {
          await tx.taxonomyTerm.deleteMany({where:{id:termId,kind:key}});
          await bumpRevisions(tx, ['posts']);
        });
        return json(200,null);
      }
    }
    throw new MediaError(404, 'Post operation was not found.');
  } catch(error) {
    if (error instanceof MediaError) return json(error.status,{error:error.message});
    const code=(error as {code?:string})?.code;
    if (code==='P2002'||code==='P2034') return json(409,{error:'This slug is in use or the post was updated. Check the slug and reload.'});
    if (code==='P2025') return json(404,{error:'The post record was not found.'});
    console.error('Post operation failed',code??(error as Error)?.name);
    return json(500,{error:'The posts service could not complete the request.'});
  }
}
