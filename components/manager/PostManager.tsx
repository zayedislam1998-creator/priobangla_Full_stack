import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive, ArrowDown, ArrowLeft, ArrowUp, CalendarClock, Check, ChevronRight, Copy,
  Eye, FilePlus2, FileText, FolderTree, Image as ImageIcon, Link2, List, Loader2,
  MoreHorizontal, Plus, Quote, RotateCcw, Save, Search, Send, Settings2, Tags,
  Trash2, X,
} from 'lucide-react';
import type { User, MediaFile } from '../../types';
import {
  createPostDraft,
  newPostBlock,
  type PostBlock,
  type PostBlockType,
  type PostDraft,
  type PostRecord,
  type PostRevision,
  type PostTaxonomy,
} from '../../domain/posts';
import { MediaPicker } from '../ui/MediaPicker';
import { postEngine, slugifyPost, validatePostDraft } from '../../services/postEngine';

type NoticeType = 'success' | 'info' | 'error';
type Props = { user: User; notify: (message: string, type?: NoticeType) => void };
type Workspace = 'posts' | 'categories' | 'tags';
type EditorPanel = 'content' | 'seo' | 'settings' | 'revisions';
type MediaTarget = { kind: 'featured' } | { kind: 'block'; blockId: string };

const inputClass = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-100';
const labelClass = 'mb-1 block text-[10px] font-black uppercase tracking-[0.12em] text-slate-500';
const smallButton = 'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-black text-slate-600 transition hover:border-orange-200 hover:text-orange-700 disabled:cursor-not-allowed disabled:opacity-40';

const asDraft = (post: PostRecord): PostDraft => ({
  title: post.title,
  slug: post.slug,
  excerpt: post.excerpt,
  format: post.format,
  status: post.status,
  categoryId: post.categoryId,
  categoryName: post.categoryName,
  categorySlug: post.categorySlug,
  tags: [...post.tags],
  blocks: post.blocks.map(block => ({ ...block, items: block.items ? [...block.items] : undefined })),
  featuredMediaId: post.featuredMediaId,
  featuredImageUrl: post.featuredImageUrl,
  featuredImageAlt: post.featuredImageAlt,
  authorId: post.authorId,
  authorName: post.authorName,
  publishAt: post.publishAt,
  featured: post.featured,
  allowSharing: post.allowSharing,
  seo: { ...post.seo },
  readingMinutes: post.readingMinutes,
  revision: post.revision,
});

const publicationLabel = (post: Pick<PostDraft, 'status' | 'publishAt'>) => {
  if (post.status === 'archived') return 'Archived';
  if (post.status === 'draft') return 'Draft';
  if (post.publishAt && post.publishAt.getTime() > Date.now()) return 'Scheduled';
  return 'Published';
};

const statusTone = (label: string) => {
  if (label === 'Published') return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  if (label === 'Scheduled') return 'bg-blue-50 text-blue-700 ring-blue-200';
  if (label === 'Archived') return 'bg-slate-100 text-slate-600 ring-slate-200';
  return 'bg-amber-50 text-amber-700 ring-amber-200';
};

const dateTimeValue = (date: Date | null) => {
  if (!date) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

const formatDate = (date: Date | null) => date
  ? new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
  : 'Not set';

const countWords = (blocks: PostBlock[]) => blocks
  .flatMap(block => [block.text || '', ...(block.items || []), block.caption || ''])
  .join(' ')
  .trim()
  .split(/\s+/)
  .filter(Boolean)
  .length;

const BlockPreview: React.FC<{ blocks: PostBlock[] }> = ({ blocks }) => <div className="space-y-5">
  {blocks.map(block => {
    if (block.type === 'heading') return block.level === 3
      ? <h3 key={block.id} className="text-xl font-black text-slate-900">{block.text}</h3>
      : <h2 key={block.id} className="text-2xl font-black text-slate-900">{block.text}</h2>;
    if (block.type === 'quote') return <blockquote key={block.id} className="border-l-4 border-orange-500 bg-orange-50 px-5 py-4 text-lg font-semibold italic text-slate-700">{block.text}</blockquote>;
    if (block.type === 'list') {
      const Element = block.ordered ? 'ol' : 'ul';
      return <Element key={block.id} className={`space-y-2 pl-6 text-slate-700 ${block.ordered ? 'list-decimal' : 'list-disc'}`}>{(block.items || []).filter(Boolean).map((item, index) => <li key={index}>{item}</li>)}</Element>;
    }
    if (block.type === 'image') return block.url ? <figure key={block.id}><img src={block.url} alt={block.alt || ''} className="max-h-[620px] w-full rounded-2xl object-cover"/>{block.caption && <figcaption className="mt-2 text-center text-xs text-slate-500">{block.caption}</figcaption>}</figure> : null;
    if (block.type === 'embed') return <a key={block.id} href={block.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border bg-slate-50 p-4 text-sm font-bold text-blue-700"><Link2 size={16}/>{block.url}</a>;
    if (block.type === 'divider') return <hr key={block.id} className="border-slate-200"/>;
    return <p key={block.id} className="whitespace-pre-wrap text-base leading-8 text-slate-700">{block.text}</p>;
  })}
</div>;

const BlockEditor: React.FC<{
  block: PostBlock;
  index: number;
  total: number;
  onChange: (changes: Partial<PostBlock>) => void;
  onMove: (direction: -1 | 1) => void;
  onDelete: () => void;
  onPickMedia: () => void;
}> = ({ block, index, total, onChange, onMove, onDelete, onPickMedia }) => {
  const typeLabels: Record<PostBlockType, string> = {
    paragraph: 'Paragraph', heading: 'Heading', quote: 'Quote', list: 'List',
    image: 'Image', embed: 'Embed', divider: 'Divider',
  };
  return <div className="group rounded-xl border border-slate-200 bg-white">
    <div className="flex items-center gap-2 border-b border-slate-100 px-2 py-1.5">
      <select value={block.type} onChange={event => onChange({ ...newPostBlock(event.target.value as PostBlockType), id: block.id })} className="rounded-md border-0 bg-slate-50 px-2 py-1 text-[11px] font-black text-slate-600 outline-none">
        {Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <span className="text-[10px] font-bold text-slate-300">Block {index + 1}</span>
      <div className="ml-auto flex items-center">
        <button onClick={() => onMove(-1)} disabled={index === 0} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-20" aria-label="Move block up"><ArrowUp size={14}/></button>
        <button onClick={() => onMove(1)} disabled={index === total - 1} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-20" aria-label="Move block down"><ArrowDown size={14}/></button>
        <button onClick={onDelete} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Delete block"><Trash2 size={14}/></button>
      </div>
    </div>
    <div className="p-2.5">
      {(block.type === 'paragraph' || block.type === 'quote') && <textarea value={block.text || ''} onChange={event => onChange({ text: event.target.value })} rows={block.type === 'paragraph' ? 5 : 3} placeholder={block.type === 'quote' ? 'Quotation text' : 'Write the paragraph…'} className={`${inputClass} resize-y leading-6`}/>}
      {block.type === 'heading' && <div className="grid gap-2 sm:grid-cols-[90px_1fr]"><select value={block.level || 2} onChange={event => onChange({ level: Number(event.target.value) as 2 | 3 })} className={inputClass}><option value={2}>H2</option><option value={3}>H3</option></select><input value={block.text || ''} onChange={event => onChange({ text: event.target.value })} className={inputClass}/></div>}
      {block.type === 'list' && <div className="space-y-2">
        <label className="flex items-center gap-2 text-xs font-bold text-slate-600"><input type="checkbox" checked={Boolean(block.ordered)} onChange={event => onChange({ ordered: event.target.checked })}/> Numbered list</label>
        {(block.items || ['']).map((item, itemIndex) => <div key={itemIndex} className="flex gap-2"><input value={item} onChange={event => { const items = [...(block.items || [])]; items[itemIndex] = event.target.value; onChange({ items }); }} className={inputClass}/><button onClick={() => onChange({ items: (block.items || []).filter((_value, indexValue) => indexValue !== itemIndex) })} className="rounded-lg border px-2 text-slate-400 hover:text-rose-600"><X size={14}/></button></div>)}
        <button onClick={() => onChange({ items: [...(block.items || []), ''] })} className={smallButton}><Plus size={13}/>List item</button>
      </div>}
      {block.type === 'image' && <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
        <button onClick={onPickMedia} className="grid min-h-28 place-items-center overflow-hidden rounded-lg border border-dashed border-slate-300 bg-slate-50">{block.url ? <img src={block.url} alt="" className="h-28 w-full object-cover"/> : <span className="text-xs font-black text-slate-400">Choose media</span>}</button>
        <div className="space-y-2"><input value={block.alt || ''} onChange={event => onChange({ alt: event.target.value })} placeholder="Alternative text" className={inputClass}/><input value={block.caption || ''} onChange={event => onChange({ caption: event.target.value })} placeholder="Caption (optional)" className={inputClass}/><input value={block.url || ''} onChange={event => onChange({ url: event.target.value, mediaId: '' })} placeholder="Or image URL" className={inputClass}/></div>
      </div>}
      {block.type === 'embed' && <input value={block.url || ''} onChange={event => onChange({ url: event.target.value })} placeholder="YouTube, Facebook or external embed URL" className={inputClass}/>}
      {block.type === 'divider' && <div className="py-3"><hr className="border-slate-300"/></div>}
    </div>
  </div>;
};

const TaxonomyManager: React.FC<{
  kind: 'categories' | 'tags';
  items: PostTaxonomy[];
  onRefresh: () => Promise<void>;
  notify: Props['notify'];
}> = ({ kind, items, onRefresh, notify }) => {
  const [editing, setEditing] = useState<PostTaxonomy | null>(null);
  const [draft, setDraft] = useState({ name: '', slug: '', description: '', color: '#f97316' });
  const [busy, setBusy] = useState(false);
  const noun = kind === 'categories' ? 'Category' : 'Tag';
  const reset = () => { setEditing(null); setDraft({ name: '', slug: '', description: '', color: '#f97316' }); };
  const save = async () => {
    setBusy(true);
    try {
      await postEngine.saveTaxonomy(kind, { ...draft, id: editing?.id });
      await onRefresh(); reset(); notify(`${noun} saved.`);
    } catch (error) { notify(error instanceof Error ? error.message : `${noun} could not be saved.`, 'error'); }
    finally { setBusy(false); }
  };
  return <div className="grid gap-3 lg:grid-cols-[320px_1fr]">
    <section className="rounded-xl border bg-white p-3">
      <h2 className="text-sm font-black text-slate-900">{editing ? `Edit ${noun}` : `New ${noun}`}</h2>
      <div className="mt-3 space-y-3">
        <label><span className={labelClass}>Name</span><input value={draft.name} onChange={event => setDraft(current => ({ ...current, name: event.target.value, slug: current.slug || slugifyPost(event.target.value) }))} className={inputClass}/></label>
        <label><span className={labelClass}>Slug</span><input value={draft.slug} onChange={event => setDraft(current => ({ ...current, slug: slugifyPost(event.target.value) }))} className={inputClass}/></label>
        <label><span className={labelClass}>Description</span><textarea value={draft.description} onChange={event => setDraft(current => ({ ...current, description: event.target.value }))} rows={3} className={inputClass}/></label>
        <label><span className={labelClass}>Color</span><div className="flex gap-2"><input type="color" value={draft.color} onChange={event => setDraft(current => ({ ...current, color: event.target.value }))} className="h-10 w-12 rounded-lg border p-1"/><input value={draft.color} onChange={event => setDraft(current => ({ ...current, color: event.target.value }))} className={inputClass}/></div></label>
        <div className="flex gap-2"><button onClick={save} disabled={busy} className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-950 px-3 py-2 text-xs font-black text-white disabled:opacity-50">{busy ? <Loader2 className="animate-spin" size={14}/> : <Save size={14}/>}Save</button>{editing && <button onClick={reset} className={smallButton}>Cancel</button>}</div>
      </div>
    </section>
    <section className="overflow-hidden rounded-xl border bg-white">
      <div className="border-b px-3 py-2.5"><h2 className="text-sm font-black">{noun} library <span className="text-slate-400">({items.length})</span></h2></div>
      {items.length === 0 ? <div className="p-8 text-center text-sm font-semibold text-slate-400">No {kind} yet.</div> : <div className="divide-y">{items.map(item => <div key={item.id} className="flex items-center gap-3 px-3 py-2.5">
        <span className="h-8 w-1 rounded-full" style={{ backgroundColor: item.color }}/>
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-black">{item.name}</p><p className="truncate text-[11px] text-slate-400">/{item.slug} · {item.postCount} posts</p></div>
        <button onClick={() => { setEditing(item); setDraft({ name: item.name, slug: item.slug, description: item.description, color: item.color }); }} className={smallButton}>Edit</button>
        <button onClick={async () => {
          if (!window.confirm(`Delete ${item.name}?`)) return;
          try { await postEngine.removeTaxonomy(kind, item.id); await onRefresh(); notify(`${noun} deleted.`); }
          catch (error) { notify(error instanceof Error ? error.message : `${noun} could not be deleted.`, 'error'); }
        }} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={15}/></button>
      </div>)}</div>}
    </section>
  </div>;
};

export const PostManager: React.FC<Props> = ({ user, notify }) => {
  const [workspace, setWorkspace] = useState<Workspace>('posts');
  const [posts, setPosts] = useState<PostRecord[]>([]);
  const [categories, setCategories] = useState<PostTaxonomy[]>([]);
  const [tagLibrary, setTagLibrary] = useState<PostTaxonomy[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PostDraft>(() => createPostDraft(user.id, user.name));
  const [panel, setPanel] = useState<EditorPanel>('content');
  const [queryText, setQueryText] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(false);
  const [revisions, setRevisions] = useState<PostRevision[]>([]);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [mediaTarget, setMediaTarget] = useState<MediaTarget>({ kind: 'featured' });
  const [tagInput, setTagInput] = useState('');

  const refresh = async () => {
    const [nextPosts, nextCategories, nextTags] = await Promise.all([
      postEngine.listAdmin(),
      postEngine.listTaxonomies('categories'),
      postEngine.listTaxonomies('tags'),
    ]);
    setPosts(nextPosts); setCategories(nextCategories); setTagLibrary(nextTags);
  };

  useEffect(() => {
    refresh().catch(error => notify(error instanceof Error ? error.message : 'Post CMS could not load.', 'error')).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (dirty) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const mutate = (changes: Partial<PostDraft>) => { setDraft(current => ({ ...current, ...changes })); setDirty(true); };
  const updateBlock = (blockId: string, changes: Partial<PostBlock>) => mutate({ blocks: draft.blocks.map(block => block.id === blockId ? { ...block, ...changes } : block) });
  const moveBlock = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= draft.blocks.length) return;
    const blocks = [...draft.blocks];
    [blocks[index], blocks[nextIndex]] = [blocks[nextIndex], blocks[index]];
    mutate({ blocks });
  };
  const resetEditor = () => { setEditingId(null); setDraft(createPostDraft(user.id, user.name)); setDirty(false); setPanel('content'); setRevisions([]); };
  const openPost = async (post: PostRecord) => {
    if (dirty && !window.confirm('Discard unsaved changes?')) return;
    setEditingId(post.id); setDraft(asDraft(post)); setDirty(false); setPanel('content');
    setRevisions([]);
  };
  const save = async (intent: 'draft' | 'publish' | 'schedule') => {
    let next = { ...draft };
    if (intent === 'draft') next = { ...next, status: 'draft' };
    if (intent === 'publish') next = { ...next, status: 'published', publishAt: new Date() };
    if (intent === 'schedule') {
      if (!next.publishAt || next.publishAt.getTime() <= Date.now()) return notify('Choose a future publication date.', 'error');
      next = { ...next, status: 'published' };
    }
    const errors = validatePostDraft(next);
    if (errors.length) return notify(errors[0], 'error');
    setBusy(true);
    try {
      const id = await postEngine.save(next, editingId || undefined);
      await refresh();
      const saved = await postEngine.getAdmin(id);
      if (saved) { setEditingId(id); setDraft(asDraft(saved)); }
      setDirty(false);
      notify(intent === 'schedule' ? 'Post scheduled.' : intent === 'publish' ? 'Post published.' : 'Draft saved.');
    } catch (error) { notify(error instanceof Error ? error.message : 'Post could not be saved.', 'error'); }
    finally { setBusy(false); }
  };
  const loadMedia = (target: MediaTarget) => {
    setMediaTarget(target);
    setMediaOpen(true);
  };
  const chooseMedia = (file: MediaFile) => {
    if (mediaTarget.kind === 'featured') mutate({ featuredMediaId: file.id, featuredImageUrl: file.url, featuredImageAlt: file.alt || draft.title });
    else updateBlock(mediaTarget.blockId, { mediaId: file.id, url: file.url, alt: file.alt || '' });
    setMediaOpen(false);
  };

  const filteredPosts = useMemo(() => posts.filter(post => {
    const term = queryText.trim().toLowerCase();
    const matchesTerm = !term || [post.title, post.slug, post.authorName, post.categoryName, post.tags.join(' ')].join(' ').toLowerCase().includes(term);
    const label = publicationLabel(post).toLowerCase();
    return matchesTerm && (statusFilter === 'all' || label === statusFilter);
  }), [posts, queryText, statusFilter]);
  const stats = useMemo(() => ({
    total: posts.length,
    published: posts.filter(post => publicationLabel(post) === 'Published').length,
    drafts: posts.filter(post => publicationLabel(post) === 'Draft').length,
    scheduled: posts.filter(post => publicationLabel(post) === 'Scheduled').length,
  }), [posts]);

  if (loading) return <div className="grid min-h-[420px] place-items-center rounded-xl border bg-white"><Loader2 className="animate-spin text-orange-600" size={28}/></div>;

  const editor = editingId !== null || dirty || draft.title || draft.blocks.some(block => block.text);
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-white p-2">
      <div className="flex rounded-lg bg-slate-100 p-1">
        {([
          ['posts', 'Posts', FileText],
          ['categories', 'Categories', FolderTree],
          ['tags', 'Tags', Tags],
        ] as const).map(([value, label, Icon]) => <button key={value} onClick={() => setWorkspace(value)} className={`flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-black transition ${workspace === value ? 'bg-slate-950 text-white shadow-sm' : 'text-slate-500 hover:text-slate-900'}`}><Icon size={14}/>{label}</button>)}
      </div>
      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-blue-700 ring-1 ring-blue-200">PostgreSQL</span>
      <div className="ml-auto flex gap-2">
        {workspace === 'posts' && editor && <button onClick={() => setPreview(true)} className={smallButton}><Eye size={14}/>Preview</button>}
        {workspace === 'posts' && <button onClick={() => { if (dirty && !window.confirm('Discard unsaved changes?')) return; resetEditor(); setDirty(true); }} className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-xs font-black text-white shadow-sm hover:bg-orange-700"><FilePlus2 size={14}/>New post</button>}
      </div>
    </div>

    {workspace === 'categories' && <TaxonomyManager kind="categories" items={categories} onRefresh={refresh} notify={notify}/>}
    {workspace === 'tags' && <TaxonomyManager kind="tags" items={tagLibrary} onRefresh={refresh} notify={notify}/>}

    {workspace === 'posts' && !editor && <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{([
        ['All posts', stats.total, FileText, 'text-slate-700'],
        ['Published', stats.published, Check, 'text-emerald-600'],
        ['Drafts', stats.drafts, Save, 'text-amber-600'],
        ['Scheduled', stats.scheduled, CalendarClock, 'text-blue-600'],
      ] as const).map(([label, value, Icon, tone]) => <div key={String(label)} className="flex items-center gap-3 rounded-xl border bg-white p-3"><Icon className={String(tone)} size={19}/><div><p className="text-xl font-black leading-none">{String(value)}</p><p className="mt-1 text-[11px] font-bold text-slate-400">{String(label)}</p></div></div>)}</div>
      <section className="overflow-hidden rounded-xl border bg-white">
        <div className="flex flex-wrap gap-2 border-b p-2.5">
          <label className="relative min-w-56 flex-1"><Search className="absolute left-3 top-2.5 text-slate-400" size={15}/><input value={queryText} onChange={event => setQueryText(event.target.value)} placeholder="Search title, slug, author, category or tag" className={`${inputClass} pl-9`}/></label>
          <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className={`${inputClass} w-auto min-w-36`}><option value="all">All statuses</option><option value="published">Published</option><option value="scheduled">Scheduled</option><option value="draft">Draft</option><option value="archived">Archived</option></select>
        </div>
        {filteredPosts.length === 0 ? <div className="p-12 text-center"><FileText className="mx-auto text-slate-200" size={38}/><h2 className="mt-3 text-sm font-black text-slate-700">No posts found</h2><p className="mt-1 text-xs text-slate-400">Create the first post or change the active filters.</p></div> : <div className="divide-y">{filteredPosts.map(post => {
          const label = publicationLabel(post);
          return <button key={post.id} onClick={() => openPost(post)} className="flex w-full items-center gap-3 px-3 py-3 text-left transition hover:bg-slate-50">
            <div className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-100">{post.featuredImageUrl ? <img src={post.featuredImageUrl} alt="" className="h-full w-full object-cover"/> : <div className="grid h-full place-items-center"><ImageIcon className="text-slate-300" size={18}/></div>}</div>
            <div className="min-w-0 flex-1"><div className="flex items-center gap-2"><h3 className="truncate text-sm font-black text-slate-900">{post.title}</h3>{post.featured && <span className="hidden rounded bg-orange-50 px-1.5 py-0.5 text-[9px] font-black text-orange-700 sm:inline">FEATURED</span>}</div><p className="mt-1 truncate text-[11px] text-slate-400">/{post.slug} · {post.authorName} · {post.categoryName || 'Uncategorized'} · {post.readingMinutes} min</p></div>
            <span className={`rounded-full px-2 py-1 text-[9px] font-black ring-1 ${statusTone(label)}`}>{label}</span>
            <ChevronRight className="text-slate-300" size={17}/>
          </button>;
        })}</div>}
      </section>
    </div>}

    {workspace === 'posts' && editor && <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-white p-2">
        <button onClick={() => { if (dirty && !window.confirm('Discard unsaved changes?')) return; resetEditor(); }} className={smallButton}><ArrowLeft size={14}/>All posts</button>
        <div className="min-w-0 flex-1"><p className="truncate text-xs font-black text-slate-800">{draft.title || 'Untitled post'}</p><p className="text-[10px] text-slate-400">{dirty ? 'Unsaved changes' : editingId ? `Revision ${draft.revision}` : 'New post'}</p></div>
        <button onClick={() => save('draft')} disabled={busy} className={smallButton}>{busy ? <Loader2 className="animate-spin" size={14}/> : <Save size={14}/>}Save draft</button>
        <button onClick={() => save(draft.publishAt && draft.publishAt.getTime() > Date.now() ? 'schedule' : 'publish')} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-black text-white hover:bg-emerald-700 disabled:opacity-50">{draft.publishAt && draft.publishAt.getTime() > Date.now() ? <CalendarClock size={14}/> : <Send size={14}/>} {draft.publishAt && draft.publishAt.getTime() > Date.now() ? 'Schedule' : 'Publish'}</button>
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_310px]">
        <main className="min-w-0 space-y-3">
          <section className="rounded-xl border bg-white p-3">
            <input value={draft.title} onChange={event => mutate({ title: event.target.value, slug: draft.slug || slugifyPost(event.target.value) })} placeholder="Post title" className="w-full border-0 bg-transparent text-2xl font-black text-slate-950 outline-none placeholder:text-slate-300"/>
            <div className="mt-2 flex items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2"><span className="text-[10px] font-black text-slate-400">URL</span><span className="text-xs text-slate-400">/article/</span><input value={draft.slug} onChange={event => mutate({ slug: slugifyPost(event.target.value) })} className="min-w-0 flex-1 bg-transparent text-xs font-bold text-slate-600 outline-none"/></div>
            <textarea value={draft.excerpt} onChange={event => mutate({ excerpt: event.target.value })} rows={3} maxLength={500} placeholder="A concise summary for cards, search and social sharing…" className={`${inputClass} mt-3 resize-y`}/>
            <p className="mt-1 text-right text-[10px] font-bold text-slate-300">{draft.excerpt.length}/500</p>
          </section>

          <section className="rounded-xl border bg-slate-50 p-2">
            <div className="mb-2 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] font-black uppercase tracking-wider text-slate-400">Add block</span>
              {([
                ['paragraph', FileText], ['heading', Settings2], ['quote', Quote], ['list', List],
                ['image', ImageIcon], ['embed', Link2], ['divider', MoreHorizontal],
              ] as const).map(([type, Icon]) => <button key={type} onClick={() => mutate({ blocks: [...draft.blocks, newPostBlock(type)] })} className={smallButton}><Icon size={13}/>{type}</button>)}
              <span className="ml-auto text-[10px] font-bold text-slate-400">{countWords(draft.blocks)} words · ~{Math.max(1, Math.ceil(countWords(draft.blocks) / 220))} min</span>
            </div>
            <div className="space-y-2">{draft.blocks.map((block, index) => <BlockEditor key={block.id} block={block} index={index} total={draft.blocks.length} onChange={changes => updateBlock(block.id, changes)} onMove={direction => moveBlock(index, direction)} onDelete={() => mutate({ blocks: draft.blocks.filter(item => item.id !== block.id) })} onPickMedia={() => loadMedia({ kind: 'block', blockId: block.id })}/>)}</div>
          </section>
        </main>

        <aside className="space-y-3">
          <div className="flex overflow-x-auto rounded-xl border bg-white p-1">
            {([
              ['content', 'Publish'], ['seo', 'SEO'], ['settings', 'Options'], ['revisions', 'History'],
            ] as const).map(([value, label]) => <button key={value} onClick={async () => { setPanel(value); if (value === 'revisions' && editingId) setRevisions(await postEngine.listRevisions(editingId)); }} className={`flex-1 rounded-lg px-2 py-2 text-[10px] font-black ${panel === value ? 'bg-slate-950 text-white' : 'text-slate-500 hover:bg-slate-50'}`}>{label}</button>)}
          </div>

          {panel === 'content' && <>
            <section className="rounded-xl border bg-white p-3">
              <h3 className="text-xs font-black">Publication</h3>
              <div className="mt-3 space-y-3">
                <label><span className={labelClass}>Status</span><select value={draft.status} onChange={event => mutate({ status: event.target.value as PostDraft['status'] })} className={inputClass}><option value="draft">Draft</option><option value="published">Published / Scheduled</option><option value="archived">Archived</option></select></label>
                <label><span className={labelClass}>Publish date & time</span><input type="datetime-local" value={dateTimeValue(draft.publishAt)} onChange={event => mutate({ publishAt: event.target.value ? new Date(event.target.value) : null })} className={inputClass}/></label>
                <p className="rounded-lg bg-slate-50 p-2 text-[10px] font-semibold leading-4 text-slate-500">Future time = scheduled. The public security rule keeps it private until that exact time.</p>
                <label><span className={labelClass}>Author</span><input value={draft.authorName} onChange={event => mutate({ authorName: event.target.value })} className={inputClass}/></label>
                <label><span className={labelClass}>Format</span><select value={draft.format} onChange={event => mutate({ format: event.target.value as PostDraft['format'] })} className={inputClass}><option value="article">Article</option><option value="news">News</option><option value="story">Story</option><option value="announcement">Announcement</option></select></label>
              </div>
            </section>
            <section className="rounded-xl border bg-white p-3">
              <h3 className="text-xs font-black">Featured image</h3>
              <button onClick={() => loadMedia({ kind: 'featured' })} className="mt-2 grid aspect-[16/9] w-full place-items-center overflow-hidden rounded-lg border border-dashed bg-slate-50">{draft.featuredImageUrl ? <img src={draft.featuredImageUrl} alt="" className="h-full w-full object-cover"/> : <span className="flex items-center gap-2 text-xs font-black text-slate-400"><ImageIcon size={16}/>Choose from Media Manager</span>}</button>
              {draft.featuredImageUrl && <button onClick={() => mutate({ featuredMediaId: '', featuredImageUrl: '', featuredImageAlt: '' })} className="mt-2 text-[10px] font-black text-rose-600">Remove image</button>}
              <input value={draft.featuredImageAlt} onChange={event => mutate({ featuredImageAlt: event.target.value })} placeholder="Image alternative text" className={`${inputClass} mt-2`}/>
            </section>
          </>}

          {panel === 'seo' && <section className="rounded-xl border bg-white p-3">
            <h3 className="text-xs font-black">Search & social metadata</h3>
            <div className="mt-3 space-y-3">
              <label><span className={labelClass}>SEO title</span><input value={draft.seo.metaTitle} maxLength={70} onChange={event => mutate({ seo: { ...draft.seo, metaTitle: event.target.value } })} placeholder={draft.title || 'Search title'} className={inputClass}/><span className="text-[9px] text-slate-400">{draft.seo.metaTitle.length}/70</span></label>
              <label><span className={labelClass}>Meta description</span><textarea value={draft.seo.metaDescription} maxLength={170} onChange={event => mutate({ seo: { ...draft.seo, metaDescription: event.target.value } })} placeholder={draft.excerpt || 'Search description'} rows={4} className={inputClass}/><span className="text-[9px] text-slate-400">{draft.seo.metaDescription.length}/170</span></label>
              <label><span className={labelClass}>Focus keyword</span><input value={draft.seo.focusKeyword} onChange={event => mutate({ seo: { ...draft.seo, focusKeyword: event.target.value } })} className={inputClass}/></label>
              <label><span className={labelClass}>Canonical URL</span><input value={draft.seo.canonicalUrl} onChange={event => mutate({ seo: { ...draft.seo, canonicalUrl: event.target.value } })} className={inputClass}/></label>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600"><input type="checkbox" checked={draft.seo.noIndex} onChange={event => mutate({ seo: { ...draft.seo, noIndex: event.target.checked } })}/>Hide from search engines</label>
              <div className="rounded-lg border bg-slate-50 p-3"><p className="truncate text-sm font-bold text-blue-700">{draft.seo.metaTitle || draft.title || 'Post title'}</p><p className="mt-1 text-[10px] text-emerald-700">priobangla.org/article/{draft.slug || 'post-slug'}</p><p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{draft.seo.metaDescription || draft.excerpt || 'Post description preview.'}</p></div>
            </div>
          </section>}

          {panel === 'settings' && <>
            <section className="rounded-xl border bg-white p-3">
              <label><span className={labelClass}>Category</span><select value={draft.categoryId} onChange={event => { const category = categories.find(item => item.id === event.target.value); mutate({ categoryId: category?.id || '', categoryName: category?.name || '', categorySlug: category?.slug || '' }); }} className={inputClass}><option value="">Uncategorized</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              <div className="mt-3"><span className={labelClass}>Tags</span><div className="flex gap-2"><input value={tagInput} onChange={event => setTagInput(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); const tag = tagInput.trim(); if (tag) mutate({ tags: [...draft.tags, tag] }); setTagInput(''); } }} placeholder="Type and press Enter" className={inputClass}/><button onClick={() => { const tag = tagInput.trim(); if (tag) mutate({ tags: [...draft.tags, tag] }); setTagInput(''); }} className={smallButton}><Plus size={13}/></button></div></div>
              <div className="mt-2 flex flex-wrap gap-1">{draft.tags.map(tag => <button key={tag} onClick={() => mutate({ tags: draft.tags.filter(item => item !== tag) })} className="rounded-full bg-orange-50 px-2 py-1 text-[10px] font-black text-orange-700">{tag} ×</button>)}</div>
              {tagLibrary.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{tagLibrary.filter(tag => !draft.tags.includes(tag.name)).slice(0, 12).map(tag => <button key={tag.id} onClick={() => mutate({ tags: [...draft.tags, tag.name] })} className="rounded-full border px-2 py-1 text-[9px] font-bold text-slate-500 hover:border-orange-300">+ {tag.name}</button>)}</div>}
              <div className="mt-4 space-y-2"><label className="flex items-center gap-2 text-xs font-bold text-slate-600"><input type="checkbox" checked={draft.featured} onChange={event => mutate({ featured: event.target.checked })}/>Feature this post</label><label className="flex items-center gap-2 text-xs font-bold text-slate-600"><input type="checkbox" checked={draft.allowSharing} onChange={event => mutate({ allowSharing: event.target.checked })}/>Show sharing controls</label></div>
            </section>
            {editingId && <section className="rounded-xl border border-slate-200 bg-white p-3">
              <h3 className="text-xs font-black">Post actions</h3>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button onClick={async () => { const current = posts.find(post => post.id === editingId); if (!current) return; const id = await postEngine.duplicate(current); await refresh(); const duplicate = await postEngine.getAdmin(id); if (duplicate) openPost(duplicate); notify('Draft copy created.'); }} className={smallButton}><Copy size={13}/>Duplicate</button>
                <button onClick={async () => { const current = posts.find(post => post.id === editingId); if (!current) return; await postEngine.archive(current); await refresh(); resetEditor(); notify('Post archived.'); }} className={smallButton}><Archive size={13}/>Archive</button>
                {['Administrator', 'Manager'].includes(user.role) && <button onClick={async () => { if (!window.confirm('Permanently delete this post? Revision history will also become inaccessible.')) return; await postEngine.remove(editingId); await refresh(); resetEditor(); notify('Post deleted.'); }} className="col-span-2 inline-flex items-center justify-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-black text-rose-700"><Trash2 size={13}/>Delete permanently</button>}
              </div>
            </section>}
          </>}

          {panel === 'revisions' && <section className="rounded-xl border bg-white">
            <div className="border-b p-3"><h3 className="text-xs font-black">Revision history</h3></div>
            {!editingId ? <p className="p-4 text-xs text-slate-400">Save the post to begin revision history.</p> : revisions.length === 0 ? <p className="p-4 text-xs text-slate-400">No saved revisions.</p> : <div className="max-h-[520px] divide-y overflow-y-auto">{revisions.map(revision => <div key={revision.id} className="p-3"><div className="flex items-center gap-2"><span className="rounded bg-slate-100 px-2 py-1 text-[9px] font-black">R{revision.revision}</span><span className="text-[10px] font-bold text-slate-400">{formatDate(revision.savedAt)}</span></div><p className="mt-1 truncate text-xs font-black">{revision.title}</p><button onClick={() => { setDraft(revision.snapshot); setDirty(true); setPanel('content'); notify(`Revision ${revision.revision} loaded. Save to restore it.`, 'info'); }} className="mt-2 inline-flex items-center gap-1 text-[10px] font-black text-orange-700"><RotateCcw size={12}/>Load this revision</button></div>)}</div>}
          </section>}
        </aside>
      </div>
    </div>}

    {preview && <div className="fixed inset-0 z-[120] overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm"><div className="mx-auto my-4 max-w-4xl overflow-hidden rounded-2xl bg-white shadow-2xl"><div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white/95 px-4 py-3 backdrop-blur"><div><p className="text-xs font-black">Post preview</p><p className="text-[10px] text-slate-400">Unsaved local preview</p></div><button onClick={() => setPreview(false)} className="rounded-lg border p-2"><X size={16}/></button></div>{draft.featuredImageUrl && <img src={draft.featuredImageUrl} alt={draft.featuredImageAlt} className="max-h-[460px] w-full object-cover"/>}<article className="px-5 py-8 sm:px-10"><p className="text-xs font-black uppercase tracking-[0.18em] text-orange-600">{draft.categoryName || draft.format}</p><h1 className="mt-3 text-3xl font-black leading-tight text-slate-950 sm:text-5xl">{draft.title || 'Untitled post'}</h1><p className="mt-4 text-lg leading-8 text-slate-500">{draft.excerpt}</p><div className="my-6 flex flex-wrap gap-3 border-y py-3 text-xs font-bold text-slate-500"><span>{draft.authorName}</span><span>{formatDate(draft.publishAt)}</span><span>{Math.max(1, Math.ceil(countWords(draft.blocks) / 220))} min read</span></div><BlockPreview blocks={draft.blocks}/></article></div></div>}

    {mediaOpen && <MediaPicker kind="photo" onClose={() => setMediaOpen(false)} onPick={files => chooseMedia(files[0])}/>}
  </div>;
};
