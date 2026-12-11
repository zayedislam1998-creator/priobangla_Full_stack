import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Copy, Edit3, Image as ImageIcon, Layers, Plus, Save, Trash2, X } from 'lucide-react';
import { Page } from '../../types';
import {
  createProjectGadgetConfig,
  DEFAULT_PROJECT_MOBILE_LAYOUT,
  normalizeProjectGadgetDesignStyle,
  normalizeProjectGadgetPhotoFraming,
  type ProjectDetailColumnKind,
  type ProjectDetailColumns,
  type ProjectGadgetCard,
  type ProjectGadgetColumns,
  type ProjectGadgetConfig,
  type ProjectGadgetDesignStyle,
  type ProjectGadgetPhotoFraming,
  type ProjectGadgetSourceMode,
} from '../../domain/projectGadgets';
import { formatMobileLayoutBadge, normalizeMobileLayout } from '../../domain/mobileLayout';
import { MobileLayoutControls } from './ui/MobileLayoutControls';
import type { ProjectRecord } from '../../domain/projects';
import { projectGadgetService } from '../../services/projectGadgetService';
import { projectRepository } from '../../services/projectRepository';
import { MediaPicker } from '../ui/MediaPicker';

interface Props {
  notify?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

const input = 'h-9 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none focus:border-orange-400';
const pageLinks = [
  Page.IMLD_2026, Page.DONATE, Page.REGISTRATION, Page.BECOME_VOLUNTEER,
  Page.SPONSORSHIP, Page.MEDICAL_SUPPORT, Page.EVENTS, Page.GALLERY,
  Page.PROJECTS, Page.CONTACT, Page.ABOUT_US,
];

const styleLabel: Record<ProjectGadgetDesignStyle, string> = {
  'overlap-gallery': 'Overlap Gallery Cards',
  'flyer-poster-3d': '3D Flyer & Poster Stage',
  'editorial-spotlight': '3D Glass Editorial Deck',
};

const framingLabel: Record<ProjectGadgetPhotoFraming, string> = {
  auto: 'Auto (Per Design)',
  wide: 'Wide Landscape (16:10)',
  balanced: 'Balanced Card (4:3)',
  poster: 'Flyer / Poster (3:4)',
};

export const ProjectGadgetManager: React.FC<Props> = ({ notify }) => {
  const [configs, setConfigs] = useState<ProjectGadgetConfig[]>([]);
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [draft, setDraft] = useState<ProjectGadgetConfig | null>(null);
  const [viewMode, setViewMode] = useState<'list' | 'edit'>('list');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [expandedCardId, setExpandedCardId] = useState('');
  const [expandedDetailId, setExpandedDetailId] = useState('');
  const [pickerTarget, setPickerTarget] = useState<{ cardId: string; columnId?: string } | null>(null);

  const refresh = async (preferredId?: string) => {
    setLoadError('');
    try {
      const [all, projectPage] = await Promise.all([
        projectGadgetService.list(),
        projectRepository.listManaged('').catch(() => ({ items: [] as ProjectRecord[] })),
      ]);
      setConfigs(all);
      setProjects(projectPage.items);
      const nextId = preferredId !== undefined ? preferredId : selectedId;
      const selected = nextId ? all.find(item => item.id === nextId) || null : null;
      setSelectedId(selected?.id || '');
      setDraft(selected ? structuredClone(selected) : null);
      setExpandedCardId(selected?.cards[0]?.id || '');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load Project Visualizer.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
    const onProjectsChanged = () => { void refresh(); };
    window.addEventListener('prio-projects-changed', onProjectsChanged);
    return () => window.removeEventListener('prio-projects-changed', onProjectsChanged);
  }, []);

  const openEditor = (config: ProjectGadgetConfig) => {
    setSelectedId(config.id);
    setDraft(structuredClone(config));
    setExpandedCardId(config.cards[0]?.id || '');
    setViewMode('edit');
  };

  const patchCard = (id: string, patch: Partial<ProjectGadgetCard>) => {
    setDraft(current => current ? {
      ...current,
      cards: current.cards.map(card => card.id === id ? { ...card, ...patch } : card),
    } : current);
  };
  const patchDetail = (cardId: string, patch: Partial<ProjectGadgetCard['detail']>) => {
    setDraft(current => current ? {
      ...current,
      cards: current.cards.map(card => card.id === cardId
        ? { ...card, detail: { ...card.detail, ...patch, configured: true } }
        : card),
    } : current);
  };
  const patchDetailItem = (cardId: string, columnId: string, patch: Partial<ProjectGadgetCard['detail']['items'][number]>) => {
    setDraft(current => current ? {
      ...current,
      cards: current.cards.map(card => card.id === cardId ? {
        ...card,
        detail: {
          ...card.detail,
          configured: true,
          items: card.detail.items.map(item => item.id === columnId ? { ...item, ...patch } : item),
        },
      } : card),
    } : current);
  };
  const loadMedia = (cardId: string, columnId?: string) => setPickerTarget({ cardId, columnId });

  const create = async () => {
    setBusy(true);
    try {
      const base = createProjectGadgetConfig(configs.length + 1);
      const next: ProjectGadgetConfig = {
        ...base,
        id: `action_project_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: configs.length === 0 ? 'Homepage Project Showcase' : `Project Showcase ${configs.length + 1}`,
        columns: 4,
        sourceMode: 'live-projects',
        designStyle: 'overlap-gallery',
        photoFraming: 'auto',
        selectedProjectIds: [],
        maxItems: 4,
        galleryAutoplay: true,
        galleryIntervalMs: 3500,
      };
      await projectGadgetService.save(next);
      await refresh(next.id);
      setViewMode('edit');
      notify?.('New Project Visualizer created. Select projects below and click Save.', 'success');
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Project visualizer could not be created.', 'error');
    } finally { setBusy(false); }
  };

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return notify?.('Visualizer name is required.', 'error');
    setBusy(true);
    try {
      await projectGadgetService.save({ ...draft, name: draft.name.trim() });
      await refresh(draft.id);
      notify?.('Project Visualizer saved.', 'success');
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Project Visualizer could not be saved.', 'error');
    } finally { setBusy(false); }
  };

  const duplicate = async (targetId?: string) => {
    const id = targetId || draft?.id;
    if (!id) return;
    setBusy(true);
    try {
      const copyId = await projectGadgetService.duplicate(id);
      await refresh(copyId);
      setViewMode('edit');
      notify?.('Project Visualizer duplicated as an inactive copy.', 'success');
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Project Visualizer could not be duplicated.', 'error');
    } finally { setBusy(false); }
  };

  const remove = async (target?: ProjectGadgetConfig) => {
    const item = target || draft;
    if (!item) return;
    setBusy(true);
    try {
      await projectGadgetService.remove(item.id);
      if (draft?.id === item.id) {
        setViewMode('list');
      }
      await refresh('');
      notify?.('Project Visualizer deleted.', 'success');
    } catch (error) {
      notify?.(error instanceof Error ? error.message : 'Project Visualizer could not be deleted.', 'error');
    } finally { setBusy(false); }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-orange-200 border-t-orange-600" />
        <p className="mt-3 text-xs font-bold text-slate-500">Loading Project Visualizers…</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center">
        <p className="text-sm font-bold text-rose-800">{loadError}</p>
        <button type="button" onClick={() => { setLoading(true); void refresh(); }} className="mt-3 rounded-lg bg-rose-600 px-4 py-2 text-xs font-black text-white hover:bg-rose-700">
          Retry
        </button>
      </div>
    );
  }

  // List View: Show all saved Visualizers with count, style, selected projects count, Edit & Delete
  if (viewMode === 'list' || !draft) {
    return (
      <div className="space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div>
            <h3 className="text-sm font-black text-slate-900">Project Visualizers ({configs.length})</h3>
            <p className="text-xs text-slate-500">Create visualizers, choose which projects appear in each, and activate them in Page Sections CMS.</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={create}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-xs font-black text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-50"
          >
            <Plus size={12}/>New
          </button>
        </header>

        {configs.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
              <Layers size={22} />
            </div>
            <h3 className="mt-3 text-base font-black text-slate-900">No Project Visualizers Yet</h3>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
              Only projects added inside a Project Visualizer will appear on your pages. Click below to create your first visualizer.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={create}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-black text-white shadow-sm transition hover:bg-orange-700 disabled:opacity-50"
            >
              <Plus size={15} /> {busy ? 'Creating…' : 'Create Project Visualizer'}
            </button>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {configs.map(item => {
              const itemStyle = normalizeProjectGadgetDesignStyle(item.designStyle);
              const itemFraming = normalizeProjectGadgetPhotoFraming(item.photoFraming);
              const itemSource: ProjectGadgetSourceMode = item.sourceMode || 'live-projects';
              const selectedCount = (item.selectedProjectIds || []).length;
              return (
                <article key={item.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-orange-300 hover:shadow-md">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-black text-white">{item.instanceCode}</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${item.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                          {item.status === 'active' ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="rounded-lg bg-orange-50 px-2 py-0.5 text-[10px] font-black text-orange-700">
                          PC: {item.columns} Cols
                        </span>
                        <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {formatMobileLayoutBadge(normalizeMobileLayout(item.mobile, DEFAULT_PROJECT_MOBILE_LAYOUT, [1, 2]))}
                        </span>
                      </div>
                    </div>

                    <h4 className="mt-2.5 text-base font-black text-slate-900">{item.name}</h4>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-600">
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-indigo-700">{styleLabel[itemStyle]}</span>
                      {itemFraming !== 'auto' && (
                        <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-700">{framingLabel[itemFraming]}</span>
                      )}
                      <span>•</span>
                      <span>
                        {itemSource === 'live-projects'
                          ? `${selectedCount} Project${selectedCount === 1 ? '' : 's'} selected`
                          : `Manual Cards (${item.cards.slice(0, item.columns).filter(c => c.enabled).length})`}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    <button type="button" disabled={busy} onClick={() => void duplicate(item.id)} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50">
                      <Copy size={12} /> Duplicate
                    </button>
                    <button type="button" disabled={busy} onClick={() => void remove(item)} className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100">
                      <Trash2 size={12} /> Delete
                    </button>
                    <button type="button" onClick={() => openEditor(item)} className="inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 py-1.5 text-[11px] font-black text-white hover:bg-orange-700">
                      <Edit3 size={12} /> Edit Visualizer
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Editor View
  const visibleCards = draft.cards.slice(0, draft.columns);
  const designStyle = normalizeProjectGadgetDesignStyle(draft.designStyle);
  const photoFraming = normalizeProjectGadgetPhotoFraming(draft.photoFraming);
  const sourceMode: ProjectGadgetSourceMode = draft.sourceMode || 'live-projects';
  const selectedProjectIds = draft.selectedProjectIds || [];
  const publishedProjects = projects.filter(item => item.status === 'PUBLISHED');

  const toggleProjectSelection = (projectId: string) => {
    const exists = selectedProjectIds.includes(projectId);
    setDraft({
      ...draft,
      selectedProjectIds: exists
        ? selectedProjectIds.filter(id => id !== projectId)
        : [...selectedProjectIds, projectId],
    });
  };

  const moveSelectedProject = (projectId: string, direction: -1 | 1) => {
    const idx = selectedProjectIds.indexOf(projectId);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= selectedProjectIds.length) return;
    const next = [...selectedProjectIds];
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, selectedProjectIds: next });
  };

  return <div className="space-y-3">
    <header className="flex min-h-8 flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <div className="flex min-w-0 items-center gap-2">
        <button type="button" onClick={() => setViewMode('list')} className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-black text-slate-700 hover:bg-slate-100">
          <ArrowLeft size={13} /> All Visualizers ({configs.length})
        </button>
        <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-black text-white">{draft.instanceCode}</span>
        <h2 className="truncate text-sm font-black text-slate-950">{draft.name || 'Project Visualizer'}</h2>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" disabled={busy} onClick={create} className="inline-flex h-8 items-center gap-1 rounded-lg border bg-white px-2.5 text-[10px] font-black text-slate-700 hover:bg-slate-50"><Plus size={12}/>New</button>
        <button type="button" disabled={busy} onClick={() => void duplicate()} className="inline-flex h-8 items-center gap-1 rounded-lg border bg-white px-2.5 text-[10px] font-black text-slate-700 hover:bg-slate-50"><Copy size={12}/>Duplicate</button>
        <button type="button" disabled={busy} onClick={() => void remove()} className="inline-flex h-8 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-[10px] font-black text-rose-700 hover:bg-rose-100"><Trash2 size={12}/>Delete</button>
        <button type="button" disabled={busy} onClick={save} className="inline-flex h-8 items-center gap-1 rounded-lg bg-orange-600 px-3 text-[10px] font-black text-white hover:bg-orange-700"><Save size={12}/>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </header>

    <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_130px_140px_110px_100px]">
        <input aria-label="Gadget name" value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="Visualizer name" className={input}/>
        <select aria-label="Gadget type" value={draft.type} disabled className={input}><option value="action-project">Action Project</option></select>
        <select aria-label="Source mode" value={sourceMode} onChange={event => setDraft({ ...draft, sourceMode: event.target.value as ProjectGadgetSourceMode })} className={input}>
          <option value="live-projects">Selected Projects</option>
          <option value="manual">Manual Cards</option>
        </select>
        <select aria-label="Visible cards and columns" value={draft.columns} onChange={event => setDraft({ ...draft, columns: Number(event.target.value) as ProjectGadgetColumns })} className={input}><option value="3">3 columns</option><option value="4">4 columns</option><option value="5">5 columns</option><option value="6">6 columns</option></select>
        <select aria-label="Status" value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value as ProjectGadgetConfig['status'] })} className={input}><option value="active">Active</option><option value="inactive">Inactive</option></select>
      </div>

      {/* Design Style & Gallery Motion */}
      <div className="space-y-3 border-t border-slate-100 pt-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
              Card Design Style (3 Distinct Layouts — Live Sync)
            </span>
            <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-black text-orange-700">
              Active: {styleLabel[designStyle]}
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {[
              {
                id: 'overlap-gallery' as const,
                label: 'Overlap Gallery Cards',
                badge: 'Wide / Classic',
                sub: 'Polished white overlap sheet, soft gallery blur, glossy pink pill button.',
                preview: (
                  <div className="mb-2 flex h-14 flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                    <div className="h-7 bg-gradient-to-r from-slate-200 via-orange-100 to-slate-200" />
                    <div className="-mt-1.5 flex flex-1 flex-col items-center justify-center rounded-t-lg bg-white px-2">
                      <span className="h-1 w-10 rounded-full bg-slate-300" />
                      <span className="mt-1.5 h-2.5 w-14 rounded-full bg-gradient-to-r from-[#FF007A] to-[#FF1F8B]" />
                    </div>
                  </div>
                ),
              },
              {
                id: 'flyer-poster-3d' as const,
                label: '3D Flyer & Poster Stage',
                badge: 'Best for Flyers',
                sub: 'Uniform 3:4 full-poster zero-crop box, 3D offset back-plate, dark split CTA + zoom.',
                preview: (
                  <div className="relative mb-2 h-14 pr-1 pb-1">
                    <div className="absolute inset-x-1.5 bottom-0 top-1.5 rounded-lg bg-orange-200/80" />
                    <div className="relative flex h-full flex-col justify-between overflow-hidden rounded-lg border border-slate-200 bg-white p-1.5 shadow-sm">
                      <div className="mx-auto h-6 w-6 rounded bg-gradient-to-b from-orange-100 to-slate-200 ring-1 ring-slate-200" />
                      <div className="flex items-center justify-between rounded bg-slate-950 px-1.5 py-0.5">
                        <span className="h-1 w-8 rounded-full bg-white/80" />
                        <span className="h-2 w-2 rounded-sm bg-orange-500" />
                      </div>
                    </div>
                  </div>
                ),
              },
              {
                id: 'editorial-spotlight' as const,
                label: '3D Glass Editorial Deck',
                badge: 'Dark Luxury',
                sub: 'Sculpted dark-glass card, luminous accent rim, clickable dots & morphing CTA.',
                preview: (
                  <div className="mb-2 flex h-14 flex-col justify-between overflow-hidden rounded-bl-md rounded-br-xl rounded-tl-xl rounded-tr-md border border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950 p-1.5">
                    <div className="flex items-center justify-between">
                      <span className="rounded bg-orange-500 px-1 text-[7px] font-black text-white">01</span>
                      <div className="h-5 w-12 rounded bg-slate-800 ring-1 ring-white/15" />
                    </div>
                    <div className="flex items-center justify-between rounded-full border border-white/20 bg-white/10 px-1.5 py-0.5">
                      <span className="h-1 w-9 rounded-full bg-white/80" />
                      <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                    </div>
                  </div>
                ),
              },
            ].map(preset => {
              const active = designStyle === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDraft({ ...draft, designStyle: preset.id })}
                  className={`flex flex-col rounded-xl border p-2.5 text-left transition ${active ? 'border-orange-500 bg-orange-50/60 ring-2 ring-orange-200 shadow-sm' : 'border-slate-200 bg-white hover:border-orange-300 hover:bg-slate-50/60'}`}
                >
                  {preset.preview}
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black text-slate-900">{preset.label}</span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-black ${active ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                      {active ? 'Active' : preset.badge}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-snug text-slate-500">{preset.sub}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
            Photo / Flyer Frame
            <select
              aria-label="Photo framing"
              value={photoFraming}
              onChange={event => setDraft({ ...draft, photoFraming: event.target.value as ProjectGadgetPhotoFraming })}
              className={`mt-1 ${input}`}
            >
              <option value="auto">Auto (Best for Design)</option>
              <option value="wide">Wide Photo (16:10)</option>
              <option value="balanced">Balanced (4:3)</option>
              <option value="poster">Flyer / Poster (3:4 Full)</option>
            </select>
          </label>
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
            Gallery Auto-Slide
            <div className="mt-1 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button type="button" onClick={() => setDraft({ ...draft, galleryAutoplay: false })} className={`rounded py-1.5 text-[10px] font-black ${draft.galleryAutoplay === false ? 'bg-slate-800 text-white' : 'text-slate-500'}`}>Off</button>
              <button type="button" onClick={() => setDraft({ ...draft, galleryAutoplay: true })} className={`rounded py-1.5 text-[10px] font-black ${draft.galleryAutoplay !== false ? 'bg-emerald-600 text-white' : 'text-slate-500'}`}>On</button>
            </div>
          </div>
          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
            Slide Speed (ms)
            <input type="number" min="1500" step="500" value={draft.galleryIntervalMs ?? 3500} onChange={event => setDraft({ ...draft, galleryIntervalMs: Number(event.target.value) })} className={`mt-1 ${input}`} />
          </label>
          <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500">
            Max Items
            <input type="number" min="1" max="24" value={draft.maxItems ?? draft.columns} onChange={event => setDraft({ ...draft, maxItems: Number(event.target.value) })} className={`mt-1 ${input}`} />
          </label>
        </div>
      </div>

      {/* Dedicated Mobile Layout Controls */}
      <MobileLayoutControls
        value={normalizeMobileLayout(draft.mobile, DEFAULT_PROJECT_MOBILE_LAYOUT, [1, 2])}
        onChange={mobile => setDraft({ ...draft, mobile })}
        columnOptions={[1, 2]}
        rowOptions={[1, 2, 3, 4, 0]}
        label="Mobile Layout (Per Row, Rows & Swipe Slider)"
      />
    </section>

    {sourceMode === 'live-projects' && (
      <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-black text-slate-900">Selected Projects ({selectedProjectIds.length})</h3>
            <p className="text-[11px] text-slate-500">Only the projects you select below will display in this Visualizer.</p>
          </div>
          {selectedProjectIds.length > 0 && (
            <button type="button" onClick={() => setDraft({ ...draft, selectedProjectIds: [] })} className="rounded-lg border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-600 hover:bg-slate-50">
              Clear Selection
            </button>
          )}
        </div>

        {selectedProjectIds.length === 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            No projects selected yet. Check one or more published projects below and click <strong>Save</strong> to display them.
          </div>
        )}

        {selectedProjectIds.length > 0 && (
          <div className="flex flex-wrap gap-2 rounded-xl border border-orange-100 bg-orange-50/40 p-2.5">
            {selectedProjectIds.map((pid, idx) => {
              const proj = publishedProjects.find(p => p.id === pid);
              return (
                <div key={pid} className="inline-flex items-center gap-1.5 rounded-lg border border-orange-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-800 shadow-sm">
                  <span className="text-[10px] font-black text-orange-600">#{idx + 1}</span>
                  <span className="max-w-[160px] truncate">{proj?.title || pid}</span>
                  <button type="button" disabled={idx === 0} onClick={() => moveSelectedProject(pid, -1)} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" title="Move left"><ArrowUp size={11} /></button>
                  <button type="button" disabled={idx === selectedProjectIds.length - 1} onClick={() => moveSelectedProject(pid, 1)} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 disabled:opacity-30" title="Move right"><ArrowDown size={11} /></button>
                  <button type="button" onClick={() => toggleProjectSelection(pid)} className="rounded p-0.5 text-rose-500 hover:bg-rose-50" title="Remove"><X size={11} /></button>
                </div>
              );
            })}
          </div>
        )}

        {publishedProjects.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs font-semibold text-slate-500">
            No published projects available yet. Create and publish projects in the <strong>Projects</strong> tab first.
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {publishedProjects.map(project => {
              const checked = selectedProjectIds.includes(project.id);
              const photoCount = (project.cover ? 1 : 0) + project.images.length;
              return (
                <label key={project.id} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition ${checked ? 'border-orange-500 bg-orange-50/50 shadow-sm' : 'border-slate-200 bg-slate-50/40 hover:border-orange-200'}`}>
                  <input type="checkbox" checked={checked} onChange={() => toggleProjectSelection(project.id)} className="mt-0.5 h-3.5 w-3.5 accent-orange-600" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-black text-slate-900">{project.title}</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-slate-500">
                      {project.kind === 'MEDICAL_SUPPORT' ? 'Medical Support' : 'Community Project'} · {photoCount} photo{photoCount === 1 ? '' : 's'} · {project.albums.length} album{project.albums.length === 1 ? '' : 's'}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </section>
    )}

    <datalist id="project-gadget-links">{pageLinks.map(page => <option key={page} value={page}/>)}</datalist>
    {sourceMode === 'manual' && <section className="space-y-1 rounded-lg border bg-white p-1.5">
      <div className="flex h-6 items-center justify-between"><h3 className="text-xs font-black text-slate-900">Action items · {visibleCards.length}</h3><span className="rounded bg-slate-100 px-1.5 py-0.5 text-[8px] font-black text-slate-600">{draft.columns} columns</span></div>
      {visibleCards.map((card, index) => <details key={card.id} className="group rounded-lg border border-slate-200 bg-slate-50" open={expandedCardId === card.id} onToggle={event => {
        if (event.currentTarget.open) setExpandedCardId(card.id);
        else if (expandedCardId === card.id) setExpandedCardId('');
      }}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-2.5 py-2">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded bg-slate-900 text-[9px] font-black text-white">{index + 1}</span>
          <span className="min-w-0 flex-1 truncate text-xs font-black text-slate-800">{card.projectName || `Action Project ${index + 1}`}</span>
          <span className="text-[9px] font-bold text-slate-400">{card.enabled ? 'Visible' : 'Hidden'}</span>
          <span className="text-xs text-slate-400 transition group-open:rotate-90">›</span>
        </summary>
        <div className="border-t bg-white p-1.5">
          <div className="grid gap-1 xl:grid-cols-[.9fr_1.15fr_.65fr_.8fr_1.35fr_auto]">
            <input aria-label={`Project ${index + 1} name`} value={card.projectName} onChange={event => patchCard(card.id, { projectName: event.target.value })} placeholder="Project name" className={input}/>
            <input aria-label={`Project ${index + 1} description`} value={card.description} onChange={event => patchCard(card.id, { description: event.target.value })} placeholder="Short description" className={input}/>
            <input aria-label={`Project ${index + 1} button label`} value={card.buttonLabel} onChange={event => patchCard(card.id, { buttonLabel: event.target.value })} placeholder="Button name" className={input}/>
            <input aria-label={`Project ${index + 1} button link`} list="project-gadget-links" value={card.buttonLink} onChange={event => patchCard(card.id, { buttonLink: event.target.value })} placeholder="Page name or https://…" className={input}/>
            <div className="flex min-w-0 gap-1"><input aria-label={`Project ${index + 1} image`} value={card.imageUrl} onChange={event => patchCard(card.id, { imageUrl: event.target.value })} placeholder="Card image URL" className={input}/><button type="button" aria-label="Choose card image" onClick={() => loadMedia(card.id)} className="grid h-9 w-9 shrink-0 place-items-center rounded border hover:bg-orange-50"><ImageIcon size={15}/></button></div>
            <div className="flex h-9 items-center justify-end gap-2 rounded-lg border px-2 text-[9px] font-bold text-slate-600"><label className="flex items-center gap-1"><input type="checkbox" checked={card.enabled} onChange={event => patchCard(card.id, { enabled: event.target.checked })}/>Show</label><label className="flex items-center gap-1"><input type="checkbox" checked={card.openNewTab} onChange={event => patchCard(card.id, { openNewTab: event.target.checked })}/>New tab</label></div>
          </div>

          <details className="mt-1 rounded border border-slate-200" open={expandedDetailId === card.id} onToggle={event => {
            if (event.currentTarget.open) setExpandedDetailId(card.id);
            else if (expandedDetailId === card.id) setExpandedDetailId('');
          }}>
            <summary className="flex h-8 cursor-pointer list-none items-center gap-1.5 px-2 text-[9px] font-black uppercase tracking-wide text-slate-600">
              <span className="mr-auto">Destination page layout</span>
              <span className="flex items-center gap-1.5 normal-case" onClick={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()}>
                <select aria-label={`Project ${index + 1} detail columns`} value={card.detail.columns} onChange={event => patchDetail(card.id, { columns: Number(event.target.value) as ProjectDetailColumns })} className="h-6 w-20 rounded border border-slate-200 px-1 text-[9px] font-bold">
                  <option value="1">1 col</option><option value="2">2 cols</option><option value="3">3 cols</option><option value="4">4 cols</option>
                </select>
                <label className="inline-flex h-6 items-center gap-1 rounded border border-slate-200 px-1 text-[8px] font-bold text-slate-500">
                  H
                  <input aria-label={`Project ${index + 1} detail height`} type="range" min="0" max="640" step="10" value={card.detail.height} onChange={event => patchDetail(card.id, { height: Number(event.target.value) })} className="w-24 accent-orange-600"/>
                  <span className="w-9 text-right text-[8px] font-black text-slate-700">{card.detail.height}px</span>
                </label>
              </span>
              <span className="text-[10px] text-slate-400">›</span>
            </summary>
            <div className="border-t p-1.5">
              <div
                className="grid gap-1 overflow-x-auto"
                style={{ gridTemplateColumns: `repeat(${card.detail.columns}, minmax(150px, 1fr))` }}
              >
                {card.detail.items.slice(0, card.detail.columns).map((column, columnIndex) => <section key={column.id} className="min-w-0 rounded border border-slate-200 bg-white">
                  <div className="flex h-7 items-center gap-1 px-1.5">
                    <span className="grid h-4 w-4 place-items-center rounded bg-slate-900 text-[8px] font-black text-white">{columnIndex + 1}</span>
                    <span className="truncate text-[9px] font-black text-slate-700">Column {columnIndex + 1}</span>
                    <select aria-label={`Column ${columnIndex + 1} content type`} value={column.kind} onChange={event => patchDetailItem(card.id, column.id, { kind: event.target.value as ProjectDetailColumnKind })} className="ml-auto h-5 w-20 rounded border border-slate-200 px-1 text-[9px] font-bold">
                      <option value="html">HTML</option><option value="images">Pictures</option>
                    </select>
                  </div>
                  {column.kind === 'html' ? <textarea aria-label={`Column ${columnIndex + 1} HTML`} value={column.html} onChange={event => patchDetailItem(card.id, column.id, { html: event.target.value })} maxLength={50_000} spellCheck={false} placeholder="<div>...</div> <style>...</style> <script>...</script>" className="block h-20 w-full resize-y border-0 border-t border-slate-200 bg-slate-950 p-1.5 font-mono text-[9px] leading-4 text-emerald-300 outline-none"/>
                  : <div className="flex h-20 items-center gap-1 overflow-x-auto border-t border-slate-200 p-1">
                    <button type="button" onClick={() => void loadMedia(card.id, column.id)} className="inline-flex h-10 shrink-0 items-center gap-1 rounded border border-dashed border-orange-300 px-1.5 text-[8px] font-black text-orange-600"><ImageIcon size={11}/>Choose</button>
                    {column.imageUrls.map((url, imageIndex) => <div key={url} className="group relative h-10 w-12 shrink-0 overflow-hidden rounded border bg-slate-50"><img src={url} alt="" className="h-full w-full object-cover"/><button type="button" aria-label={`Remove image ${imageIndex + 1}`} onClick={() => patchDetailItem(card.id, column.id, { imageUrls: column.imageUrls.filter(item => item !== url) })} className="absolute right-0 top-0 grid h-3.5 w-3.5 place-items-center bg-rose-600 text-white"><X size={9}/></button></div>)}
                  </div>}
                </section>)}
              </div>
            </div>
          </details>
        </div>
      </details>)}
    </section>}

    {pickerTarget && <MediaPicker kind="photo" multiple={Boolean(pickerTarget.columnId)} onClose={() => setPickerTarget(null)} onPick={files => {
      const { cardId, columnId } = pickerTarget;
      if (!columnId) patchCard(cardId, { imageUrl: files[0].url });
      else {
        const current = draft.cards.find(card => card.id === cardId)?.detail.items.find(item => item.id === columnId);
        const imageUrls = [...new Set([...(current?.imageUrls ?? []), ...files.map(file => file.url)])].slice(0, 20);
        patchDetailItem(cardId, columnId, { imageUrls });
      }
      setPickerTarget(null);
    }}/>}
  </div>;
};
