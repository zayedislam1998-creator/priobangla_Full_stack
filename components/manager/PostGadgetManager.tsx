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
import { CompactThemeDropdown } from './ui/CompactThemeDropdown';
import { POST_DESIGN_PRESETS } from './galleryBuilder/ThemePresetPicker';
import { MobileLayoutControls } from './ui/MobileLayoutControls';
import { postGadgetEngine } from '../../services/postGadgetEngine';
import { useCmsGadgetCrud } from '../../hooks/useCmsGadgetCrud';
import { postEngine } from '../../services/postEngine';
import { PostGridGadget } from '../post/PostGridGadget';

interface Props {
  notify?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const regions: Array<{ id: PostGadgetRegionId; name: string }> = [
  { id: 'leftPrimary', name: 'Left · Primary' },
  { id: 'leftSecondary', name: 'Left · Secondary' },
  { id: 'centerPrimary', name: 'Center · Lead' },
  { id: 'centerSecondary', name: 'Center · Stories' },
  { id: 'rightPrimary', name: 'Right · Primary' },
  { id: 'rightSecondary', name: 'Right · Secondary' },
];
const input = 'h-9 w-full min-w-0 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900';
const label = 'mb-1 block text-[11.5px] font-semibold text-slate-700';

export const PostGadgetManager: React.FC<Props> = ({ notify }) => {
  const { items: configs, draft, setDraft, refresh } = useCmsGadgetCrud<PostGadgetConfig>({
    list: () => postGadgetEngine.list(),
    changeEvent: 'prio-post-gadgets-changed',
    loadErrorMessage: 'Could not load post gadgets.',
    notify,
    autoSelectFirst: true,
  });
  const selectedId = draft?.id ?? '';
  const [categoryOptions, setCategoryOptions] = useState<string[]>([]);
  const [tagOptions, setTagOptions] = useState<string[]>([]);

  useEffect(() => {
    Promise.all([postEngine.listTaxonomies('categories'), postEngine.listTaxonomies('tags')]).then(([categories, tags]) => {
      setCategoryOptions(categories.map(item => item.name));
      setTagOptions(tags.map(item => item.name));
    }).catch(() => undefined);
  }, []);

  const choose = (id: string) => {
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

  if (!draft) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
        No Post Grid gadget loaded yet.
        <button type="button" onClick={() => void create()} className="ml-2 font-bold text-orange-600 hover:underline">
          Create one
        </button>
      </div>
    );
  }
  return <div className="space-y-3">
    <header className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-2">
      <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold text-slate-900">Post Grid Gadgets</h2><span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Live Sync · PostgreSQL</span></div><p className="mt-0.5 text-xs text-slate-500">Four editorial designs, six post sources, mobile controls &amp; optional linked banner.</p></div>
      <div className="flex flex-wrap gap-1.5"><button onClick={create} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Plus size={13}/>New</button><button onClick={duplicate} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><Copy size={13}/>Duplicate</button><button onClick={save} className="inline-flex h-8 items-center gap-1 rounded-lg bg-orange-600 px-3.5 text-xs font-bold text-white shadow-xs hover:bg-orange-700"><Save size={13}/>Save &amp; Publish</button></div>
    </header>

    <section className="space-y-3 rounded-xl border border-slate-200/90 bg-slate-50/60 p-3">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <div><label className={label}>Gadget instance</label><select value={selectedId} onChange={event => choose(event.target.value)} className={input}>{configs.map(item => <option key={item.id} value={item.id}>{item.instanceCode} · {item.name}</option>)}</select></div>
        <div><label className={label}>Display name</label><input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} className={input}/></div>
        <CompactThemeDropdown
          label="Design preset"
          value={draft.design}
          options={POST_DESIGN_PRESETS}
          onChange={next => setDraft({ ...draft, design: next as PostGadgetDesign })}
        />
        <div><label className={label}>Status</label><select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value as PostGadgetConfig['status'] })} className={input}><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200/75 pt-2.5 sm:grid-cols-3 lg:grid-cols-[90px_90px_auto_1fr] lg:items-end">
        <div><label className={label}>Accent</label><input type="color" value={draft.accentColor} onChange={event => setDraft({ ...draft, accentColor: event.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-white p-1"/></div>
        <div><label className={label}>Background</label><input type="color" value={draft.backgroundColor} onChange={event => setDraft({ ...draft, backgroundColor: event.target.value })} className="h-9 w-full rounded-lg border border-slate-200 bg-white p-1"/></div>
        <div className="col-span-2 sm:col-span-1 flex flex-wrap items-center gap-2">
          <label className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700"><input type="checkbox" checked={draft.showMetadata} onChange={event => setDraft({ ...draft, showMetadata: event.target.checked })} className="accent-slate-900"/>Show author and reading time</label>
          {draft.id !== 'post-grid-default' && <button onClick={remove} className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"><Trash2 size={13}/>Delete</button>}
        </div>
        <div className="col-span-2 sm:col-span-3 lg:col-span-1">
          <MobileLayoutControls
            compact
            value={normalizePostGadgetMobile(draft)}
            onChange={mobile => setDraft({ ...draft, mobile })}
            columnOptions={[1, 2]}
            rowOptions={[1, 2, 3, 4, 0]}
            label="Mobile Story Layout (< 768px)"
          />
        </div>
      </div>
    </section>

    <section className="rounded-xl border border-slate-200/90 bg-white p-3">
      <div className="mb-2.5"><h3 className="text-xs font-bold text-slate-900">Section sources</h3><p className="text-[11px] text-slate-500">Each region independently accepts latest, featured, category or tag posts.</p></div>
      <datalist id="post-gadget-categories">{categoryOptions.map(item => <option key={item} value={item}/>)}</datalist>
      <datalist id="post-gadget-tags">{tagOptions.map(item => <option key={item} value={item}/>)}</datalist>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">{regions.map(region => {
        const source = draft.regions[region.id];
        return <article key={region.id} className="rounded-lg border border-slate-200/90 bg-slate-50/70 p-2.5"><p className="mb-1.5 text-[11px] font-bold text-slate-800">{region.name}</p><div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[1.2fr_.8fr_68px]"><input aria-label={`${region.name} title`} value={source.title} onChange={event => patchSource(region.id, { title: event.target.value })} className={input}/><select aria-label={`${region.name} source`} value={source.mode} onChange={event => patchSource(region.id, { mode: event.target.value as PostGadgetSource['mode'] })} className={input}><option value="latest">Latest</option><option value="featured">Featured</option><option value="category">Category</option><option value="tag">Tag</option></select><input aria-label={`${region.name} limit`} type="number" min="1" max="12" value={source.limit} onChange={event => patchSource(region.id, { limit: Math.max(1, Number(event.target.value) || 1) })} className={input}/></div>{(source.mode === 'category' || source.mode === 'tag') && <input list={source.mode === 'category' ? 'post-gadget-categories' : 'post-gadget-tags'} value={source.value} onChange={event => patchSource(region.id, { value: event.target.value })} placeholder={`${source.mode} name or slug`} className={`${input} mt-1.5`}/>}</article>;
      })}</div>
    </section>

    <details className="rounded-xl border border-slate-200/90 bg-white px-3 py-2.5">
      <summary className="cursor-pointer text-xs font-semibold text-slate-800">Optional Linked Banner / Ad {draft.ad.enabled ? '· Enabled' : '· Disabled'}</summary>
      <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <label className="flex h-9 items-center justify-between rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700">Banner / ad<input type="checkbox" checked={draft.ad.enabled} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, enabled: event.target.checked } })} className="accent-slate-900"/></label>
        <input value={draft.ad.title} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, title: event.target.value } })} placeholder="Banner title" className={input}/>
        <input value={draft.ad.linkUrl} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, linkUrl: event.target.value } })} placeholder="Destination link (optional)" className={input}/>
        <input value={draft.ad.eyebrow} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, eyebrow: event.target.value } })} placeholder="Eyebrow" className={input}/>
        <input value={draft.ad.imageUrl} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, imageUrl: event.target.value } })} placeholder="Banner image URL (optional)" className={input}/>
        <label className="flex h-9 items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={draft.ad.openNewTab} onChange={event => setDraft({ ...draft, ad: { ...draft.ad, openNewTab: event.target.checked } })} className="accent-slate-900"/>Open link in new tab</label>
      </div>
    </details>

    <section className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-3"><div className="mb-2.5 flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-xs font-bold text-slate-900">Live design preview</h3><p className="text-[11px] text-slate-500">Sample content is preview-only.</p></div><span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">{draft.instanceCode} · {draft.design}</span></div><PostGridGadget config={draft} posts={POST_GADGET_DEMO_POSTS}/></section>
  </div>;
};
