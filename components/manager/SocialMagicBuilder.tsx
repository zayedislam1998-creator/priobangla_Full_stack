import React, { useState, useMemo } from 'react';
import { Plus, Save, Trash2, X, LayoutTemplate, AlertCircle, Video, Wand2 } from 'lucide-react';
import { galleryRepository } from '../../services/galleryRepository';
import type { DisplayLoadStrategy, GalleryDisplayRecord, DisplayPlacement } from '../../domain/media';
import { normalizeMobileLayout, type MobileLayoutConfig } from '../../domain/mobileLayout';
import { MobileLayoutControls } from './ui/MobileLayoutControls';
import { SOCIAL_MAGIC_PRESETS, ThemePresetPicker } from './galleryBuilder/ThemePresetPicker';
import { getDisplayInstanceCode, getHomeGadgetPlacementLabel, nextDisplayInstanceCode } from '../../services/homeGadgetCatalog';

const placementLabels: Record<DisplayPlacement, string> = {
  home_hero: getHomeGadgetPlacementLabel('home_hero'),
  home_showcase: getHomeGadgetPlacementLabel('home_showcase'),
  home_banner: getHomeGadgetPlacementLabel('home_banner'),
  home_tabs: getHomeGadgetPlacementLabel('home_tabs'),
  home_grid: getHomeGadgetPlacementLabel('home_grid'),
  home_video_gallery: getHomeGadgetPlacementLabel('home_video_gallery'),
  home_social_magic: getHomeGadgetPlacementLabel('home_social_magic'),
  unassigned: getHomeGadgetPlacementLabel('unassigned'),
};

const id = (prefix: string) => `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;

const youtubeIdFromUrl = (url: string) => {
  const match = url.match(/^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\/\?v=|&v=)([^#&?]*).*/);
  return match && match[2]?.length === 11 ? match[2] : null;
};

const autoThumbnail = (url: string) => {
  const ytId = youtubeIdFromUrl(url);
  if (ytId) return `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
  if (/facebook\.com|fb\.watch/i.test(url)) return '/images/prio-bangla-logo-cutout.png';
  return '';
};

const platformTitle = (url: string, index: number) => {
  if (/youtu\.be|youtube\.com/i.test(url)) return `YouTube video ${index + 1}`;
  if (/facebook\.com|fb\.watch/i.test(url)) return `Facebook video ${index + 1}`;
  if (/instagram\.com/i.test(url)) return `Instagram reel ${index + 1}`;
  return `Social video ${index + 1}`;
};

const extractUrls = (value: string) => value.match(/https?:\/\/[^\s,]+/gi) || [];


interface SocialLink {
  id: string;
  url: string;
  thumbnailUrl: string;
  title: string;
  channelName?: string;
  views?: string;
  type: 'general' | 'reel';
}

interface Props {
  notify: (message: string, type?: 'success' | 'info' | 'error') => void;
  displays: GalleryDisplayRecord[];
  onRefresh: () => void;
}

interface SocialMagicDraft {
  editingId: string | null;
  name: string;
  placement: DisplayPlacement;
  published: boolean;
  style: string;
  pcCols: number;
  mobCols: number;
  mobileLayout: MobileLayoutConfig;
  maxItems: number;
  autoSlide: boolean;
  loadStrategy: DisplayLoadStrategy;
  autoplay: boolean;
  slideInterval: number;
  slideAnimation: string;
  platformTheme: 'auto' | 'youtube' | 'facebook';
  links: SocialLink[];
  bulkUrls: string;
}

const createDefaultSocialDraft = (): SocialMagicDraft => ({
  editingId: null,
  name: '',
  placement: 'home_social_magic',
  published: true,
  style: 'social-followers',
  pcCols: 4,
  mobCols: 2,
  mobileLayout: { mode: 'grid', columns: 2, rows: 1 },
  maxItems: 4,
  autoSlide: true,
  loadStrategy: 'viewport',
  autoplay: true,
  slideInterval: 5,
  slideAnimation: 'smart-animated',
  platformTheme: 'auto',
  links: [],
  bulkUrls: '',
});

const buildLinksFromUrls = (urls: string[], currentLinks: SocialLink[]): SocialLink[] => {
  const existingByUrl = new Map<string, SocialLink>(currentLinks.map(link => [link.url, link]));
  const seen = new Set<string>();
  return urls
    .map(url => url.trim())
    .filter(url => {
      if (!/^https?:\/\//i.test(url) || seen.has(url)) return false;
      seen.add(url);
      return true;
    })
    .map((url, index) => {
      const existing = existingByUrl.get(url);
      return {
        id: existing?.id || id('link'),
        url,
        thumbnailUrl: existing?.thumbnailUrl || autoThumbnail(url),
        title: existing?.title || platformTitle(url, index),
        channelName: existing?.channelName || '',
        views: existing?.views || '',
        type: /shorts|reel|fb\.watch|instagram/i.test(url) ? 'reel' : (existing?.type || 'general'),
      };
    });
};

export const SocialMagicBuilder: React.FC<Props> = ({ notify, displays, onRefresh }) => {
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<SocialMagicDraft>(createDefaultSocialDraft);

  const patchDraft = (patch: Partial<SocialMagicDraft>) =>
    setDraft(current => ({ ...current, ...patch }));

  const socialDisplays = useMemo(() => displays.filter(d => d.kind === 'social_magic'), [displays]);

  const openCreate = () => {
    setDraft(createDefaultSocialDraft());
    setShowForm(true);
  };

  const openEdit = (d: GalleryDisplayRecord) => {
    const nextMob = normalizeMobileLayout(
      (d.behavior?.mobile as Record<string, unknown> | undefined) ?? d.behavior,
      { mode: 'grid', columns: ((d.behavior?.mobCols as number) === 1 ? 1 : 2), rows: 1 },
      [1, 2],
    );
    const savedLoadStrategy = d.behavior?.loadStrategy;
    const savedLinks = (d.behavior?.links as SocialLink[]) || [];
    setDraft({
      editingId: d.id,
      name: d.name,
      placement: d.placement,
      published: d.status === 'active',
      style: (d.behavior?.style as string) || 'social-followers',
      pcCols: (d.behavior?.pcCols as number) || 4,
      mobCols: nextMob.columns,
      mobileLayout: nextMob,
      maxItems: (d.behavior?.maxItems as number) || 4,
      autoSlide: d.behavior?.autoSlide !== false,
      loadStrategy: savedLoadStrategy === 'eager' || savedLoadStrategy === 'viewport' || savedLoadStrategy === 'interaction' ? savedLoadStrategy : 'viewport',
      autoplay: d.behavior?.autoplay !== false,
      slideInterval: (d.behavior?.slideInterval as number) || 5,
      slideAnimation: (d.behavior?.slideAnimation as string) || 'smart-animated',
      platformTheme: (d.behavior?.platformTheme as 'auto' | 'youtube' | 'facebook') || 'auto',
      links: savedLinks,
      bulkUrls: savedLinks.map(link => link.url).filter(Boolean).join('\n'),
    });
    setShowForm(true);
  };

  const applyBulkUrls = (value = draft.bulkUrls) => {
    const urls = extractUrls(value);
    const nextLinks = buildLinksFromUrls(urls, draft.links);
    patchDraft({ links: nextLinks, bulkUrls: urls.join('\n') });
    return nextLinks;
  };

  const save = async () => {
    if (!draft.name.trim()) {
      notify('Display name is required.', 'error');
      return;
    }
    const sourceLinks = applyBulkUrls(draft.bulkUrls);
    const seen = new Set<string>();
    const cleanLinks = sourceLinks
      .map((link, index) => {
        const url = link.url.trim();
        return {
          ...link,
          url,
          thumbnailUrl: link.thumbnailUrl.trim() || autoThumbnail(url),
          title: link.title.trim() || platformTitle(url, index),
          channelName: link.channelName?.trim() || '',
          views: link.views?.trim() || '',
        };
      })
      .filter(link => {
        if (!/^https?:\/\//i.test(link.url) || seen.has(link.url)) return false;
        seen.add(link.url);
        return true;
      });
    setBusy(true);
    try {
      const existingDisplay = draft.editingId ? displays.find(display => display.id === draft.editingId) : undefined;
      const instanceCode = existingDisplay
        ? getDisplayInstanceCode(existingDisplay, displays)
        : nextDisplayInstanceCode('social_magic', displays);
      await galleryRepository.saveDisplay({
        id: draft.editingId || id('display'),
        instanceCode,
        name: draft.name.trim(),
        kind: 'social_magic',
        sourceAlbumIds: [], 
        sourceFileIds: [],
        placement: draft.placement,
        behavior: {
          style: draft.style,
          pcCols: draft.pcCols,
          mobCols: draft.mobCols,
          maxItems: draft.maxItems,
          autoSlide: draft.autoSlide,
          autoplay: draft.autoplay,
          loadStrategy: draft.loadStrategy,
          slideInterval: draft.slideInterval,
          slideAnimation: draft.slideAnimation,
          platformTheme: draft.platformTheme,
          links: cleanLinks,
          mobile: draft.mobileLayout,
          mobileLayout: draft.mobileLayout.mode,
          mobileColumns: draft.mobileLayout.columns,
          mobileRows: draft.mobileLayout.rows,
        },
        status: draft.published ? 'active' : 'inactive',
      });
      setShowForm(false);
      onRefresh();
      notify(draft.editingId ? 'Display updated.' : 'Display created.', 'success');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Error saving display', 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (displayId: string, _displayName: string) => {
    try {
      await galleryRepository.deleteDisplay(displayId);
      onRefresh();
      notify('Display deleted.', 'info');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Error deleting display', 'error');
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            Social Magic
            <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">S-MAGIC</span>
          </h2>
          <p className="text-xs text-slate-500">Social cards and video reels.</p>
        </div>
        {!showForm && (
          <button onClick={openCreate} className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800">
            <Plus size={15} /> Create New
          </button>
        )}
      </div>

      {showForm ? (
        <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xs animate-in fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2.5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <LayoutTemplate size={16} className="text-slate-700" />
              {draft.editingId ? 'Edit' : 'New'} Social Magic
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700">
                <input type="checkbox" checked={draft.published} onChange={e => patchDraft({ published: e.target.checked })} className="h-3.5 w-3.5 accent-slate-900" />
                Published
              </label>
              <button disabled={busy} onClick={save} className="flex h-8 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-orange-700 disabled:opacity-50">
                <Save size={14} /> {draft.editingId ? 'Save Changes' : 'Save Display'}
              </button>
              <button onClick={() => setShowForm(false)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Close">
                <X size={16} />
              </button>
            </div>
          </div>

          <div className="space-y-3 p-3">
            {/* Row 1: Identity, Slot & Visual Style Dropdown */}
            <section className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block min-w-0">
                  <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Display Name</span>
                  <input value={draft.name} onChange={e => patchDraft({ name: e.target.value })} placeholder="e.g. Social Follower Cards" className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900" />
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Homepage Slot</span>
                  <select value={draft.placement} onChange={e => patchDraft({ placement: e.target.value as DisplayPlacement })} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                    {(['home_social_magic', 'home_hero', 'home_showcase', 'home_banner', 'home_tabs', 'home_grid', 'home_video_gallery'] as DisplayPlacement[]).map(slot => (
                      <option key={slot} value={slot}>{placementLabels[slot]}</option>
                    ))}
                    <option value="unassigned">{placementLabels.unassigned}</option>
                  </select>
                </label>
                <label className="block min-w-0">
                  <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Sliding Animation</span>
                  <select value={draft.slideAnimation} onChange={e => patchDraft({ slideAnimation: e.target.value })} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                    <option value="smart-animated">Smart Animated</option>
                    <option value="cinematic-slide">Cinematic Slide</option>
                    <option value="soft-fade-lift">Soft Fade Lift</option>
                    <option value="depth-zoom">Depth Zoom</option>
                    <option value="cascade-flow">Cascade Flow</option>
                    <option value="glass-swipe">Glass Swipe</option>
                  </select>
                </label>
              </div>
              {draft.placement !== 'unassigned' && draft.published && (
                <p className="mt-2 text-[11px] font-semibold text-amber-700">Note: Saving will activate this component in the selected homepage slot.</p>
              )}
            </section>

            {/* Row 2: Compact Showcase Theme Dropdown + Inline Columns, Items, Platform & Autoplay */}
            <ThemePresetPicker
              mode="dropdown"
              label="Social Showcase Style"
              activeValue={draft.style}
              options={SOCIAL_MAGIC_PRESETS}
              onChange={style => patchDraft({ style })}
              dropdownGridClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
              extraControls={
                <>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">PC Columns</span>
                    <select value={draft.pcCols} onChange={e => patchDraft({ pcCols: parseInt(e.target.value) })} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                      <option value="3">3 Columns</option>
                      <option value="4">4 Columns</option>
                      <option value="5">5 Columns</option>
                      <option value="6">6 Columns</option>
                    </select>
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Platform Theme</span>
                    <select value={draft.platformTheme} onChange={e => patchDraft({ platformTheme: e.target.value as 'auto' | 'youtube' | 'facebook' })} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                      <option value="auto">Auto Detect</option>
                      <option value="youtube">YouTube</option>
                      <option value="facebook">Facebook</option>
                    </select>
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Total Items</span>
                    <input type="number" min="1" max="24" value={draft.maxItems} onChange={e => patchDraft({ maxItems: parseInt(e.target.value) })} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900" />
                  </label>
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Interval (sec)</span>
                    <input type="number" min="2" max="30" value={draft.slideInterval} disabled={!draft.autoSlide} onChange={e => patchDraft({ slideInterval: parseInt(e.target.value) })} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none disabled:opacity-50 focus:border-slate-900" />
                  </label>
                </>
              }
              secondaryRow={
                <div className="grid gap-2.5 lg:grid-cols-3 lg:items-end">
                  <MobileLayoutControls
                    compact
                    value={draft.mobileLayout}
                    onChange={next => patchDraft({ mobileLayout: next, mobCols: next.columns })}
                    columnOptions={[1, 2]}
                    rowOptions={[1, 2, 3, 0]}
                    label="Mobile Reels Layout (< 768px)"
                  />
                  <label className="block min-w-0">
                    <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Smart Loading</span>
                    <select value={draft.loadStrategy} onChange={e => patchDraft({ loadStrategy: e.target.value as DisplayLoadStrategy })} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                      <option value="viewport">Load near the screen</option>
                      <option value="eager">Load immediately</option>
                      <option value="interaction">Load after visitor clicks</option>
                    </select>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Auto-slide</span>
                      <label className="flex h-9 cursor-pointer items-center justify-between rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-700">
                        <span>{draft.autoSlide ? 'On' : 'Manual'}</span>
                        <input type="checkbox" checked={draft.autoSlide} onChange={e => patchDraft({ autoSlide: e.target.checked })} className="h-3.5 w-3.5 accent-slate-900" />
                      </label>
                    </div>
                    <div>
                      <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Movement</span>
                      <div role="group" aria-label="Social gallery automatic movement" className="grid h-9 grid-cols-2 rounded-lg border border-slate-200/90 bg-white p-0.5">
                        <button type="button" aria-pressed={!draft.autoplay} onClick={() => patchDraft({ autoplay: false })} className={`rounded-md px-1.5 text-[10.5px] font-bold transition ${!draft.autoplay ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>Auto Off</button>
                        <button type="button" aria-pressed={draft.autoplay} onClick={() => patchDraft({ autoplay: true })} className={`rounded-md px-1.5 text-[10.5px] font-bold transition ${draft.autoplay ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}>Auto On</button>
                      </div>
                    </div>
                  </div>
                </div>
              }
            />

            {/* Row 3: Content Links & Preview */}
            <section className="rounded-xl border border-slate-200/90 bg-white p-3">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-900">Content Links &amp; Media ({draft.links.length})</h4>
                <button type="button" onClick={() => applyBulkUrls(draft.bulkUrls)} className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800">
                  <Wand2 size={13} /> Update Preview
                </button>
              </div>

              <div className="space-y-2.5">
                <textarea
                  value={draft.bulkUrls}
                  onChange={e => {
                    const value = e.target.value;
                    patchDraft({ bulkUrls: value, links: buildLinksFromUrls(extractUrls(value), draft.links) });
                  }}
                  onBlur={() => applyBulkUrls(draft.bulkUrls)}
                  rows={4}
                  placeholder={`One YouTube/Facebook/Instagram/TikTok URL per line\nhttps://www.youtube.com/watch?v=...`}
                  className="w-full rounded-lg border border-slate-200/90 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-800 outline-none focus:border-slate-900 focus:bg-white"
                />

                {draft.links.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                    {draft.links.slice(0, Math.min(draft.links.length, 8)).map((link, index) => (
                      <div key={link.id} className="rounded-lg border border-slate-200 bg-slate-50/50 p-1.5">
                        <div className="aspect-video overflow-hidden rounded bg-slate-100">
                          {link.thumbnailUrl ? (
                            <img src={link.thumbnailUrl} alt={link.title} className="h-full w-full object-cover" />
                          ) : (
                            <div className="grid h-full place-items-center">
                              <Video size={20} className="text-slate-300" />
                            </div>
                          )}
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[11px] font-semibold text-slate-700">{link.title || platformTitle(link.url, index)}</p>
                      </div>
                    ))}
                  </div>
                )}

                {draft.links.length === 0 && (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 py-6 text-center">
                    <Video size={20} className="mx-auto mb-1 text-slate-300" />
                    <p className="text-xs font-semibold text-slate-600">No links detected — paste video links above</p>
                  </div>
                )}
                {draft.links.length > draft.maxItems && (
                  <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs font-semibold text-amber-800">
                    <AlertCircle size={14} className="shrink-0" />
                    Added {draft.links.length} links; "Total Items" is set to {draft.maxItems} so only the first {draft.maxItems} will display.
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {socialDisplays.map(d => (
            <div key={d.id} className="group relative rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:border-slate-300">
              <div className="mb-3 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-white">{getDisplayInstanceCode(d, displays)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${d.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                      {d.status === 'active' ? 'Published' : 'Draft'}
                    </span>
                  </div>
                  <h3 className="truncate text-sm font-bold text-slate-900">{d.name}</h3>
                </div>
                <button onClick={() => remove(d.id, d.name)} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-rose-600 transition hover:bg-rose-50 sm:opacity-60 sm:group-hover:opacity-100" aria-label="Delete display">
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="mb-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Slot</span>
                  <span className="font-semibold text-slate-800">{placementLabels[d.placement] || d.placement}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Theme</span>
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold capitalize text-slate-800">{String(d.behavior?.style || 'social-followers').replace('-', ' ')}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Grid</span>
                  <span className="font-semibold text-slate-800">PC: {String(d.behavior?.pcCols || 4)} · Mob: {String(d.behavior?.mobCols || 2)}</span>
                </div>
              </div>

              <button onClick={() => openEdit(d)} className="h-9 w-full rounded-lg bg-slate-900 text-xs font-semibold text-white transition hover:bg-slate-800">
                Edit Settings
              </button>
            </div>
          ))}

          {socialDisplays.length === 0 && (
            <div className="col-span-full flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/50 py-14 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-xs">
                <LayoutTemplate size={20} className="text-slate-500" />
              </div>
              <h3 className="text-base font-bold text-slate-800">No Social Magic displays</h3>
              <p className="mb-5 mt-1 max-w-sm text-xs text-slate-500">Create your first social follower or video reels card section to display on your homepage.</p>
              <button onClick={openCreate} className="h-9 rounded-lg bg-slate-900 px-5 text-xs font-semibold text-white transition hover:bg-slate-800">
                Create New Display
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
