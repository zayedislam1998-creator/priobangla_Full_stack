import type { Dispatch, SetStateAction } from 'react';
import { LayoutGrid, MonitorPlay, Save, X } from 'lucide-react';
import type { DisplayKind, DisplayLoadStrategy, DisplayPlacement } from '../../../domain/media';
import type { MobileLayoutConfig } from '../../../domain/mobileLayout';
import { MobileLayoutControls } from '../ui/MobileLayoutControls';
import { placementLabels } from './displayBuilderConstants';

interface DisplayFormHeaderProps {
  displayTab: DisplayKind;
  editingDisplayId: string | null;
  displayName: string;
  setDisplayName: Dispatch<SetStateAction<string>>;
  displayPlacement: DisplayPlacement;
  setDisplayPlacement: Dispatch<SetStateAction<DisplayPlacement>>;
  displayPublished: boolean;
  setDisplayPublished: Dispatch<SetStateAction<boolean>>;
  displayLoadStrategy: DisplayLoadStrategy;
  setDisplayLoadStrategy: Dispatch<SetStateAction<DisplayLoadStrategy>>;
  displayAutoplay: boolean;
  setDisplayAutoplay: Dispatch<SetStateAction<boolean>>;
  displaySaveDisabled: boolean;
  saveDisplay: () => Promise<void>;
  busy: boolean;
  setShowDisplayForm: Dispatch<SetStateAction<boolean>>;
  setEditingDisplayId: Dispatch<SetStateAction<string | null>>;
  setSliderStyle: Dispatch<SetStateAction<string>>;
  sliderStyle: string;
  setSliderColumns: Dispatch<SetStateAction<number>>;
  sliderColumns: number;
  setBannerHeight: Dispatch<SetStateAction<string>>;
  bannerHeight: string;
  setBannerStyle: Dispatch<SetStateAction<string>>;
  bannerStyle: string;
  setBannerTheme: Dispatch<SetStateAction<string>>;
  bannerTheme: string;
  setBannerSpeed: Dispatch<SetStateAction<number>>;
  bannerSpeed: number;
  setTabsStyle: Dispatch<SetStateAction<string>>;
  tabsStyle: string;
  setTabsPhotoLayout: Dispatch<SetStateAction<string>>;
  tabsPhotoLayout: string;
  setTabsCardFrame: Dispatch<SetStateAction<string>>;
  tabsCardFrame: string;
  setTabsColumns: Dispatch<SetStateAction<number>>;
  tabsColumns: number;
  setTabsAutoplay: Dispatch<SetStateAction<boolean>>;
  tabsAutoplay: boolean;
  setTabsAutoInterval: Dispatch<SetStateAction<number>>;
  tabsAutoInterval: number;
  setGridLayout: Dispatch<SetStateAction<string>>;
  gridLayout: string;
  setGridCardFrame: Dispatch<SetStateAction<string>>;
  gridCardFrame: string;
  setGridColumns: Dispatch<SetStateAction<number>>;
  gridColumns: number;
  setGridAspect: Dispatch<SetStateAction<string>>;
  gridAspect: string;
  setVideoStyle: Dispatch<SetStateAction<string>>;
  videoStyle: string;
  setDisplayLimit: Dispatch<SetStateAction<number>>;
  displayLimit: number;
  mobileLayout: MobileLayoutConfig;
  setMobileLayout: Dispatch<SetStateAction<MobileLayoutConfig>>;
  wideShowAdvanced?: boolean;
  setWideShowAdvanced?: Dispatch<SetStateAction<boolean>>;
}

export function DisplayFormHeader(p: DisplayFormHeaderProps) {
  const {
    displayTab, editingDisplayId, displayName, setDisplayName, displayPlacement,
    setDisplayPlacement, displayPublished, setDisplayPublished, displayLoadStrategy,
    setDisplayLoadStrategy, displayAutoplay, setDisplayAutoplay, displaySaveDisabled,
    saveDisplay, busy, setShowDisplayForm, setEditingDisplayId, sliderStyle,
    setSliderStyle, sliderColumns, setSliderColumns, bannerHeight, setBannerHeight,
    bannerStyle, setBannerStyle, bannerTheme, setBannerTheme, bannerSpeed, setBannerSpeed, tabsStyle, setTabsStyle,
    tabsPhotoLayout, setTabsPhotoLayout, tabsCardFrame, setTabsCardFrame,
    tabsColumns, setTabsColumns, tabsAutoplay, setTabsAutoplay, tabsAutoInterval,
    setTabsAutoInterval, gridLayout, setGridLayout, gridCardFrame, setGridCardFrame, gridColumns, setGridColumns,
    gridAspect, setGridAspect, videoStyle, setVideoStyle, displayLimit, setDisplayLimit,
    mobileLayout, setMobileLayout, wideShowAdvanced, setWideShowAdvanced,
  } = p;
  return (
    <>
                  {displayTab === 'wide_slider' ? (
                    <>
                      <div className="flex items-center gap-2 px-1">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-white">
                          <MonitorPlay size={15} />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900">{editingDisplayId ? 'Edit Wide Slider' : 'New Wide Slider'}</p>
                          <p className="text-[11px] text-slate-500">Compact settings, live preview framing &amp; media library</p>
                        </div>
                      </div>
                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        {setWideShowAdvanced && (
                          <button
                            type="button"
                            onClick={() => setWideShowAdvanced(prev => !prev)}
                            className={`flex h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition ${
                              wideShowAdvanced
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            Loading &amp; Sizing
                          </button>
                        )}
                        <label className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700">
                          <input aria-label="Publish now" type="checkbox" checked={displayPublished} onChange={e => setDisplayPublished(e.target.checked)} className="h-3.5 w-3.5 accent-slate-900" />
                          Published
                        </label>
                        <button disabled={displaySaveDisabled} onClick={saveDisplay} className="flex h-8 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-bold text-white shadow-sm hover:bg-orange-700 disabled:opacity-40">
                          {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Save size={14} />}
                          Save Slider
                        </button>
                        <button onClick={() => { setShowDisplayForm(false); setEditingDisplayId(null); }} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Close editor">
                          <X size={16} />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="flex items-center gap-1.5 px-1 text-xs font-black text-slate-800"><LayoutGrid size={15} className="text-orange-600"/>Title</span>
                      <label className="min-w-[150px] flex-1"><span className="sr-only">Display title</span><input name="gallery-display-title" autoComplete="off" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Display title" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-orange-400" /></label>
                      <label><span className="sr-only">Homepage slot</span><select value={displayPlacement} onChange={e => setDisplayPlacement(e.target.value as DisplayPlacement)} className="max-w-48 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold outline-none">{(['home_hero', 'home_showcase', 'home_banner', 'home_tabs', 'home_grid', 'home_video_gallery', 'unassigned'] as DisplayPlacement[]).map(slot => <option key={slot} value={slot}>{placementLabels[slot]}</option>)}</select></label>
                      <label className="flex h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-bold text-slate-600"><input aria-label="Publish now" type="checkbox" checked={displayPublished} onChange={e => setDisplayPublished(e.target.checked)} className="h-3.5 w-3.5 accent-orange-600"/>Published</label>
                      <details className="relative">
                        <summary className="cursor-pointer list-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-600">Options</summary>
                        <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-72 space-y-2 rounded-lg border border-slate-200 bg-white p-3 shadow-xl">
                          <div className="space-y-2 rounded-lg border border-indigo-100 bg-indigo-50/60 p-2.5">
                            <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700">Smart loading & autoplay</p>
                            <label className="block text-xs font-bold text-slate-600">When should this gallery load?
                              <select value={displayLoadStrategy} onChange={e => setDisplayLoadStrategy(e.target.value as DisplayLoadStrategy)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5">
                                <option value="viewport">Smart — near the screen</option>
                                <option value="eager">Immediately with the page</option>
                                <option value="interaction">Only after visitor clicks Load</option>
                              </select>
                            </label>
                            <div className="space-y-1.5">
                              <span className="block text-xs font-bold text-slate-600">Automatic movement</span>
                              <div role="group" aria-label="Gallery automatic movement" className="grid grid-cols-2 rounded-lg border border-indigo-100 bg-white p-1">
                                <button type="button" aria-pressed={!displayAutoplay} onClick={() => setDisplayAutoplay(false)} className={`rounded-md px-3 py-1.5 text-[11px] font-black transition ${!displayAutoplay ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'}`}>Auto Off</button>
                                <button type="button" aria-pressed={displayAutoplay} onClick={() => setDisplayAutoplay(true)} className={`rounded-md px-3 py-1.5 text-[11px] font-black transition ${displayAutoplay ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'}`}>Auto On</button>
                              </div>
                            </div>
                            <p className="text-[10px] leading-relaxed text-slate-500">Allow automatic movement while the gallery is visible. Only the active screen section moves; hover, keyboard focus, background tabs and reduced-motion mode pause it.</p>
                          </div>
                          {displayTab === 'slider' && <><label className="block text-xs font-bold text-slate-600">Design style<select value={sliderStyle} onChange={e => setSliderStyle(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="classic">Classic clean</option><option value="glassmorphism">Frosted glass mat</option><option value="modern-card">Gallery mat cards</option><option value="cinematic">Cinematic spotlight</option><option value="3d-coverflow">3D Perspective Coverflow</option><option value="layered-polaroid">3D Layered Polaroid Deck</option></select></label><label className="block text-xs text-slate-500">Columns<select value={sliderColumns} onChange={e => setSliderColumns(Number(e.target.value))} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="4">4 columns</option><option value="5">5 columns</option><option value="6">6 columns</option></select></label></>}
                          {displayTab === 'banner' && <><label className="block text-xs font-bold text-slate-600">Banner theme<select value={bannerTheme} onChange={e => setBannerTheme(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="clean-banner">Clean Hero Banner</option><option value="3d-elevated-card">3D Elevated Frame</option><option value="layered-ribbon">Layered Ribbon Stage</option><option value="glass-stage">Frosted Glass Stage</option><option value="split-collage-banner">3D Split Collage Banner</option></select></label><label className="block text-xs text-slate-500">Banner format<select value={bannerHeight} onChange={e => setBannerHeight(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="compact">Compact strip</option><option value="cinematic">Cinematic banner</option><option value="hero">Large hero</option></select></label><label className="block text-xs text-slate-500">Transition<select value={bannerStyle} onChange={e => setBannerStyle(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="classic">Classic slide</option><option value="fade">Elegant fade</option><option value="parallax">Ken Burns parallax</option><option value="curtain">Curtain reveal</option></select></label><label className="block text-xs text-slate-500">Autoplay speed (ms)<input type="number" min="2000" step="500" value={bannerSpeed} onChange={e => setBannerSpeed(Number(e.target.value))} className="mt-1 w-full rounded-md border px-2 py-1.5"/></label></>}
                          {displayTab === 'tabs' && <><label className="block text-xs font-bold text-slate-600">Tab style<select value={tabsStyle} onChange={e => setTabsStyle(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="glass-pills">Modern pills</option><option value="modern-underline">Minimal underline</option><option value="segmented">Segmented</option><option value="neon-glow">Neon glow</option></select></label><label className="block text-xs font-bold text-slate-600">Photo collage layout<select value={tabsPhotoLayout} onChange={e => setTabsPhotoLayout(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="uniform">Classic grid</option><option value="magazine-collage">Editorial magazine collage</option><option value="mosaic-story">Story mosaic</option><option value="polaroid-scatter">Polaroid scrapbook</option><option value="overlapping-showcase">3D layered frame</option><option value="arch-editorial">Sculpted arch gallery</option></select></label><div className="grid grid-cols-2 gap-2"><label className="text-xs text-slate-500">Photos/row<select value={tabsColumns} onChange={e => setTabsColumns(Number(e.target.value))} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label><label className="text-xs text-slate-500">Card frame<select value={tabsCardFrame} onChange={e => setTabsCardFrame(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="clean">Clean</option><option value="elevated-3d-shadow">3D shadow</option><option value="glass-border">Glass mat</option><option value="polaroid-frame">Polaroid</option></select></label></div></>}
                          {displayTab === 'grid' && <><label className="block text-xs font-bold text-slate-600">Layout / Collage<select value={gridLayout} onChange={e => setGridLayout(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="bento">Bento</option><option value="masonry">Masonry</option><option value="columns">Uniform columns</option><option value="magazine-collage">Editorial magazine collage</option><option value="mosaic-story">Story mosaic</option><option value="polaroid-scatter">Polaroid scrapbook</option><option value="overlapping-showcase">3D layered frame</option><option value="arch-editorial">Sculpted arch gallery</option></select></label><div className="grid grid-cols-2 gap-2"><label className="text-xs text-slate-500">Grid columns<select value={gridColumns} onChange={e => setGridColumns(Number(e.target.value))} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label><label className="text-xs text-slate-500">Image shape<select value={gridAspect} onChange={e => setGridAspect(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="square">Square</option><option value="landscape">Landscape</option><option value="portrait">Portrait</option><option value="wide">Wide</option></select></label></div><label className="block text-xs text-slate-500">Card frame<select value={gridCardFrame} onChange={e => setGridCardFrame(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="clean">Clean</option><option value="elevated-3d-shadow">3D shadow</option><option value="glass-border">Glass mat</option><option value="polaroid-frame">Polaroid</option></select></label></>}
                          {displayTab === 'video_gallery' && <label className="block text-xs font-bold text-slate-600">Playlist style<select value={videoStyle} onChange={e => setVideoStyle(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="modern-playlist">Modern playlist</option><option value="cinematic-grid">Cinematic grid</option><option value="horizontal-reel">Horizontal reel</option><option value="bento-showcase">Bento showcase</option><option value="3d-cinema-stage">3D Cinema theater stage</option><option value="video-collage-mosaic">Featured video collage</option></select></label>}
                          {(displayTab === 'tabs' || displayTab === 'video_gallery') && <><label className="flex items-center gap-2 text-xs font-bold text-slate-600"><input type="checkbox" checked={tabsAutoplay} onChange={e => setTabsAutoplay(e.target.checked)} className="h-3.5 w-3.5 accent-orange-600"/>Auto-cycle</label>{tabsAutoplay && <label className="flex items-center justify-between text-xs text-slate-500">Interval <span><input type="number" min="3" max="30" value={tabsAutoInterval} onChange={e => setTabsAutoInterval(Number(e.target.value))} className="w-16 rounded-md border px-2 py-1"/> sec</span></label>}</>}
                          {(displayTab === 'tabs' || displayTab === 'grid' || displayTab === 'video_gallery') && <label className="flex items-center justify-between text-xs text-slate-500">Maximum items <input type="number" min="4" max="30" value={displayLimit} onChange={e => setDisplayLimit(Number(e.target.value))} className="w-16 rounded-md border px-2 py-1"/></label>}
                          {(displayTab === 'slider' || displayTab === 'tabs' || displayTab === 'grid' || displayTab === 'video_gallery') && (
                            <MobileLayoutControls
                              compact
                              value={mobileLayout}
                              onChange={setMobileLayout}
                              columnOptions={displayTab === 'tabs' || displayTab === 'grid' ? [2, 3, 4] : displayTab === 'slider' ? [1, 2, 3] : [1, 2]}
                              rowOptions={[1, 2, 3, 4, 0]}
                              label="Mobile Layout"
                            />
                          )}
                        </div>
                      </details>
                      <button disabled={displaySaveDisabled} onClick={saveDisplay} className="flex h-[34px] items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-black text-white shadow-sm hover:bg-orange-700 disabled:opacity-40">{busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white"/> : <Save size={14}/>}Save</button>
                      <button onClick={() => { setShowDisplayForm(false); setEditingDisplayId(null); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={16}/></button>
                    </>
                  )}
    </>
  );
}
