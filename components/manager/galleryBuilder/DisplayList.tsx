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
                  <article key={display.id} className="group relative flex flex-col gap-2 overflow-hidden rounded-xl border border-slate-200 bg-white p-3 transition hover:border-orange-200 md:flex-row">
                    <div className="absolute bottom-0 left-0 top-0 w-1 bg-orange-500/20 transition-colors group-hover:bg-orange-500" />

                    <div className="flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-black text-slate-800">{display.name}</h3>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            <span className="rounded-md bg-slate-900 px-2.5 py-1 text-white">{getDisplayInstanceCode(display, displays)}</span>
                            <span className="flex items-center gap-1.5 text-orange-600 bg-orange-50 px-2.5 py-1 rounded-md">
                              <Layers size={14} /> {display.sourceAlbumIds.length + display.sourceFileIds.length} Sources
                            </span>
                            <span>{placementLabels[display.placement]}</span>
                            <span className={display.status === 'active' ? 'text-emerald-600' : 'text-slate-400'}>{display.status === 'active' ? 'Published' : 'Draft'}</span>
                            {display.kind === 'wide_slider' && display.behavior && (
                              <>
                                <span className="rounded bg-indigo-50 px-2 py-0.5 text-indigo-700">{String(display.behavior.designStyle || 'classic').replace('-', ' ')} design</span>
                                <span>•</span>
                                <span>{String(display.behavior.transitionEffect || 'slide')} effect</span>
                                <span>•</span>
                                <span>{(Number(display.behavior.speed) || 5000) / 1000}s speed</span>
                              </>
                            )}
                            {display.kind === 'slider' && display.behavior && (
                              <>
                                <span>{String(display.behavior.designStyle || 'classic')} style</span>
                                <span>•</span>
                                <span>{String(display.behavior.columns || 6)} cols</span>
                              </>
                            )}
                            {display.kind === 'video_gallery' && display.behavior && (
                              <>
                                <span>{String(display.behavior.videoStyle || 'modern-playlist')} style</span>
                                <span>•</span>
                                <span>{display.sourceAlbumIds.length} playlist(s)</span>
                              </>
                            )}
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-0.5">
                          <button onClick={() => inspect(display)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600" title="Check media references"><CheckSquare size={16}/></button>
                          <button onClick={() => repair(display)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-600" title="Remove broken references"><Wrench size={16}/></button>
                          <button onClick={() => onEdit(display)} className="rounded-lg border border-transparent p-1.5 text-slate-400 transition-colors hover:border-orange-100 hover:bg-orange-50 hover:text-orange-600" title="Edit Display">
                            <Edit3 size={16} />
                          </button>
                          <button onClick={async () => {
                            await galleryRepository.saveDisplay({ ...display, id: id('display'), instanceCode: nextDisplayInstanceCode(display.kind, displays), name: `${display.name} (Copy)`, placement: 'unassigned', status: 'inactive' });
                            await loadDisplays(); send('Component copied as an unpublished draft.', 'success');
                          }} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-indigo-50 hover:text-indigo-600" title="Copy as draft">
                            <Copy size={16} />
                          </button>
                          <button onClick={async () => { await galleryRepository.deleteDisplay(display.id); await loadDisplays(); }} className="rounded-lg border border-transparent p-1.5 text-slate-400 transition-colors hover:border-rose-100 hover:bg-rose-50 hover:text-rose-600" title="Delete Display">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                      {health[display.id] && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">{health[display.id]}</p>}
                    </div>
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
