import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Calendar, Clock, FileText, Search, Share2, UserRound } from 'lucide-react';
import type { PostBlock, PostRecord } from '../domain/posts';
import { postEngine } from '../services/postEngine';
import { sectionService } from '../services/sectionService';
import type { PageConfig } from '../types';
import { Page } from '../types';
import { PageLayoutRenderer } from './PageLayoutRenderer';
import { PageBanner } from './PageContent';
import SectionHeader from './ui/SectionHeader';

const formatDate = (date: Date | null) => date
  ? new Intl.DateTimeFormat('en-US', { dateStyle: 'long' }).format(date)
  : '';

const PostBlocks: React.FC<{ blocks: PostBlock[] }> = ({ blocks }) => <div className="space-y-6">
  {blocks.map(block => {
    if (block.type === 'heading') return block.level === 3
      ? <h3 key={block.id} className="pt-2 text-2xl font-black text-slate-950">{block.text}</h3>
      : <h2 key={block.id} className="pt-3 text-3xl font-black text-slate-950">{block.text}</h2>;
    if (block.type === 'quote') return <blockquote key={block.id} className="rounded-r-2xl border-l-4 border-orange-500 bg-orange-50 px-6 py-5 text-xl font-semibold italic leading-8 text-slate-700">{block.text}</blockquote>;
    if (block.type === 'list') {
      const Element = block.ordered ? 'ol' : 'ul';
      return <Element key={block.id} className={`space-y-2 pl-7 text-lg leading-8 text-slate-700 ${block.ordered ? 'list-decimal' : 'list-disc'}`}>{(block.items || []).filter(Boolean).map((item, index) => <li key={index}>{item}</li>)}</Element>;
    }
    if (block.type === 'image') return block.url ? <figure key={block.id}><img src={block.url} alt={block.alt || ''} className="max-h-[720px] w-full rounded-2xl object-cover"/>{block.caption && <figcaption className="mt-2 text-center text-xs text-slate-500">{block.caption}</figcaption>}</figure> : null;
    if (block.type === 'embed') return <a key={block.id} href={block.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border bg-slate-50 p-4 text-sm font-black text-blue-700">Open embedded resource <ArrowRight size={15}/></a>;
    if (block.type === 'divider') return <hr key={block.id} className="border-slate-200"/>;
    return <p key={block.id} className="whitespace-pre-wrap text-base sm:text-lg leading-7 sm:leading-9 text-slate-700">{block.text}</p>;
  })}
</div>;

const ArticleDetail: React.FC<{ post: PostRecord; onBack: () => void }> = ({ post, onBack }) => <article className="bg-white">
  <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
    <button onClick={onBack} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-black text-slate-600 hover:border-orange-200 hover:text-orange-700"><ArrowLeft size={14}/>All writing</button>
    <header className="mx-auto mt-5 sm:mt-8 max-w-4xl text-center">
      <p className="text-[10px] sm:text-xs font-black uppercase tracking-[0.2em] text-orange-600">{post.categoryName || post.format}</p>
      <h1 className="mt-2.5 sm:mt-4 text-2xl font-black leading-tight text-slate-950 sm:text-4xl lg:text-6xl">{post.title}</h1>
      <p className="mx-auto mt-3 sm:mt-5 max-w-3xl text-sm sm:text-lg leading-6 sm:leading-8 text-slate-500">{post.excerpt}</p>
      <div className="mt-4 sm:mt-6 flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-[11px] sm:text-xs font-bold text-slate-500">
        <span className="inline-flex items-center gap-1.5"><UserRound size={14}/>{post.authorName}</span>
        <span className="inline-flex items-center gap-1.5"><Calendar size={14}/>{formatDate(post.publishAt)}</span>
        <span className="inline-flex items-center gap-1.5"><Clock size={14}/>{post.readingMinutes} min read</span>
      </div>
    </header>
    {post.featuredImageUrl && <img src={post.featuredImageUrl} alt={post.featuredImageAlt} className="mt-9 max-h-[620px] w-full rounded-3xl object-cover shadow-sm"/>}
    <div className="mx-auto mt-10 max-w-3xl"><PostBlocks blocks={post.blocks}/>{post.tags.length > 0 && <div className="mt-10 flex flex-wrap gap-2 border-t pt-5">{post.tags.map(tag => <span key={tag} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-black text-slate-600">#{tag}</span>)}</div>}{post.allowSharing && <button onClick={() => navigator.share?.({ title: post.title, text: post.excerpt, url: window.location.href })} className="mt-5 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-black text-slate-600"><Share2 size={14}/>Share article</button>}</div>
  </div>
</article>;

export const ArticleGrid: React.FC<{ articleSlug?: string | null; onOpenArticle?: (slug: string | null) => void }> = ({ articleSlug = null, onOpenArticle }) => {
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [selected, setSelected] = useState<PostRecord | null>(null);
  const [loadingSlug, setLoadingSlug] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  useEffect(() => {
    let active = true;
    const load = () => {
      postEngine.listPublic(36).then(list => { if (active) setPosts(list); }).catch(() => undefined);
    };
    load();
    window.addEventListener('prio-posts-changed', load);
    return () => { active = false; window.removeEventListener('prio-posts-changed', load); };
  }, []);
  useEffect(() => {
    if (!articleSlug) {
      setSelected(null);
      setLoadingSlug(false);
      return;
    }
    let active = true;
    const loadSlug = (showSpinner: boolean) => {
      if (showSpinner) setLoadingSlug(true);
      postEngine.getPublicBySlug(articleSlug)
        .then(post => { if (active) setSelected(post); })
        .catch(() => { if (active && showSpinner) setSelected(null); })
        .finally(() => { if (active && showSpinner) setLoadingSlug(false); });
    };
    loadSlug(true);
    const onPostsChanged = () => loadSlug(false);
    window.addEventListener('prio-posts-changed', onPostsChanged);
    return () => { active = false; window.removeEventListener('prio-posts-changed', onPostsChanged); };
  }, [articleSlug]);
  const categories = useMemo(() => Array.from(new Set(posts.map(post => post.categoryName).filter(Boolean))), [posts]);
  const filtered = useMemo(() => posts.filter(post => {
    const term = search.trim().toLowerCase();
    return (category === 'all' || post.categoryName === category)
      && (!term || [post.title, post.excerpt, post.authorName, post.tags.join(' ')].join(' ').toLowerCase().includes(term));
  }), [posts, search, category]);

  if (loadingSlug) return <div className="py-12 text-center text-sm font-semibold text-slate-500">Loading article…</div>;
  if (selected) return <ArticleDetail post={selected} onBack={() => { setSelected(null); onOpenArticle?.(null); }}/>;
  return <div className="space-y-5">
    <SectionHeader eyebrow="Editorial" title="Latest writing from Prio Bangla" description="Long-form reflections, news, announcements and community stories."/>
    <div className="flex flex-col sm:flex-row gap-2 rounded-xl border bg-white p-2">
      <label className="relative min-w-0 flex-1"><Search className="absolute left-3 top-2.5 text-slate-400" size={15}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search writing" className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs sm:text-sm font-semibold outline-none focus:border-orange-400"/></label>
      <select value={category} onChange={event => setCategory(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm font-bold text-slate-600"><option value="all">All categories</option>{categories.map(item => <option key={item} value={item}>{item}</option>)}</select>
    </div>
    {filtered.length === 0 ? <div className="rounded-2xl border border-dashed bg-slate-50 px-5 py-14 text-center"><FileText className="mx-auto text-slate-300" size={36}/><h2 className="mt-3 text-lg font-black text-slate-700">No published posts yet</h2><p className="mt-1 text-sm text-slate-400">The Post Engine is ready; published content will appear after a permanent storage adapter is connected.</p></div> : <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">{filtered.map(post => <article key={post.id} onClick={() => { setSelected(post); onOpenArticle?.(post.slug); }} className="group flex cursor-pointer flex-col overflow-hidden rounded-xl sm:rounded-2xl border bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className="aspect-[16/10] overflow-hidden bg-slate-100">{post.featuredImageUrl ? <img src={post.featuredImageUrl} alt={post.featuredImageAlt} className="h-full w-full object-cover transition duration-500 group-hover:scale-105"/> : <div className="grid h-full place-items-center"><FileText className="text-slate-300" size={24}/></div>}</div>
      <div className="flex flex-1 flex-col p-2.5 sm:p-5"><div className="flex items-center justify-between gap-1 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-orange-600"><span className="truncate">{post.categoryName || post.format}</span><span className="shrink-0 text-slate-400">{post.readingMinutes}m</span></div><h2 className="mt-1.5 sm:mt-2 line-clamp-2 text-xs sm:text-xl font-black leading-snug text-slate-950">{post.title}</h2><p className="mt-1 sm:mt-2 line-clamp-2 sm:line-clamp-3 text-[10.5px] sm:text-sm leading-relaxed text-slate-500">{post.excerpt}</p><button onClick={event => { event.stopPropagation(); setSelected(post); onOpenArticle?.(post.slug); }} className="mt-auto pt-2.5 sm:pt-4 inline-flex items-center gap-1.5 text-[10.5px] sm:text-xs font-black text-orange-700">Read article <ArrowRight size={13}/></button></div>
    </article>)}</div>}
  </div>;
};

export const ArticlePage: React.FC<{ articleSlug?: string | null; onOpenArticle?: (slug: string | null) => void }> = ({ articleSlug = null, onOpenArticle }) => {
  const [pageConfig, setPageConfig] = useState<PageConfig | undefined>();
  useEffect(() => { setPageConfig(sectionService.getPageConfig(Page.ARTICLE)); }, []);
  if (!pageConfig) return null;
  return <PageLayoutRenderer pageConfig={pageConfig} renderSection={componentName => {
    if (componentName === 'PageBanner') return <PageBanner title="Perspectives" subtitle="Insights, essays, news and stories from the community." bgImage="" icon={<FileText size={28}/>}/>;
    if (componentName === 'ArticleGrid') return <ArticleGrid articleSlug={articleSlug} onOpenArticle={onOpenArticle}/>;
    return null;
  }}/>;
};
