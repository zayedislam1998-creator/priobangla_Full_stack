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

export const SocialMagicBuilder: React.FC<Props> = ({ notify, displays, onRefresh }) => {
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [placement, setPlacement] = useState<DisplayPlacement>('home_social_magic');
  const [published, setPublished] = useState(true);
  
  const [style, setStyle] = useState('social-followers');
  const [pcCols, setPcCols] = useState(4);
  const [mobCols, setMobCols] = useState(2);
  const [mobileLayout, setMobileLayout] = useState<MobileLayoutConfig>({ mode: 'grid', columns: 2, rows: 1 });
  const [maxItems, setMaxItems] = useState(4);
  const [autoSlide, setAutoSlide] = useState(true);
  const [loadStrategy, setLoadStrategy] = useState<DisplayLoadStrategy>('viewport');
  const [autoplay, setAutoplay] = useState(true);
  const [slideInterval, setSlideInterval] = useState(5);
  const [slideAnimation, setSlideAnimation] = useState('smart-animated');
  const [platformTheme, setPlatformTheme] = useState<'auto' | 'youtube' | 'facebook'>('auto');
  
  const [links, setLinks] = useState<SocialLink[]>([]);
  const [bulkUrls, setBulkUrls] = useState('');

  const socialDisplays = useMemo(() => displays.filter(d => d.kind === 'social_magic'), [displays]);

  const openCreate = () => {
    setEditingId(null);
    setName('');
    setPlacement('home_social_magic');
    setPublished(true);
    setStyle('social-followers');
    setPcCols(4);
    setMobCols(2);
    setMobileLayout({ mode: 'grid', columns: 2, rows: 1 });
    setMaxItems(4);
    setAutoSlide(true);
    setLoadStrategy('viewport');
    setAutoplay(true);
    setSlideInterval(5);
    setSlideAnimation('smart-animated');
    setPlatformTheme('auto');
    setLinks([]);
    setBulkUrls('');
    setShowForm(true);
  };

  const openEdit = (d: GalleryDisplayRecord) => {
    setEditingId(d.id);
    setName(d.name);
    setPlacement(d.placement);
    setPublished(d.status === 'active');
    setStyle((d.behavior?.style as string) || 'social-followers');
    setPcCols((d.behavior?.pcCols as number) || 4);
    const nextMob = normalizeMobileLayout(
      (d.behavior?.mobile as Record<string, unknown> | undefined) ?? d.behavior,
      { mode: 'grid', columns: ((d.behavior?.mobCols as number) === 1 ? 1 : 2), rows: 1 },
      [1, 2],
    );
    setMobCols(nextMob.columns);
    setMobileLayout(nextMob);
    setMaxItems((d.behavior?.maxItems as number) || 4);
    setAutoSlide(d.behavior?.autoSlide !== false);
    const savedLoadStrategy = d.behavior?.loadStrategy;
    setLoadStrategy(savedLoadStrategy === 'eager' || savedLoadStrategy === 'viewport' || savedLoadStrategy === 'interaction' ? savedLoadStrategy : 'viewport');
    setAutoplay(d.behavior?.autoplay !== false);
    setSlideInterval((d.behavior?.slideInterval as number) || 5);
    setSlideAnimation((d.behavior?.slideAnimation as string) || 'smart-animated');
    setPlatformTheme((d.behavior?.platformTheme as 'auto' | 'youtube' | 'facebook') || 'auto');
    const savedLinks = (d.behavior?.links as SocialLink[]) || [];
    setLinks(savedLinks);
    setBulkUrls(savedLinks.map(link => link.url).filter(Boolean).join('\n'));
    setShowForm(true);
  };

  const buildLinksFromUrls = (urls: string[], currentLinks = links): SocialLink[] => {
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

  const applyBulkUrls = async (value = bulkUrls) => {
    const urls = extractUrls(value);
    const nextLinks = buildLinksFromUrls(urls);
    setLinks(nextLinks);
    setBulkUrls(urls.join('\n'));
    return nextLinks;
  };

  const save = async () => {
    if (!name.trim()) {
      notify('Display name is required.', 'error');
      return;
    }
    const sourceLinks = await applyBulkUrls(bulkUrls);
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
      const existingDisplay = editingId ? displays.find(display => display.id === editingId) : undefined;
      const instanceCode = existingDisplay
        ? getDisplayInstanceCode(existingDisplay, displays)
        : nextDisplayInstanceCode('social_magic', displays);
      await galleryRepository.saveDisplay({
        id: editingId || id('display'),
        instanceCode,
        name: name.trim(),
        kind: 'social_magic',
        sourceAlbumIds: [], 
        sourceFileIds: [],
        placement,
        behavior: { style, pcCols, mobCols, maxItems, autoSlide, autoplay, loadStrategy, slideInterval, slideAnimation, platformTheme, links: cleanLinks, mobile: mobileLayout, mobileLayout: mobileLayout.mode, mobileColumns: mobileLayout.columns, mobileRows: mobileLayout.rows },
        status: published ? 'active' : 'inactive'
      });
      setShowForm(false);
      onRefresh();
      notify(editingId ? 'Display updated.' : 'Display created.', 'success');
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
          <h2 className="flex items-center gap-2 text-base font-black text-slate-800">
            Social Magic
            <span className="rounded bg-slate-900 px-1.5 py-0.5 text-[8px] font-black tracking-wide text-white">S-MAGIC</span>
          </h2>
          <p className="text-[10px] text-slate-500">Social cards and video reels.</p>
        </div>
        {!showForm && (
          <button onClick={openCreate} className="flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-orange-700">
            <Plus size={18} /> Create New
          </button>
        )}
      </div>

      {showForm ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm animate-in fade-in">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
            <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <LayoutTemplate size={18} className="text-orange-600" />
              {editingId ? 'Edit' : 'Build New'} Social Magic
            </h3>
            <button onClick={() => setShowForm(false)} className="p-2 text-slate-400 hover:bg-slate-200 hover:text-slate-700 rounded-full transition-colors">
              <X size={20} />
            </button>
          </div>

          <div className="space-y-3 p-3">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1">
                <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Display Name</label>
                <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Social Follower Cards" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none transition-all" />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Homepage Slot</label>
                <select value={placement} onChange={e => setPlacement(e.target.value as DisplayPlacement)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none">
                  {(['home_social_magic', 'home_hero', 'home_showcase', 'home_banner', 'home_tabs', 'home_grid', 'home_video_gallery'] as DisplayPlacement[]).map(slot => (
                    <option key={slot} value={slot}>{placementLabels[slot]}</option>
                  ))}
                  <option value="unassigned">{placementLabels.unassigned}</option>
                </select>
                {placement !== 'unassigned' && published && (
                  <p className="text-[10px] text-amber-600 mt-1 font-bold">This will override any active display in the selected slot.</p>
                )}
              </div>
              <label className="flex items-center gap-3 self-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 mt-1">
                <input type="checkbox" checked={published} onChange={e => setPublished(e.target.checked)} className="h-4 w-4 accent-orange-600" />
                <span><b className="block text-sm text-slate-700">Publish now</b><small className="text-slate-400">Visible on homepage</small></span>
              </label>
            </div>

            <div className="pt-6 border-t border-slate-100 space-y-5">
              <ThemePresetPicker
                label="Social Showcase Style"
                activeValue={style}
                options={SOCIAL_MAGIC_PRESETS}
                onChange={setStyle}
                columnsClass="sm:grid-cols-3"
              />
              <h4 className="text-sm font-black text-slate-800 mb-4 uppercase tracking-wider">Design & Layout Settings</h4>
              <div className="grid md:grid-cols-4 gap-6">
                <div className="space-y-1">
                  <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Section Style</label>
                  <select value={style} onChange={e => setStyle(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none cursor-pointer">
                    <option value="social-followers">Social Follower Cards</option>
                    <option value="video-reels">Video Reels Cards</option>
                    <option value="3d-social-stack">3D Glass Social Showcase</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">PC Columns</label>
                  <select value={pcCols} onChange={e => setPcCols(parseInt(e.target.value))} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none cursor-pointer">
                    <option value="3">3 Columns</option>
                    <option value="4">4 Columns</option>
                    <option value="5">5 Columns</option>
                    <option value="6">6 Columns</option>
                  </select>
                </div>
                <div className="space-y-1 md:col-span-2">
                  <MobileLayoutControls
                    compact
                    value={mobileLayout}
                    onChange={next => {
                      setMobileLayout(next);
                      setMobCols(next.columns);
                    }}
                    columnOptions={[1, 2]}
                    rowOptions={[1, 2, 3, 0]}
                    label="Mobile Reels Layout (< 768px)"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Total Items Shown</label>
                  <input type="number" min="1" max="24" value={maxItems} onChange={e => setMaxItems(parseInt(e.target.value))} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none" />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Sliding Animation</label>
                  <select value={slideAnimation} onChange={e => setSlideAnimation(e.target.value)} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none cursor-pointer">
                    <option value="smart-animated">Smart Animated</option>
                    <option value="cinematic-slide">Cinematic Slide</option>
                    <option value="soft-fade-lift">Soft Fade Lift</option>
                    <option value="depth-zoom">Depth Zoom</option>
                    <option value="cascade-flow">Cascade Flow</option>
                    <option value="glass-swipe">Glass Swipe</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Platform Theme</label>
                  <select value={platformTheme} onChange={e => setPlatformTheme(e.target.value as 'auto' | 'youtube' | 'facebook')} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none cursor-pointer">
                    <option value="auto">Auto Detect</option>
                    <option value="youtube">YouTube</option>
                    <option value="facebook">Facebook</option>
                  </select>
                </div>
                <div className="space-y-1 rounded-xl border border-indigo-100 bg-indigo-50/60 p-3">
                  <label className="text-[11px] font-black uppercase tracking-widest text-indigo-700">Smart Loading</label>
                  <select value={loadStrategy} onChange={e => setLoadStrategy(e.target.value as DisplayLoadStrategy)} className="w-full bg-white border border-indigo-100 rounded-xl px-3 py-2.5 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none cursor-pointer">
                    <option value="viewport">Load near the screen</option>
                    <option value="eager">Load immediately</option>
                    <option value="interaction">Load after visitor clicks</option>
                  </select>
                  <p className="text-[10px] leading-relaxed text-slate-500">Smart mode avoids fetching this section until it is close to view.</p>
                </div>
                <div className="space-y-2 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-3">
                  <b className="block text-sm text-slate-700">Allow automatic movement</b>
                  <div role="group" aria-label="Social gallery automatic movement" className="grid grid-cols-2 rounded-lg border border-indigo-100 bg-white p-1">
                    <button type="button" aria-pressed={!autoplay} onClick={() => setAutoplay(false)} className={`rounded-md px-3 py-2 text-xs font-black transition ${!autoplay ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-slate-50'}`}>Auto Off</button>
                    <button type="button" aria-pressed={autoplay} onClick={() => setAutoplay(true)} className={`rounded-md px-3 py-2 text-xs font-black transition ${autoplay ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:bg-slate-50'}`}>Auto On</button>
                  </div>
                  <small className="text-slate-400">Runs only as the active visible section and pauses on hover or focus.</small>
                </div>
                <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <input type="checkbox" checked={autoSlide} onChange={e => setAutoSlide(e.target.checked)} className="h-4 w-4 accent-orange-600" />
                  <span><b className="block text-sm text-slate-700">Autoplay slide</b><small className="text-slate-400">Manual when disabled</small></span>
                </label>
                <div className="space-y-1">
                  <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Slide Interval</label>
                  <div className="relative">
                    <input type="number" min="2" max="30" value={slideInterval} disabled={!autoSlide} onChange={e => setSlideInterval(parseInt(e.target.value))} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 pr-14 text-sm font-medium focus:ring-2 focus:ring-orange-500 outline-none disabled:opacity-50" />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400">SEC</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-6 border-t border-slate-100">
              <div className="flex items-center justify-between gap-3 mb-4">
                <h4 className="text-sm font-black text-slate-800 uppercase tracking-wider">Content Links & Media</h4>
                <button onClick={() => applyBulkUrls(bulkUrls)} className="flex items-center gap-1.5 rounded-lg bg-orange-100 px-3 py-1.5 text-xs font-bold text-orange-700 hover:bg-orange-200 transition-colors">
                  <Wand2 size={14} /> Update Preview
                </button>
              </div>
              
              <div className="space-y-3">
                <textarea
                  value={bulkUrls}
                  onChange={e => {
                    const value = e.target.value;
                    setBulkUrls(value);
                    setLinks(buildLinksFromUrls(extractUrls(value)));
                  }}
                  onBlur={() => applyBulkUrls(bulkUrls)}
                  rows={8}
                  placeholder={`One YouTube/Facebook/Instagram/TikTok URL per line
https://www.youtube.com/watch?v=...
https://youtu.be/...`}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium leading-6 outline-none transition-all focus:ring-2 focus:ring-orange-500"
                />

                {links.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {links.slice(0, Math.min(links.length, 8)).map((link, index) => (
                      <div key={link.id} className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
                        <div className="aspect-video overflow-hidden rounded-lg bg-slate-100">
                          {link.thumbnailUrl ? (
                            <img src={link.thumbnailUrl} alt={link.title} className="h-full w-full object-cover" />
                          ) : (
                            <div className="grid h-full place-items-center">
                              <Video size={22} className="text-slate-300" />
                            </div>
                          )}
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs font-bold text-slate-700">{link.title || platformTitle(link.url, index)}</p>
                      </div>
                    ))}
                  </div>
                )}
                
                {links.length === 0 && (
                  <div className="py-8 text-center border-2 border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                    <Video size={24} className="mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-bold text-slate-600">No links detected</p>
                    <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">Paste many video links into the box above. Only up to {maxItems} will be displayed.</p>
                  </div>
                )}
                {links.length > maxItems && (
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-700 bg-amber-50 p-3 rounded-lg border border-amber-200">
                    <AlertCircle size={14} />
                    You have added {links.length} links, but "Total Items Shown" is set to {maxItems}. Only the first {maxItems} will be displayed.
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2">
            <button onClick={() => setShowForm(false)} className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors">Cancel</button>
            <button disabled={busy} onClick={save} className="flex items-center gap-2 rounded-xl bg-slate-900 px-7 py-2.5 text-sm font-bold text-white hover:bg-black transition-all">
              <Save size={16} /> {editingId ? 'Update Settings' : 'Save New Display'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {socialDisplays.map(d => (
            <div key={d.id} className="bg-white border rounded-2xl p-5 shadow-sm hover:shadow-md transition-shadow relative group">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`w-2 h-2 rounded-full ${d.status === 'active' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">{d.status === 'active' ? 'Published' : 'Draft'}</span>
                  </div>
                  <h3 className="font-bold text-slate-800 text-lg">{d.name}</h3>
                  <p className="mt-1 text-[10px] font-black uppercase tracking-wider text-orange-600">{getDisplayInstanceCode(d, displays)}</p>
                </div>
                <div className="flex bg-slate-100 rounded-lg p-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => remove(d.id, d.name)} className="p-1.5 text-rose-500 hover:bg-white rounded-md"><Trash2 size={14} /></button>
                </div>
              </div>
              
              <div className="space-y-2 mb-6">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">Placement:</span>
                  <span className="font-bold text-slate-700">{placementLabels[d.placement] || d.placement}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">Style:</span>
                  <span className="font-bold text-orange-600 bg-orange-50 px-2 py-0.5 rounded capitalize">{String(d.behavior?.style || 'social-followers').replace('-', ' ')}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 font-medium">Columns:</span>
                  <span className="font-bold text-slate-700">PC: {String(d.behavior?.pcCols || 4)} | Mob: {String(d.behavior?.mobCols || 2)}</span>
                </div>
              </div>
              
              <button onClick={() => openEdit(d)} className="w-full bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-sm py-2 rounded-xl transition-colors">
                Edit Settings
              </button>
            </div>
          ))}
          
          {socialDisplays.length === 0 && (
            <div className="col-span-full py-16 flex flex-col items-center justify-center border-2 border-dashed border-slate-200 rounded-3xl bg-slate-50/50">
              <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
                <LayoutTemplate size={24} className="text-slate-400" />
              </div>
              <h3 className="font-bold text-slate-700 text-lg">No Social Magic displays</h3>
              <p className="text-slate-500 text-sm mt-1 mb-6 text-center max-w-sm">Create your first social follower or video reels card section to display on your homepage.</p>
              <button onClick={openCreate} className="rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-bold text-white shadow-md hover:bg-orange-700 transition-all">
                Create New Display
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
