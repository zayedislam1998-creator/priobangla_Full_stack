import React, { useEffect, useState } from 'react';
import { ArrowLeft, Copy, Edit3, FileText, Image as ImageIcon, LayoutTemplate, Plus, Save, Trash2, X } from 'lucide-react';
import {
  createContentGadgetConfig,
  DEFAULT_CONTENT_MOBILE_LAYOUT,
  type ContentGadgetAlign,
  type ContentGadgetColumns,
  type ContentGadgetConfig,
  type ContentGadgetKind,
  type ContentGadgetTheme,
} from '../../domain/contentGadgets';
import { formatMobileLayoutBadge, normalizeMobileLayout } from '../../domain/mobileLayout';
import { contentGadgetChangeEvent, contentGadgetService } from '../../services/contentGadgetService';
import { ContentGadgetView } from '../content/ContentGadgetRenderer';
import { MediaPicker } from '../ui/MediaPicker';
import { MobileLayoutControls } from './ui/MobileLayoutControls';

interface Props {
  notify?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const inputClass = 'h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none focus:border-orange-400';

export const ContentGadgetManager: React.FC<Props> = ({ notify }) => {
  const [items, setItems] = useState<ContentGadgetConfig[]>([]);
  const [filterKind, setFilterKind] = useState<'all' | ContentGadgetKind>('all');
  const [draft, setDraft] = useState<ContentGadgetConfig | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'edit'>('list');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const refresh = async (preferredId?: string) => {
    try {
      const all = await contentGadgetService.list();
      setItems(all);
      if (preferredId) {
        const matched = all.find(item => item.id === preferredId) || null;
        if (matched) setDraft(structuredClone(matched));
      }
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Could not load content gadgets.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    const onChanged = () => { void refresh(); };
    window.addEventListener(contentGadgetChangeEvent, onChanged);
    return () => window.removeEventListener(contentGadgetChangeEvent, onChanged);
  }, []);

  const create = async (kind: ContentGadgetKind) => {
    setBusy(true);
    try {
      const sameKindCount = items.filter(item => item.kind === kind).length;
      const next = createContentGadgetConfig(kind, sameKindCount + 1);
      await contentGadgetService.save(next);
      await refresh(next.id);
      setDraft(structuredClone(next));
      setViewMode('edit');
      notify?.(`${kind === 'page-banner' ? 'Page Banner' : 'Text Section'} created.`, 'success');
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Could not create gadget.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return notify?.('Gadget name is required.', 'error');
    setBusy(true);
    try {
      await contentGadgetService.save({ ...draft, name: draft.name.trim() });
      await refresh(draft.id);
      notify?.('Content gadget saved and published live.', 'success');
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Could not save gadget.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const duplicate = async (id: string) => {
    setBusy(true);
    try {
      const copyId = await contentGadgetService.duplicate(id);
      await refresh(copyId);
      setViewMode('edit');
      notify?.('Duplicated as an inactive draft.', 'success');
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Duplicate failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: ContentGadgetConfig) => {
    setBusy(true);
    try {
      await contentGadgetService.remove(item.id);
      if (draft?.id === item.id) {
        setDraft(null);
        setViewMode('list');
      }
      await refresh();
      notify?.('Content gadget deleted.', 'info');
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Could not delete gadget.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs font-bold text-slate-400">
        Loading Text &amp; Banner Gadgets…
      </div>
    );
  }

  const filtered = filterKind === 'all' ? items : items.filter(item => item.kind === filterKind);

  if (viewMode === 'list' || !draft) {
    return (
      <div className="space-y-3">
        <header className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div>
            <h2 className="text-sm font-black text-slate-900">Text Sections &amp; Page Banners ({items.length})</h2>
            <p className="text-[11px] text-slate-500">
              Reusable text blocks, feature cards, and hero banners that connect to any page in Page Sections CMS with live sync.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={busy} onClick={() => void create('text-section')} className="inline-flex h-8 items-center gap-1 rounded-lg bg-orange-600 px-3 text-[11px] font-black text-white hover:bg-orange-700 disabled:opacity-50">
              <Plus size={13} /> New Text Section
            </button>
            <button type="button" disabled={busy} onClick={() => void create('page-banner')} className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-3 text-[11px] font-black text-white hover:bg-slate-800 disabled:opacity-50">
              <Plus size={13} /> New Page Banner
            </button>
          </div>
        </header>

        <div className="flex gap-1">
          {([
            ['all', `All (${items.length})`],
            ['text-section', `Text Sections (${items.filter(i => i.kind === 'text-section').length})`],
            ['page-banner', `Page Banners (${items.filter(i => i.kind === 'page-banner').length})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilterKind(key)}
              className={`rounded-lg px-3 py-1.5 text-[11px] font-black transition ${filterKind === key ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <FileText size={26} className="mx-auto text-orange-400" />
            <p className="mt-2 text-sm font-black text-slate-800">No Text or Banner Gadgets Yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Create one above or use the 1-click <strong>Import Legacy Content</strong> button on any Visual Page in Page Sections CMS.
            </p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filtered.map(item => (
              <article key={item.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-orange-300">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-black text-white">{item.instanceCode}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${item.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                        {item.status}
                      </span>
                    </div>
                    <span className="rounded bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                      {item.kind === 'page-banner' ? 'Page Banner' : `${item.cards.length} Cards · ${formatMobileLayoutBadge(normalizeMobileLayout(item.mobile, DEFAULT_CONTENT_MOBILE_LAYOUT, [1, 2]))}`}
                    </span>
                  </div>
                  <h3 className="mt-2 text-sm font-black text-slate-900">{item.name}</h3>
                  <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{item.title || item.subtitle || item.body}</p>
                </div>
                <div className="mt-3 flex justify-end gap-1.5 border-t border-slate-100 pt-3">
                  <button type="button" disabled={busy} onClick={() => void duplicate(item.id)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">
                    <Copy size={12} /> Duplicate
                  </button>
                  <button type="button" disabled={busy} onClick={() => void remove(item)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100">
                    <Trash2 size={12} /> Delete
                  </button>
                  <button type="button" onClick={() => { setDraft(structuredClone(item)); setViewMode('edit'); }} className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-orange-700">
                    <Edit3 size={12} /> Edit
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
        <div className="flex min-w-0 items-center gap-2">
          <button type="button" onClick={() => setViewMode('list')} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-black text-slate-700 hover:bg-slate-100">
            <ArrowLeft size={13} /> All ({items.length})
          </button>
          <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-black text-white">{draft.instanceCode}</span>
          <span className="truncate text-xs font-black text-slate-800">{draft.name}</span>
        </div>
        <div className="flex gap-1.5">
          <button type="button" disabled={busy} onClick={() => void remove(draft)} className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[10px] font-black text-rose-700 hover:bg-rose-100">
            <Trash2 size={12} /> Delete
          </button>
          <button type="button" disabled={busy} onClick={save} className="inline-flex h-8 items-center gap-1 rounded-lg bg-orange-600 px-3 text-[10px] font-black text-white hover:bg-orange-700 disabled:opacity-50">
            <Save size={12} /> {busy ? 'Saving…' : 'Save & Publish'}
          </button>
        </div>
      </header>

      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block text-[10px] font-black uppercase text-slate-500 sm:col-span-2">
            Gadget Name
            <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} className={`mt-1 ${inputClass}`} />
          </label>
          <label className="block text-[10px] font-black uppercase text-slate-500">
            Theme
            <select value={draft.theme} onChange={e => setDraft({ ...draft, theme: e.target.value as ContentGadgetTheme })} className={`mt-1 ${inputClass}`}>
              <option value="white">White</option>
              <option value="light">Soft Light</option>
              <option value="dark">Dark Slate</option>
              <option value="brand">Brand Gradient</option>
            </select>
          </label>
          <label className="block text-[10px] font-black uppercase text-slate-500">
            Alignment
            <select value={draft.align} onChange={e => setDraft({ ...draft, align: e.target.value as ContentGadgetAlign })} className={`mt-1 ${inputClass}`}>
              <option value="center">Center</option>
              <option value="left">Left</option>
            </select>
          </label>
          <label className="block text-[10px] font-black uppercase text-slate-500">
            Status
            <select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as ContentGadgetConfig['status'] })} className={`mt-1 ${inputClass}`}>
              <option value="active">Active (Published)</option>
              <option value="inactive">Inactive (Draft)</option>
            </select>
          </label>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-[10px] font-black uppercase text-slate-500">
            Eyebrow Badge (Optional)
            <input value={draft.eyebrow} onChange={e => setDraft({ ...draft, eyebrow: e.target.value })} placeholder="e.g. About Prio Bangla" className={`mt-1 ${inputClass}`} />
          </label>
          <label className="block text-[10px] font-black uppercase text-slate-500">
            Main Heading
            <input value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} placeholder="Section or Banner title" className={`mt-1 ${inputClass}`} />
          </label>
        </div>

        <label className="block text-[10px] font-black uppercase text-slate-500">
          Subtitle
          <input value={draft.subtitle} onChange={e => setDraft({ ...draft, subtitle: e.target.value })} placeholder="Short lead sentence" className={`mt-1 ${inputClass}`} />
        </label>

        {draft.kind === 'text-section' && (
          <label className="block text-[10px] font-black uppercase text-slate-500">
            Body Copy (Separate paragraphs with blank lines)
            <textarea rows={4} value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs font-medium text-slate-700 outline-none focus:border-orange-400" />
          </label>
        )}

        <div className="grid gap-2 sm:grid-cols-3">
          <label className="block text-[10px] font-black uppercase text-slate-500">
            CTA Button Label
            <input value={draft.ctaLabel} onChange={e => setDraft({ ...draft, ctaLabel: e.target.value })} placeholder="Optional button text" className={`mt-1 ${inputClass}`} />
          </label>
          <label className="block text-[10px] font-black uppercase text-slate-500">
            CTA Destination Link
            <input value={draft.ctaLink} onChange={e => setDraft({ ...draft, ctaLink: e.target.value })} placeholder="/contact or https://…" className={`mt-1 ${inputClass}`} />
          </label>
          <label className="block text-[10px] font-black uppercase text-slate-500">
            Background Image URL
            <div className="mt-1 flex gap-1">
              <input value={draft.bgImageUrl} onChange={e => setDraft({ ...draft, bgImageUrl: e.target.value })} placeholder="/images/…" className={inputClass} />
              <button type="button" onClick={() => setPickerOpen(true)} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 hover:bg-orange-50" aria-label="Pick image">
                <ImageIcon size={14} />
              </button>
            </div>
          </label>
        </div>

        {draft.kind === 'text-section' && (
          <div className="grid gap-3 border-t border-slate-100 pt-3 md:grid-cols-[180px_1fr]">
            <label className="block text-[10px] font-black uppercase text-slate-500">
              PC Card Columns
              <select value={draft.columns} onChange={e => setDraft({ ...draft, columns: Number(e.target.value) as ContentGadgetColumns })} className={`mt-1 ${inputClass}`}>
                <option value="1">1 Column</option>
                <option value="2">2 Columns</option>
                <option value="3">3 Columns</option>
                <option value="4">4 Columns</option>
              </select>
            </label>
            <MobileLayoutControls
              compact
              value={normalizeMobileLayout(draft.mobile, DEFAULT_CONTENT_MOBILE_LAYOUT, [1, 2])}
              onChange={mobile => setDraft({ ...draft, mobile })}
              columnOptions={[1, 2]}
              rowOptions={[1, 2, 3, 4, 0]}
              label="Mobile Card Layout (< 768px)"
            />
          </div>
        )}
      </section>

      {draft.kind === 'text-section' && (
        <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-slate-900">Info / Feature Cards ({draft.cards.length})</h3>
            <button
              type="button"
              onClick={() => setDraft({
                ...draft,
                cards: [...draft.cards, { id: `card-${Date.now()}`, badge: '', title: `Card ${draft.cards.length + 1}`, text: '', ctaLabel: '', ctaLink: '' }],
              })}
              className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 text-[10px] font-black text-orange-700 hover:bg-orange-100"
            >
              <Plus size={11} /> Add Card
            </button>
          </div>
          {draft.cards.map((card, idx) => (
            <div key={card.id} className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-[1fr_1.4fr_auto]">
              <div className="space-y-1.5">
                <input value={card.badge || ''} onChange={e => setDraft({ ...draft, cards: draft.cards.map((c, i) => i === idx ? { ...c, badge: e.target.value } : c) })} placeholder="Small badge (optional)" className={inputClass} />
                <input value={card.title} onChange={e => setDraft({ ...draft, cards: draft.cards.map((c, i) => i === idx ? { ...c, title: e.target.value } : c) })} placeholder="Card title" className={inputClass} />
              </div>
              <textarea rows={2} value={card.text} onChange={e => setDraft({ ...draft, cards: draft.cards.map((c, i) => i === idx ? { ...c, text: e.target.value } : c) })} placeholder="Card description" className="w-full rounded-lg border border-slate-200 bg-white p-2 text-xs text-slate-700 outline-none focus:border-orange-400" />
              <button type="button" onClick={() => setDraft({ ...draft, cards: draft.cards.filter((_, i) => i !== idx) })} className="grid h-8 w-8 place-items-center self-start rounded-lg text-rose-500 hover:bg-rose-50" aria-label="Remove card">
                <X size={14} />
              </button>
            </div>
          ))}
        </section>
      )}

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800">
            <LayoutTemplate size={13} className="text-orange-600" /> Live Preview
          </span>
          <span className="text-[10px] font-bold text-slate-400">{draft.instanceCode}</span>
        </div>
        <ContentGadgetView config={draft} />
      </section>

      {pickerOpen && (
        <MediaPicker
          kind="photo"
          onClose={() => setPickerOpen(false)}
          onPick={files => {
            if (files[0]?.url) setDraft({ ...draft, bgImageUrl: files[0].url });
            setPickerOpen(false);
          }}
        />
      )}
    </div>
  );
};
