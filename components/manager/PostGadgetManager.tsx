import React, { useEffect, useState } from 'react';
import { Copy, Plus, Save, Trash2 } from 'lucide-react';
import {
  POST_GADGET_DEMO_POSTS,
  createPostGadgetConfig,
  normalizePostGadgetMobile,
  type PostGadgetConfig,
  type PostGadgetDesign,
  type PostGadgetRegionId,
  type PostGadgetSource,
} from '../../domain/postGadgets';
import { MobileLayoutControls } from './ui/MobileLayoutControls';
import { postGadgetEngine } from '../../services/postGadgetEngine';
import { postEngine } from '../../services/postEngine';
import { PostGridGadget } from '../post/PostGridGadget';

interface Props {
  notify?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const designs: Array<{ id: PostGadgetDesign; name: string; detail: string }> = [
  { id: 'newsroom', name: 'Newsroom', detail: 'Balanced left, lead and right columns.' },
  { id: 'magazine', name: 'Magazine', detail: 'Large editorial lead with story rails.' },
  { id: 'bento', name: 'Bento', detail: 'Dense modular cards for mixed coverage.' },
  { id: 'portal', name: 'Portal', detail: 'Compact high-volume news portal layout.' },
];
const regions: Array<{ id: PostGadgetRegionId; name: string }> = [
  { id: 'leftPrimary', name: 'Left · Primary' },
  { id: 'leftSecondary', name: 'Left · Secondary' },
  { id: 'centerPrimary', name: 'Center · Lead' },
  { id: 'centerSecondary', name: 'Center · Stories' },
  { id: 'rightPrimary', name: 'Right · Primary' },
  { id: 'rightSecondary', name: 'Right · Secondary' },
];
const input = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-orange-400';
const label = 'mb-1 block text-[9px] font-black uppercase tracking-wider text-slate-500';

export const PostGadgetManager: React.FC<Props> = ({ notify }) => {
  const [configs, setConfigs] = useState<PostGadgetConfig[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState<PostGadgetConfig | null>(null);
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [tagOptions, setTagOptions] = useState<string[]>([]);

  const refresh = async (preferredId?: string) => {
    const all = await postGadgetEngine.list();
    setConfigs(all);
    const id = preferredId || selectedId || all[0]?.id || '';
    setSelectedId(id);
    setDraft(all.find(item => item.id === id) || all[0] || null);
  };
  useEffect(() => {
    refresh();
    Promise.all([postEngine.listTaxonomies('categories'), postEngine.listTaxonomies('tags')]).then(([categories, tags]) => {
      setCategoryOptions(categories.map(item => item.name));
      setTagOptions(tags.map(item => item.name));
    }).catch(() => undefined);
  }, []);

  const choose = (id: string) => {
    setSelectedId(id);
    setDraft(structuredClone(configs.find(item => item.id === id) || null));
  };
  const patchSource = (regionId: PostGadgetRegionId, patch: Partial<PostGadgetSource>) => {
    setDraft(current => current ? {
      ...current,
      regions: { ...current.regions, [regionId]: { ...current.regions[regionId], ...patch } },
    } : current);
  };
  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) { notify?.('Gadget name is required.', 'error'); return; }
    await postGadgetEngine.save({ ...draft, name: draft.name.trim() });
    await refresh(draft.id);
    notify?.('Post Grid gadget updated for this session.', 'success');
  };
  const create = async () => {
    const next = createPostGadgetConfig(configs.length + 1);
    await postGadgetEngine.save(next);
    await refresh(next.id);
    notify?.('New Post Grid gadget created.', 'success');
  };
  const duplicate = async () => {
    if (!draft) return;
    const id = await postGadgetEngine.duplicate(draft.id);
    await refresh(id);
    notify?.('Post Grid gadget duplicated as an inactive copy.', 'success');
  };
  const remove = async () => {
    if (!draft) return;
    try {
      await postGadgetEngine.remove(draft.id);
      await refresh('');
      notify?.('Post Grid gadget deleted.', 'success');
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Unable to delete gadget.', 'error');
    }
  };

  if (!draft) return null;
  return <div className="space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div><div className="flex items-center gap-2"><h2 className="text-xl font-black text-slate-950">Post Grid Gadgets</h2><span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-black uppercase text-emerald-700">Live Sync · PostgreSQL</span></div><p className="mt-1 text-xs text-slate-500">One reusable gadget with four designs, six independent post sources, mobile layout controls and an optional linked banner.</p></div>
      <div className="flex gap-2"><button onClick={create} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-xs font-black text-slate-700"><Plus size={14}/>New</button><button onClick={duplicate} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-xs font-black text-slate-700"><Copy size={14}/>Duplicate</button><button onClick={save} className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-xs font-black text-white"><Save size={14}/>Save &amp; Publish</button></div>
    </header>

    <section className="grid gap-3 rounded-2xl border bg-white p-3 lg:grid-cols-[minmax(220px,.65fr)_minmax(0,1.5fr)]">
      <div className="space-y-3">
        <div><label className={label}>Gadget instance</label><select value={selectedId} onChange={event => choose(event.target.value)} className={input}>{configs.map(item => <option key={item.id} value={item.id}>{item.instanceCode} · {item.name}</option>)}</select></div>
        <div className="grid grid-cols-[1fr_120px] gap-2"><div><label className={label}>Display name</label><input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} className={input}/></div><div><label className={label}>Status</label><select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value as PostGadgetConfig['status'] })} className={input}><option value="active">Active</option><option value="inactive">Inactive</option></select></div></div>
        <div className="grid grid-cols-2 gap-2"><div><label className={label}>Accent</label><input type="color" value={draft.accentColor} onChange={event => setDraft({ ...draft, accentColor: event.target.value })} className="h-9 w-full rounded-lg border bg-white p-1"/></div><div><label className={label}>Background</label><input type="color" value={draft.backgroundColor} onChange={event => setDraft({ ...draft, backgroundColor: event.target.value })} className="h-9 w-full rounded-lg border bg-white p-1"/></div></div>
        <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-xs font-black text-slate-700">Show author and reading time<input type="checkbox" checked={draft.showMetadata} onChange={event => setDraft({ ...draft, showMetadata: event.target.checked })}/></label>
        {draft.id !== 'post-grid-default' && <button onClick={remove} className="inline-flex items-center gap-1.5 text-xs font-black text-rose-600"><Trash2 size={14}/>Delete this instance</button>}
      </div>
      <div className="space-y-3">
        <div><label className={label}>Design preset</label><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{designs.map(item => <button key={item.id} onClick={() => setDraft({ ...draft, design: item.id })} className={`rounded-xl border p-3 text-left ${draft.design === item.id ? 'border-orange-500 bg-orange-50' : 'border-slate-200 bg-white'}`}><p className="text-xs font-black text-slate-900">{item.name}</p><p className="mt-1 text-[10px] leading-4 text-slate-500">{item.detail}</p></button>)}</div></div>
        <MobileLayoutControls
          value={normalizePostGadgetMobile(draft)}
          onChange={mobile => setDraft({ ...draft, mobile })}
          columnOptions={[1, 2]}
          rowOptions={[1, 2, 3, 4, 0]}
          label="Mobile Story Layout (< 768px)"
        />
      </div>
    </section>

    <section className="rounded-2xl border bg-white p-3">
      <div className="mb-3"><h3 className="text-sm font-black text-slate-900">Section sources</h3><p className="text-[10px] text-slate-500">Each region independently accepts latest, featured, category or tag posts.</p></div>
      <datalist id="post-gadget-categories">{categoryOptions.map(item => <option key={item} value={item}/>)}</datalist>
      <datalist id="post-gadget-tags">{tagOptions.map(item => <option key={item} value={item}/>)}</datalist>
      <div className="grid gap-2 lg:grid-cols-2 xl:grid-cols-3">{regions.map(region => {
        const source = draft.regions[region.id];
        return <article key={region.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="mb-2 text-[10px] font-black uppercase tracking-wider text-slate-800">{region.name}</p><div className="grid grid-cols-[1.2fr_.8fr_70px] gap-2"><input aria-label={`${region.name} title`} value={source.title} onChange={event => patchSource(region.id, { title: event.target.value })} className={input}/><select aria-label={`${region.name} source`} value={source.mode} onChange={event => patchSource(region.id, { mode: event.target.value as PostGadgetSource['mode'] })} className={input}><option value="latest">Latest</option><option value="featured">Featured</option><option value="category">Category</option><option value="tag">Tag</option></select><input aria-label={`${region.name} limit`} type="number" min="1" max="12" value={source.limit} onChange={event => patchSource(region.id, { limit: Math.max(1, Number(event.target.value) || 1) })} className={input}/></div>{(source.mode === 'category' || source.mode === 'tag') && <input list={source.mode === 'category' ? 'post-gadget-categories' : 'post-gadget-tags'} value={source.value} onChange={event => patchSource(region.id, { value: event.target.value })} placeholder={`${source.mode} name or slug`} className={`${input} mt-2`}/>}</article>;
      })}</div>
    </section>

    <section className="grid gap-3 rounded-2xl border bg-white p-3 lg:grid-cols-[180px_1fr_1fr]">
      <label className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-black text-slate-700">Banner / ad<input type="checkbox" checked={draft.ad.enabled} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, enabled: event.target.checked } })}/></label>
      <input value={draft.ad.title} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, title: event.target.value } })} placeholder="Banner title" className={input}/>
      <input value={draft.ad.linkUrl} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, linkUrl: event.target.value } })} placeholder="Destination link (optional)" className={input}/>
      <input value={draft.ad.eyebrow} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, eyebrow: event.target.value } })} placeholder="Eyebrow" className={input}/>
      <input value={draft.ad.imageUrl} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, imageUrl: event.target.value } })} placeholder="Banner image URL (optional)" className={input}/>
      <label className="flex items-center gap-2 text-xs font-bold text-slate-600"><input type="checkbox" checked={draft.ad.openNewTab} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, openNewTab: event.target.checked } })}/>Open link in new tab</label>
    </section>

    <section className="overflow-hidden rounded-2xl border bg-slate-100 p-3"><div className="mb-3 flex items-center justify-between"><div><h3 className="text-sm font-black text-slate-900">Live design preview</h3><p className="text-[10px] text-slate-500">Sample content is preview-only and is never stored.</p></div><span className="rounded-lg bg-slate-950 px-2 py-1 text-[9px] font-black text-white">{draft.instanceCode} · {draft.design}</span></div><PostGridGadget config={draft} posts={POST_GADGET_DEMO_POSTS}/></section>
  </div>;
};
