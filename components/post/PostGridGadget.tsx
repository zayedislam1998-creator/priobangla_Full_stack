import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Clock, FileText } from 'lucide-react';
import type { PostRecord } from '../../domain/posts';
import {
  normalizePostGadgetMobile,
  type PostGadgetConfig,
  type PostGadgetRegionId,
  type PostGadgetSource,
} from '../../domain/postGadgets';
import { mobileGridColsClass, mobileItemBudget, type MobileLayoutConfig } from '../../domain/mobileLayout';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { useNavigation } from '../../lib/NavigationContext';
import { postEngine } from '../../services/postEngine';
import { postGadgetChangeEvent, postGadgetEngine } from '../../services/postGadgetEngine';
import { MobileSwipeCarousel } from '../ui/MobileSwipeCarousel';

const regionIds: PostGadgetRegionId[] = [
  'leftPrimary', 'leftSecondary', 'centerPrimary',
  'centerSecondary', 'rightPrimary', 'rightSecondary',
];

const publishedAt = (post: PostRecord) => post.publishAt?.getTime() || 0;
const matchesSource = (post: PostRecord, source: PostGadgetSource): boolean => {
  const value = source.value.trim().toLowerCase();
  if (source.mode === 'featured') return post.featured;
  if (source.mode === 'category') {
    return !value || [post.categoryId, post.categoryName, post.categorySlug]
      .some(item => item.toLowerCase() === value);
  }
  if (source.mode === 'tag') return !value || post.tags.some(tag => tag.toLowerCase() === value);
  return true;
};

const selectPosts = (posts: PostRecord[], source: PostGadgetSource): PostRecord[] => (
  [...posts]
    .filter(post => matchesSource(post, source))
    .sort((a, b) => publishedAt(b) - publishedAt(a))
    .slice(0, Math.max(1, source.limit))
);

const fallbackGradients = [
  'from-slate-950 via-slate-700 to-orange-500',
  'from-indigo-950 via-blue-700 to-cyan-400',
  'from-emerald-950 via-teal-700 to-lime-400',
  'from-rose-950 via-fuchsia-700 to-orange-400',
];

const PostImage: React.FC<{ post: PostRecord; className?: string }> = ({ post, className = '' }) => (
  <div className={`relative overflow-hidden bg-gradient-to-br ${fallbackGradients[Math.abs(post.title.length) % fallbackGradients.length]} ${className}`}>
    {post.featuredImageUrl
      ? <img src={post.featuredImageUrl} alt={post.featuredImageAlt || post.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-105"/>
      : <div className="absolute inset-0 grid place-items-center opacity-35"><FileText size={38}/></div>}
  </div>
);

const Meta: React.FC<{ post: PostRecord; inverse?: boolean }> = ({ post, inverse }) => (
  <div className={`flex flex-wrap items-center gap-2 text-[10px] font-bold ${inverse ? 'text-white/70' : 'text-slate-400'}`}>
    <span>{post.authorName || 'Editorial Desk'}</span><span>•</span>
    <span className="inline-flex items-center gap-1"><Clock size={11}/>{post.readingMinutes} min</span>
  </div>
);

const LeadCard: React.FC<{ post?: PostRecord; showMetadata: boolean; onOpen?: (slug: string) => void }> = ({ post, showMetadata, onOpen }) => {
  if (!post) return null;
  return <article onClick={() => onOpen?.(post.slug)} className="group relative min-h-[320px] cursor-pointer overflow-hidden rounded-2xl bg-slate-900 text-white">
    <PostImage post={post} className="absolute inset-0 h-full w-full"/>
    <div className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-transparent"/>
    <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7">
      <span className="rounded-md bg-orange-600 px-2 py-1 text-[10px] font-black uppercase tracking-wider">{post.categoryName || post.format}</span>
      <h3 className="mt-3 text-2xl font-black leading-tight group-hover:text-orange-300 sm:text-4xl">{post.title}</h3>
      {showMetadata && <div className="mt-3"><Meta post={post} inverse/></div>}
    </div>
  </article>;
};

const CompactList: React.FC<{ title: string; posts: PostRecord[]; accent: string; showMetadata: boolean; onOpen?: (slug: string) => void }> = ({ title, posts, accent, showMetadata, onOpen }) => (
  <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
    <h3 className="px-4 py-3 text-base font-black text-white" style={{ backgroundColor: accent }}>{title}</h3>
    <div className="divide-y divide-slate-100 px-3">
      {posts.map(post => <article key={post.id} onClick={() => onOpen?.(post.slug)} className="group flex cursor-pointer gap-3 py-3">
        <PostImage post={post} className="h-16 w-20 shrink-0 rounded-lg"/>
        <div className="min-w-0"><p className="line-clamp-2 text-sm font-black leading-5 text-slate-800 group-hover:text-orange-600">{post.title}</p>{showMetadata && <div className="mt-1"><Meta post={post}/></div>}</div>
      </article>)}
    </div>
  </section>
);

const StoryGrid: React.FC<{ posts: PostRecord[]; showMetadata: boolean; columns?: string; mobile?: MobileLayoutConfig; isMobile?: boolean; onOpen?: (slug: string) => void }> = ({ posts, showMetadata, columns = 'sm:grid-cols-2', mobile, isMobile = false, onOpen }) => {
  const renderCard = (post: PostRecord, compact = false) => (
    <article key={post.id} onClick={() => onOpen?.(post.slug)} className="group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl sm:rounded-2xl border border-slate-200 bg-white">
      <PostImage post={post} className="aspect-[16/9] w-full shrink-0"/>
      <div className={compact ? 'p-2.5 sm:p-4' : 'p-4'}>
        <p className="text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-orange-600">{post.categoryName || post.format}</p>
        <h3 className={`mt-1 line-clamp-2 font-black text-slate-900 group-hover:text-orange-600 ${compact ? 'text-xs leading-snug sm:text-base sm:leading-6' : 'text-base leading-6'}`}>{post.title}</h3>
        {showMetadata && <div className="mt-1.5 sm:mt-2"><Meta post={post}/></div>}
      </div>
    </article>
  );

  if (isMobile && mobile) {
    if (mobile.mode === 'slider' && posts.length > 1) {
      return (
        <MobileSwipeCarousel columns={mobile.columns} gapClass="gap-2.5" ariaLabel="Stories">
          {posts.map(post => renderCard(post, true))}
        </MobileSwipeCarousel>
      );
    }
    const limit = mobileItemBudget(mobile.columns, mobile.rows, posts.length);
    return (
      <div className={`grid ${mobileGridColsClass(mobile.columns)} gap-2.5`}>
        {posts.slice(0, limit).map(post => renderCard(post, mobile.columns >= 2))}
      </div>
    );
  }

  return (
    <div className={`grid gap-3 ${columns}`}>
      {posts.map(post => renderCard(post, false))}
    </div>
  );
};

const AdBanner: React.FC<{ config: PostGadgetConfig }> = ({ config }) => {
  if (!config.ad.enabled) return null;
  const body = <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-700 via-violet-600 to-orange-500 px-5 py-4 text-white">
    {config.ad.imageUrl && <img src={config.ad.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30"/>}
    <div className="relative flex items-center justify-between gap-4">
      <div><p className="text-[9px] font-black uppercase tracking-[0.22em] text-white/70">{config.ad.eyebrow}</p><h3 className="mt-1 text-lg font-black">{config.ad.title}</h3></div>
      {config.ad.linkUrl && <ArrowUpRight className="shrink-0"/>}
    </div>
  </div>;
  return config.ad.linkUrl
    ? <a href={config.ad.linkUrl} target={config.ad.openNewTab ? '_blank' : undefined} rel={config.ad.openNewTab ? 'noreferrer' : undefined}>{body}</a>
    : body;
};

export const PostGridGadget: React.FC<{ config: PostGadgetConfig; posts: PostRecord[] }> = ({ config, posts }) => {
  const { onNavigatePath } = useNavigation();
  const isMobile = useIsMobileViewport();
  const mobile = normalizePostGadgetMobile(config);
  const openArticle = (slug: string) => onNavigatePath('/articles/' + encodeURIComponent(slug));
  const content = useMemo(() => Object.fromEntries(regionIds.map(id => [id, selectPosts(posts, config.regions[id])])) as Record<PostGadgetRegionId, PostRecord[]>, [config, posts]);
  const mobileRailLimit = isMobile && mobile.rows > 0 ? Math.max(2, mobile.rows * 2) : 99;
  const sideLeft = <div className="space-y-3"><CompactList title={config.regions.leftPrimary.title} posts={content.leftPrimary.slice(0, mobileRailLimit)} accent={config.accentColor} showMetadata={config.showMetadata} onOpen={openArticle}/><CompactList title={config.regions.leftSecondary.title} posts={content.leftSecondary.slice(0, mobileRailLimit)} accent="#172033" showMetadata={config.showMetadata} onOpen={openArticle}/></div>;
  const sideRight = <div className="space-y-3"><CompactList title={config.regions.rightPrimary.title} posts={content.rightPrimary.slice(0, mobileRailLimit)} accent="#172033" showMetadata={config.showMetadata} onOpen={openArticle}/><CompactList title={config.regions.rightSecondary.title} posts={content.rightSecondary.slice(0, mobileRailLimit)} accent={config.accentColor} showMetadata={config.showMetadata} onOpen={openArticle}/></div>;
  const lead = <LeadCard post={content.centerPrimary[0] || posts[0]} showMetadata={config.showMetadata} onOpen={openArticle}/>;
  const stories = <StoryGrid posts={content.centerSecondary} showMetadata={config.showMetadata} mobile={mobile} isMobile={isMobile} onOpen={openArticle}/>;

  if (isMobile) {
    return (
      <div className="w-full space-y-3 px-2 py-2" style={{ backgroundColor: config.backgroundColor }}>
        {lead}
        <AdBanner config={config}/>
        {stories}
        {sideLeft}
        {sideRight}
      </div>
    );
  }

  if (config.design === 'magazine') return <div className="w-full p-0" style={{ backgroundColor: config.backgroundColor }}>
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.55fr)_minmax(260px,.75fr)]">{lead}<div className="space-y-3">{sideRight}</div></div>
    <div className="mt-3"><AdBanner config={config}/></div>
    <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(240px,.7fr)_minmax(0,1.6fr)]">{sideLeft}{stories}</div>
  </div>;

  if (config.design === 'bento') return <div className="w-full p-0" style={{ backgroundColor: config.backgroundColor }}>
    <div className="grid gap-3 xl:grid-cols-[minmax(230px,.68fr)_minmax(0,1.5fr)_minmax(230px,.68fr)]">{sideLeft}<div className="space-y-3">{lead}<AdBanner config={config}/>{stories}</div>{sideRight}</div>
  </div>;

  if (config.design === 'portal') return <div className="w-full p-0" style={{ backgroundColor: config.backgroundColor }}>
    <div className="grid gap-3 lg:grid-cols-3">{sideLeft}<div className="space-y-3 lg:col-span-2">{lead}<AdBanner config={config}/><div className="grid gap-3 lg:grid-cols-2">{stories}{sideRight}</div></div></div>
  </div>;

  return <div className="w-full p-0" style={{ backgroundColor: config.backgroundColor }}>
    <div className="grid gap-3 xl:grid-cols-[minmax(230px,.72fr)_minmax(0,1.7fr)_minmax(230px,.72fr)]">
      {sideLeft}<div className="space-y-3">{lead}<AdBanner config={config}/>{stories}</div>{sideRight}
    </div>
  </div>;
};

export const HomePostGrid: React.FC<{ instanceId?: string }> = ({ instanceId }) => {
  const [config, setConfig] = useState<PostGadgetConfig | null>(null);
  const [posts, setPosts] = useState<PostRecord[]>([]);
  useEffect(() => {
    let mounted = true;
    const load = async () => {
      const [nextConfig, nextPosts] = await Promise.all([postGadgetEngine.get(instanceId), postEngine.listPublic(80)]);
      if (mounted) { setConfig(nextConfig?.status === 'active' ? nextConfig : null); setPosts(nextPosts); }
    };
    const refresh = () => { void load().catch(() => { if (mounted) { setConfig(null); setPosts([]); } }); };
    refresh();
    window.addEventListener(postGadgetChangeEvent, refresh);
    return () => { mounted = false; window.removeEventListener(postGadgetChangeEvent, refresh); };
  }, [instanceId]);
  return config && posts.length ? <PostGridGadget config={config} posts={posts}/> : null;
};
