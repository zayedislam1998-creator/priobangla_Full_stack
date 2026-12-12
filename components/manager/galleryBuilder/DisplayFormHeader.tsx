import type { Dispatch, SetStateAction } from 'react';
import { LayoutGrid, MonitorPlay, Save, X } from 'lucide-react';
import type { DisplayKind, DisplayLoadStrategy, DisplayPlacement } from '../../../domain/media';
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
  wideShowAdvanced?: boolean;
  setWideShowAdvanced?: Dispatch<SetStateAction<boolean>>;
}

export function DisplayFormHeader({
  displayTab,
  editingDisplayId,
  displayName,
  setDisplayName,
  displayPlacement,
  setDisplayPlacement,
  displayPublished,
  setDisplayPublished,
  displayLoadStrategy,
  setDisplayLoadStrategy,
  displayAutoplay,
  setDisplayAutoplay,
  displaySaveDisabled,
  saveDisplay,
  busy,
  setShowDisplayForm,
  setEditingDisplayId,
  wideShowAdvanced,
  setWideShowAdvanced,
}: DisplayFormHeaderProps) {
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
