import type { Dispatch, SetStateAction } from 'react';
import { LayoutGrid, MonitorPlay, Save, X } from 'lucide-react';
import type { DisplayKind, DisplayLoadStrategy, DisplayPlacement } from '../../../domain/media';
import type { MobileLayoutConfig } from '../../../domain/mobileLayout';
import { MobileLayoutControls } from '../ui/MobileLayoutControls';
import { BANNER_SIZE_OPTIONS, CARD_ASPECT_OPTIONS, VIDEO_ASPECT_OPTIONS } from '../../gallery/aspectRatios';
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
  sliderAspect: string;
  setSliderAspect: Dispatch<SetStateAction<string>>;
  sliderFit: 'cover' | 'contain';
  setSliderFit: Dispatch<SetStateAction<'cover' | 'contain'>>;
  setBannerHeight: Dispatch<SetStateAction<string>>;
  bannerHeight: string;
  bannerFit: 'smart' | 'contain';
  setBannerFit: Dispatch<SetStateAction<'smart' | 'contain'>>;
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
  tabsAspect: string;
  setTabsAspect: Dispatch<SetStateAction<string>>;
  tabsFit: 'cover' | 'contain';
  setTabsFit: Dispatch<SetStateAction<'cover' | 'contain'>>;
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
  gridFit: 'cover' | 'contain';
  setGridFit: Dispatch<SetStateAction<'cover' | 'contain'>>;
  setVideoStyle: Dispatch<SetStateAction<string>>;
  videoStyle: string;
  videoAspect: string;
  setVideoAspect: Dispatch<SetStateAction<string>>;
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
    setSliderStyle, sliderColumns, setSliderColumns, sliderAspect, setSliderAspect, sliderFit, setSliderFit,
    bannerHeight, setBannerHeight, bannerFit, setBannerFit,
    bannerStyle, setBannerStyle, bannerTheme, setBannerTheme, bannerSpeed, setBannerSpeed, tabsStyle, setTabsStyle,
    tabsPhotoLayout, setTabsPhotoLayout, tabsCardFrame, setTabsCardFrame,
    tabsColumns, setTabsColumns, tabsAspect, setTabsAspect, tabsFit, setTabsFit, tabsAutoplay, setTabsAutoplay, tabsAutoInterval,
    setTabsAutoInterval, gridLayout, setGridLayout, gridCardFrame, setGridCardFrame, gridColumns, setGridColumns,
    gridAspect, setGridAspect, gridFit, setGridFit, videoStyle, setVideoStyle, videoAspect, setVideoAspect, displayLimit, setDisplayLimit,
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
                    <div className="flex w-full flex-wrap items-center gap-2">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                        <span className="inline-flex h-9 items-center gap-1.5 px-1 text-xs font-semibold text-slate-800">
                          <LayoutGrid size={15} className="text-slate-700" />
                          <span>Title</span>
                        </span>
                        <label className="min-w-[140px] flex-1">
                          <span className="sr-only">Display title</span>
                          <input
                            name="gallery-display-title"
                            autoComplete="off"
                            value={displayName}
                            onChange={e => setDisplayName(e.target.value)}
                            placeholder="Display title"
                            className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-3 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200"
                          />
                        </label>
                        <label className="min-w-[145px] flex-1 sm:max-w-52">
                          <span className="sr-only">Homepage slot</span>
                          <select
                            value={displayPlacement}
                            onChange={e => setDisplayPlacement(e.target.value as DisplayPlacement)}
                            className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900"
                          >
                            {(['home_hero', 'home_showcase', 'home_banner', 'home_tabs', 'home_grid', 'home_video_gallery', 'unassigned'] as DisplayPlacement[]).map(slot => (
                              <option key={slot} value={slot}>{placementLabels[slot]}</option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <div className="ml-auto flex flex-wrap items-center gap-1.5">
                        <label className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700">
                          <input aria-label="Publish now" type="checkbox" checked={displayPublished} onChange={e => setDisplayPublished(e.target.checked)} className="h-3.5 w-3.5 accent-slate-900" />
                          Published
                        </label>
                        <details className="relative">
                          <summary className="flex h-9 cursor-pointer list-none items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                            Options
                          </summary>
                          <div className="fixed inset-x-3 top-24 z-40 max-h-[75vh] space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3 shadow-[0_24px_60px_-14px_rgba(15,23,42,0.3)] sm:inset-x-auto sm:absolute sm:right-0 sm:top-[calc(100%+6px)] sm:w-80">
                            <div className="space-y-2 rounded-lg border border-slate-200/90 bg-slate-50/80 p-2.5">
                              <p className="text-[11px] font-bold text-slate-800">Smart loading & autoplay</p>
                              <label className="block text-[11.5px] font-semibold text-slate-700">When should this gallery load?
                                <select value={displayLoadStrategy} onChange={e => setDisplayLoadStrategy(e.target.value as DisplayLoadStrategy)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                                  <option value="viewport">Smart — near the screen</option>
                                  <option value="eager">Immediately with the page</option>
                                  <option value="interaction">Only after visitor clicks Load</option>
                                </select>
                              </label>
                              <div className="space-y-1.5">
                                <span className="block text-[11.5px] font-semibold text-slate-700">Automatic movement</span>
                                <div role="group" aria-label="Gallery automatic movement" className="grid grid-cols-2 rounded-lg border border-slate-200 bg-white p-1">
                                  <button type="button" aria-pressed={!displayAutoplay} onClick={() => setDisplayAutoplay(false)} className={`rounded-md px-3 py-1.5 text-[11px] font-bold transition ${!displayAutoplay ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'}`}>Auto Off</button>
                                  <button type="button" aria-pressed={displayAutoplay} onClick={() => setDisplayAutoplay(true)} className={`rounded-md px-3 py-1.5 text-[11px] font-bold transition ${displayAutoplay ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50'}`}>Auto On</button>
                                </div>
                              </div>
                              <p className="text-[10.5px] leading-relaxed text-slate-500">Allow automatic movement while visible. Pauses on hover, focus, background tabs and reduced-motion mode.</p>
                            </div>
                            {displayTab === 'slider' && <><label className="block text-[11.5px] font-semibold text-slate-700">Design style<select value={sliderStyle} onChange={e => setSliderStyle(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="classic">Classic clean</option><option value="glassmorphism">Frosted glass mat</option><option value="modern-card">Gallery mat cards</option><option value="cinematic">Cinematic spotlight</option><option value="3d-coverflow">3D Perspective Coverflow</option><option value="layered-polaroid">3D Layered Polaroid Deck</option></select></label><div className="grid grid-cols-2 gap-2"><label className="block text-[11.5px] font-semibold text-slate-700">Columns<select value={sliderColumns} onChange={e => setSliderColumns(Number(e.target.value))} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="4">4 columns</option><option value="5">5 columns</option><option value="6">6 columns</option></select></label><label className="block text-[11.5px] font-semibold text-slate-700">Card ratio<select value={sliderAspect} onChange={e => setSliderAspect(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold">{CARD_ASPECT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label></div><label className="block text-[11.5px] font-semibold text-slate-700">Image fit<select value={sliderFit} onChange={e => setSliderFit(e.target.value === 'contain' ? 'contain' : 'cover')} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="cover">Fill frame (Crop edges)</option><option value="contain">Fit full image (No crop)</option></select></label></>}
                            {displayTab === 'banner' && <><label className="block text-[11.5px] font-semibold text-slate-700">Banner theme<select value={bannerTheme} onChange={e => setBannerTheme(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="clean-banner">Clean Hero Banner</option><option value="3d-elevated-card">3D Elevated Frame</option><option value="layered-ribbon">Layered Ribbon Stage</option><option value="glass-stage">Frosted Glass Stage</option><option value="split-collage-banner">3D Split Collage Banner</option></select></label><label className="block text-[11.5px] font-semibold text-slate-700">Banner format &amp; Ratio<select value={bannerHeight} onChange={e => setBannerHeight(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold">{BANNER_SIZE_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label><label className="block text-[11.5px] font-semibold text-slate-700">Image fit<select value={bannerFit} onChange={e => setBannerFit(e.target.value === 'contain' ? 'contain' : 'smart')} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="smart">Smart Auto (Zero-cut)</option><option value="contain">Fit full poster (No crop)</option></select></label><label className="block text-[11.5px] font-semibold text-slate-700">Transition<select value={bannerStyle} onChange={e => setBannerStyle(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="classic">Smooth slide</option><option value="fade">Elegant fade</option><option value="cards">3D Card stack</option><option value="parallax">Ken Burns zoom</option><option value="curtain">Curtain reveal</option></select></label><label className="block text-[11.5px] font-semibold text-slate-700">Autoplay speed (ms)<input type="number" min="2000" step="500" value={bannerSpeed} onChange={e => setBannerSpeed(Number(e.target.value))} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"/></label></>}
                            {displayTab === 'tabs' && <><label className="block text-[11.5px] font-semibold text-slate-700">Tab style<select value={tabsStyle} onChange={e => setTabsStyle(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="glass-pills">Modern pills</option><option value="modern-underline">Minimal underline</option><option value="segmented">Segmented</option><option value="neon-glow">Neon glow</option></select></label><label className="block text-[11.5px] font-semibold text-slate-700">Photo collage layout<select value={tabsPhotoLayout} onChange={e => setTabsPhotoLayout(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="uniform">Classic grid</option><option value="magazine-collage">Editorial magazine collage</option><option value="mosaic-story">Story mosaic</option><option value="polaroid-scatter">Polaroid scrapbook</option><option value="overlapping-showcase">3D layered frame</option><option value="arch-editorial">Sculpted arch gallery</option></select></label><div className="grid grid-cols-2 gap-2"><label className="text-[11.5px] font-semibold text-slate-700">Photos/row<select value={tabsColumns} onChange={e => setTabsColumns(Number(e.target.value))} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label><label className="text-[11.5px] font-semibold text-slate-700">Card frame<select value={tabsCardFrame} onChange={e => setTabsCardFrame(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="clean">Clean</option><option value="elevated-3d-shadow">3D shadow</option><option value="glass-border">Glass mat</option><option value="polaroid-frame">Polaroid</option></select></label></div><div className="grid grid-cols-2 gap-2"><label className="text-[11.5px] font-semibold text-slate-700">Image shape<select value={tabsAspect} onChange={e => setTabsAspect(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold">{CARD_ASPECT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label><label className="text-[11.5px] font-semibold text-slate-700">Image fit<select value={tabsFit} onChange={e => setTabsFit(e.target.value === 'contain' ? 'contain' : 'cover')} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="cover">Fill</option><option value="contain">No crop</option></select></label></div></>}
                            {displayTab === 'grid' && <><label className="block text-[11.5px] font-semibold text-slate-700">Layout / Collage<select value={gridLayout} onChange={e => setGridLayout(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="bento">Bento</option><option value="masonry">Masonry</option><option value="columns">Uniform columns</option><option value="magazine-collage">Editorial magazine collage</option><option value="mosaic-story">Story mosaic</option><option value="polaroid-scatter">Polaroid scrapbook</option><option value="overlapping-showcase">3D layered frame</option><option value="arch-editorial">Sculpted arch gallery</option></select></label><div className="grid grid-cols-2 gap-2"><label className="text-[11.5px] font-semibold text-slate-700">Grid columns<select value={gridColumns} onChange={e => setGridColumns(Number(e.target.value))} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label><label className="text-[11.5px] font-semibold text-slate-700">Image shape<select value={gridAspect} onChange={e => setGridAspect(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold">{CARD_ASPECT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label></div><div className="grid grid-cols-2 gap-2"><label className="block text-[11.5px] font-semibold text-slate-700">Card frame<select value={gridCardFrame} onChange={e => setGridCardFrame(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="clean">Clean</option><option value="elevated-3d-shadow">3D shadow</option><option value="glass-border">Glass mat</option><option value="polaroid-frame">Polaroid</option></select></label><label className="block text-[11.5px] font-semibold text-slate-700">Image fit<select value={gridFit} onChange={e => setGridFit(e.target.value === 'contain' ? 'contain' : 'cover')} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="cover">Fill</option><option value="contain">No crop</option></select></label></div></>}
                            {displayTab === 'video_gallery' && <><label className="block text-[11.5px] font-semibold text-slate-700">Playlist style<select value={videoStyle} onChange={e => setVideoStyle(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold"><option value="modern-playlist">Modern playlist</option><option value="cinematic-grid">Cinematic grid</option><option value="horizontal-reel">Horizontal reel</option><option value="bento-showcase">Bento showcase</option><option value="3d-cinema-stage">3D Cinema theater stage</option><option value="video-collage-mosaic">Featured video collage</option></select></label><label className="block text-[11.5px] font-semibold text-slate-700">Video ratio<select value={videoAspect} onChange={e => setVideoAspect(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold">{VIDEO_ASPECT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label></>}
                            {(displayTab === 'tabs' || displayTab === 'video_gallery') && <><label className="flex items-center gap-2 text-xs font-semibold text-slate-700"><input type="checkbox" checked={tabsAutoplay} onChange={e => setTabsAutoplay(e.target.checked)} className="h-3.5 w-3.5 accent-slate-900"/>Auto-cycle</label>{tabsAutoplay && <label className="flex items-center justify-between text-xs font-semibold text-slate-600">Interval <span className="flex items-center gap-1"><input type="number" min="3" max="30" value={tabsAutoInterval} onChange={e => setTabsAutoInterval(Number(e.target.value))} className="h-8 w-16 rounded-lg border border-slate-200 px-2 text-xs font-semibold"/> sec</span></label>}</>}
                            {(displayTab === 'tabs' || displayTab === 'grid' || displayTab === 'video_gallery') && <label className="flex items-center justify-between text-xs font-semibold text-slate-600">Maximum items <input type="number" min="4" max="30" value={displayLimit} onChange={e => setDisplayLimit(Number(e.target.value))} className="h-8 w-16 rounded-lg border border-slate-200 px-2 text-xs font-semibold"/></label>}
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
                        <button disabled={displaySaveDisabled} onClick={saveDisplay} className="flex h-9 items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-bold text-white shadow-xs hover:bg-orange-700 disabled:opacity-40">{busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white"/> : <Save size={14}/>}Save</button>
                        <button onClick={() => { setShowDisplayForm(false); setEditingDisplayId(null); }} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800" aria-label="Close editor"><X size={16}/></button>
                      </div>
                    </div>
                  )}
    </>
  );
}
