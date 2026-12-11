import type { Dispatch, SetStateAction } from 'react';
import { CheckSquare, Copy, Edit3, Layers, LayoutTemplate, Plus, Trash2, Wrench } from 'lucide-react';
import type { DisplayKind, DisplayPlacement, GalleryDisplayRecord } from '../../../domain/media';
import { galleryRepository } from '../../../services/galleryRepository';
import { getDisplayInstanceCode, nextDisplayInstanceCode } from '../../../services/homeGadgetCatalog';
import { defaultPlacement, id, placementLabels } from './displayBuilderConstants';

interface DisplayListProps {
  displays: GalleryDisplayRecord[];
  displayTab: DisplayKind;
  health: Record<string, string>;
  inspect: (display: GalleryDisplayRecord) => Promise<void>;
  repair: (display: GalleryDisplayRecord) => Promise<void>;
  onEdit: (display: GalleryDisplayRecord) => void;
  onRefresh: () => Promise<void>;
  send: (message: string, type?: "success" | "info" | "error") => void;
  setDisplayPlacement: Dispatch<SetStateAction<DisplayPlacement>>;
  setDisplayPublished: Dispatch<SetStateAction<boolean>>;
  setShowDisplayForm: Dispatch<SetStateAction<boolean>>;
}

export function DisplayList(p: DisplayListProps) {
  const {
    displays, displayTab, health, inspect, repair, onEdit, onRefresh, send,
    setDisplayPlacement, setDisplayPublished, setShowDisplayForm,
  } = p;
  const loadDisplays = onRefresh;
  return (
              <div className="grid gap-2.5">
                {displays.filter(s => s.kind === displayTab).map(display => (
                  <article key={display.id} className="group relative flex flex-col gap-2.5 overflow-hidden rounded-xl border border-slate-200/90 bg-white p-3.5 transition hover:border-slate-300">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10.5px] font-bold text-white">{getDisplayInstanceCode(display, displays)}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${display.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                            {display.status === 'active' ? 'Published' : 'Draft'}
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">{placementLabels[display.placement]}</span>
                        </div>
                        <h3 className="mt-1.5 text-sm font-bold text-slate-900 sm:text-base">{display.name}</h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-600">
                          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                            <Layers size={12} /> {display.sourceAlbumIds.length + display.sourceFileIds.length} Sources
                          </span>
                          {display.kind === 'wide_slider' && display.behavior && (
                            <>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 capitalize">{String(display.behavior.designStyle || 'classic').replace('-', ' ')}</span>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 capitalize">{String(display.behavior.transitionEffect || 'slide')}</span>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5">{(Number(display.behavior.speed) || 5000) / 1000}s</span>
                            </>
                          )}
                          {display.kind === 'slider' && display.behavior && (
                            <>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 capitalize">{String(display.behavior.designStyle || 'classic')}</span>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5">{String(display.behavior.columns || 6)} cols</span>
                            </>
                          )}
                          {display.kind === 'video_gallery' && display.behavior && (
                            <>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 capitalize">{String(display.behavior.videoStyle || 'modern-playlist').replace('-', ' ')}</span>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5">{display.sourceAlbumIds.length} playlist(s)</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2 sm:border-t-0 sm:pt-0">
                        <button type="button" onClick={() => inspect(display)} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-emerald-50 hover:text-emerald-700" title="Check media references" aria-label="Check media references"><CheckSquare size={15}/></button>
                        <button type="button" onClick={() => repair(display)} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-amber-50 hover:text-amber-700" title="Remove broken references" aria-label="Remove broken references"><Wrench size={15}/></button>
                        <button type="button" onClick={async () => {
                          await galleryRepository.saveDisplay({ ...display, id: id('display'), instanceCode: nextDisplayInstanceCode(display.kind, displays), name: `${display.name} (Copy)`, placement: 'unassigned', status: 'inactive' });
                          await loadDisplays(); send('Component copied as an unpublished draft.', 'success');
                        }} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-slate-900" title="Copy as draft" aria-label="Copy as draft">
                          <Copy size={15} />
                        </button>
                        <button type="button" onClick={async () => { await galleryRepository.deleteDisplay(display.id); await loadDisplays(); }} className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-rose-600 transition hover:border-rose-200 hover:bg-rose-50" title="Delete Display" aria-label="Delete Display">
                          <Trash2 size={15} />
                        </button>
                        <button type="button" onClick={() => onEdit(display)} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white transition hover:bg-slate-800 sm:ml-1" title="Edit Display">
                          <Edit3 size={14} /> Edit
                        </button>
                      </div>
                    </div>
                    {health[display.id] && <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">{health[display.id]}</p>}
                  </article>
                ))}
                
                {displays.filter(s => s.kind === displayTab).length === 0 && (
                  <div className="flex flex-col items-center justify-center p-12 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50">
                    <div className="w-16 h-16 rounded-full bg-white shadow-sm flex items-center justify-center mb-4 border border-slate-100">
                      <LayoutTemplate size={24} className="text-orange-300" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-700">No {displayTab === 'wide_slider' ? 'Wide Sliders' : displayTab === 'slider' ? 'Smart Sliders' : 'Displays'} Yet</h3>
                    <p className="text-sm text-slate-500 mt-1 max-w-sm">Create your first component to make your gallery stunning.</p>
                    <button onClick={() => { setDisplayPlacement(defaultPlacement[displayTab]); setDisplayPublished(true); setShowDisplayForm(true); }} className="mt-6 flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-bold text-white shadow-md hover:bg-orange-700 transition-all">
                      <Plus size={18} /> Build Component
                    </button>
                  </div>
                )}
              </div>
  );
}
