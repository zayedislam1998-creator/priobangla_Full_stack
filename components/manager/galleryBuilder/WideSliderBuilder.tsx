import type { Dispatch, SetStateAction } from 'react';
import type { DisplayLoadStrategy, DisplayPlacement } from '../../../domain/media';
import { placementLabels } from './displayBuilderConstants';

interface WideSliderBuilderProps {
  displayName: string;
  setDisplayName: Dispatch<SetStateAction<string>>;
  displayPlacement: DisplayPlacement;
  setDisplayPlacement: Dispatch<SetStateAction<DisplayPlacement>>;
  wideDesignStyle: string;
  setWideDesignStyle: Dispatch<SetStateAction<string>>;
  wideTransition: string;
  setWideTransition: Dispatch<SetStateAction<string>>;
  displayAutoplay: boolean;
  setDisplayAutoplay: Dispatch<SetStateAction<boolean>>;
  wideSpeed: number;
  setWideSpeed: Dispatch<SetStateAction<number>>;
  wideFocalPoint: string;
  setWideFocalPoint: Dispatch<SetStateAction<string>>;
  displayLoadStrategy: DisplayLoadStrategy;
  setDisplayLoadStrategy: Dispatch<SetStateAction<DisplayLoadStrategy>>;
  wideWidth: number;
  setWideWidth: Dispatch<SetStateAction<number>>;
  wideHeight: number;
  setWideHeight: Dispatch<SetStateAction<number>>;
}

export function WideSliderBuilder(p: WideSliderBuilderProps) {
  const {
    displayName, setDisplayName, displayPlacement, setDisplayPlacement,
    wideDesignStyle, setWideDesignStyle, wideTransition, setWideTransition,
    displayAutoplay, setDisplayAutoplay, wideSpeed, setWideSpeed, wideFocalPoint,
    setWideFocalPoint, displayLoadStrategy, setDisplayLoadStrategy, wideWidth,
    setWideWidth, wideHeight, setWideHeight,
  } = p;
  return (
                    <div className="space-y-4">
                      {/* Step 1: Title & Placement */}
                      <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                        <div className="mb-3 flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">1</span>
                          <div>
                            <h3 className="text-sm font-black text-slate-900">Slider Title &amp; Placement</h3>
                            <p className="text-[11px] text-slate-500">Give this slider a clear name so you can pick it easily in Page Sections CMS.</p>
                          </div>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          <label className="block">
                            <span className="mb-1 block text-xs font-bold text-slate-700">Slider Title</span>
                            <input
                              name="gallery-display-title"
                              autoComplete="off"
                              value={displayName}
                              onChange={e => setDisplayName(e.target.value)}
                              placeholder="e.g. Slider-1, Eid Hero Banner"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-200"
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-xs font-bold text-slate-700">Default Homepage Slot</span>
                            <select
                              value={displayPlacement}
                              onChange={e => setDisplayPlacement(e.target.value as DisplayPlacement)}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-200"
                            >
                              {(['home_hero', 'unassigned', 'home_showcase', 'home_banner'] as DisplayPlacement[]).map(slot => (
                                <option key={slot} value={slot}>
                                  {slot === 'unassigned' ? 'Unassigned (Select via Page Sections CMS)' : placementLabels[slot]}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </section>

                      {/* Step 2: Design Style & Motion */}
                      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">2</span>
                            <div>
                              <h3 className="text-sm font-black text-slate-900">Choose Active Design</h3>
                              <p className="text-[11px] text-slate-500">Each slider remembers its own active design when selected on the homepage.</p>
                            </div>
                          </div>
                          <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-orange-700">
                            Active: {wideDesignStyle.replace('-', ' ')}
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          {[
                            {
                              id: 'classic',
                              title: 'Classic Hero',
                              badge: 'Clean',
                              desc: 'Clean rounded frame with crisp pill dots and hover arrows.',
                              previewClass: 'bg-gradient-to-br from-slate-100 to-slate-200 border-slate-300',
                            },
                            {
                              id: 'cinematic',
                              title: 'Cinematic Showcase',
                              badge: 'Cinema Bar',
                              desc: 'Dark cinema bezel with vignette and animated live progress bar.',
                              previewClass: 'bg-gradient-to-br from-slate-800 to-slate-950 border-slate-700',
                            },
                            {
                              id: 'glass-frame',
                              title: 'Glassmorphic Frame',
                              badge: 'Glass',
                              desc: 'Soft frosted outer border with floating glass navigation.',
                              previewClass: 'bg-gradient-to-br from-orange-50 via-white to-cyan-50 border-orange-200',
                            },
                            {
                              id: 'editorial',
                              title: 'Editorial Card',
                              badge: 'Counter',
                              desc: 'Elevated warm mat border with monospace slide counter badge.',
                              previewClass: 'bg-gradient-to-br from-amber-50 to-slate-100 border-amber-200',
                            },
                            {
                              id: '3d-floating-stage',
                              title: '3D Floating Stage',
                              badge: '3D Depth',
                              desc: 'Perspective 3D stage with deep multi-layer shadow & warm under-glow aura.',
                              previewClass: 'bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950 border-orange-400/60 shadow-[0_8px_18px_-6px_rgba(234,88,12,0.45)]',
                            },
                            {
                              id: 'layered-shadow-deck',
                              title: 'Layered 3D Shadow Deck',
                              badge: '3D Plates',
                              desc: 'Dual angled offset shadow plates stacked behind the hero slider.',
                              previewClass: 'bg-gradient-to-br from-orange-100 via-amber-50 to-slate-200 border-orange-300 shadow-[4px_4px_0_0_rgba(249,115,22,0.35),8px_8px_0_0_rgba(15,23,42,0.12)]',
                            },
                            {
                              id: '3d-peek-carousel',
                              title: '3D Perspective Peek',
                              badge: '3D Peek',
                              desc: 'Main hero flanked by angled 3D next & previous preview slides.',
                              previewClass: 'bg-gradient-to-r from-slate-700 via-orange-500/80 to-slate-700 border-slate-400',
                            },
                          ].map(preset => {
                            const active = wideDesignStyle === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => setWideDesignStyle(preset.id)}
                                aria-pressed={active}
                                className={`group flex flex-col rounded-xl border p-3 text-left transition-all ${
                                  active
                                    ? 'border-orange-500 bg-orange-50/50 ring-2 ring-orange-200 shadow-sm'
                                    : 'border-slate-200 bg-white hover:border-orange-300 hover:bg-slate-50/60'
                                }`}
                              >
                                <div className={`mb-2.5 flex h-14 w-full items-end justify-between rounded-lg border p-2 ${preset.previewClass}`}>
                                  <span className="h-1.5 w-8 rounded-full bg-orange-500/80" />
                                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${active ? 'bg-orange-600 text-white' : 'bg-white/85 text-slate-700'}`}>
                                    {active ? 'Active' : preset.badge}
                                  </span>
                                </div>
                                <span className="text-xs font-black text-slate-900">{preset.title}</span>
                                <span className="mt-0.5 text-[11px] leading-snug text-slate-500">{preset.desc}</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5">
                          <label className="block text-xs font-bold text-slate-600">
                            Transition
                            <select value={wideTransition} onChange={e => setWideTransition(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800">
                              <option value="slide">Smooth slide</option>
                              <option value="fade">Elegant fade</option>
                              <option value="cards">3D Card stack</option>
                              <option value="ken-burns">Ken Burns zoom</option>
                              <option value="curtain">Curtain reveal</option>
                            </select>
                          </label>
                          <div className="text-xs font-bold text-slate-600">
                            Autoplay
                            <div role="group" aria-label="Gallery automatic movement" className="mt-1 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                              <button type="button" aria-pressed={!displayAutoplay} onClick={() => setDisplayAutoplay(false)} className={`rounded-md py-1.5 text-[11px] font-black transition ${!displayAutoplay ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-500'}`}>Off</button>
                              <button type="button" aria-pressed={displayAutoplay} onClick={() => setDisplayAutoplay(true)} className={`rounded-md py-1.5 text-[11px] font-black transition ${displayAutoplay ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-500'}`}>On</button>
                            </div>
                          </div>
                          <label className="block text-xs font-bold text-slate-600">
                            Speed (ms)
                            <input type="number" min="1500" step="500" value={wideSpeed} onChange={e => setWideSpeed(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800" />
                          </label>
                          <label className="block text-xs font-bold text-slate-600">
                            Smart crop focus
                            <select value={wideFocalPoint} onChange={e => setWideFocalPoint(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800">
                              <option value="center">Center</option>
                              <option value="top">Top</option>
                              <option value="bottom">Bottom</option>
                              <option value="left">Left</option>
                              <option value="right">Right</option>
                            </select>
                          </label>
                          <label className="block text-xs font-bold text-slate-600">
                            Page Loading
                            <select value={displayLoadStrategy} onChange={e => setDisplayLoadStrategy(e.target.value as DisplayLoadStrategy)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800">
                              <option value="eager">Immediately (Hero)</option>
                              <option value="viewport">Smart near screen</option>
                              <option value="interaction">On click</option>
                            </select>
                          </label>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <label className="flex items-center gap-2 font-bold">
                            Canvas width
                            <input type="number" min="320" value={wideWidth} onChange={e => setWideWidth(Number(e.target.value))} className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800" />
                          </label>
                          <label className="flex items-center gap-2 font-bold">
                            Canvas height
                            <input type="number" min="120" value={wideHeight} onChange={e => setWideHeight(Number(e.target.value))} className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800" />
                          </label>
                        </div>
                      </section>

                      {/* Step 3 Header */}
                      <div className="flex items-center gap-2 px-1 pt-1">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">3</span>
                        <div>
                          <h3 className="text-sm font-black text-slate-900">Select Gallery Albums &amp; Photos</h3>
                          <p className="text-[11px] text-slate-500">Pick albums or individual photos from your library, or paste external image URLs below.</p>
                        </div>
                      </div>
                    </div>
  );
}
