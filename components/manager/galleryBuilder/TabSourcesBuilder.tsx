import type { Dispatch, SetStateAction } from 'react';
import { ArrowDown, ArrowUp, Edit3, Plus, Trash2 } from 'lucide-react';
import type { TabSourceDraft } from './displayBuilderConstants';

interface TabSourcesBuilderProps {
  tabSources: TabSourceDraft[];
  setTabSources: Dispatch<SetStateAction<TabSourceDraft[]>>;
  selectedTabId: string;
  setSelectedTabId: Dispatch<SetStateAction<string>>;
  editingTabId: string;
  setEditingTabId: Dispatch<SetStateAction<string>>;
  newTabName: string;
  setNewTabName: Dispatch<SetStateAction<string>>;
  handleAddTab: () => void;
  activateTab: (tabId: string) => Promise<void>;
  moveTab: (tabId: string, direction: -1 | 1) => void;
  setShowSelectedTabMedia: Dispatch<SetStateAction<boolean>>;
  selectDisplayFolder: (folderId: string) => void;
}

export function TabSourcesBuilder(p: TabSourcesBuilderProps) {
  const {
    tabSources, setTabSources, selectedTabId, setSelectedTabId, editingTabId,
    setEditingTabId, newTabName, setNewTabName, handleAddTab, activateTab, moveTab,
    setShowSelectedTabMedia, selectDisplayFolder,
  } = p;
  return (
                    <section className="space-y-2 rounded-xl border border-slate-200/90 bg-slate-50/60 p-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                          <span className="shrink-0 px-1 text-[11.5px] font-semibold text-slate-700">Tabs</span>
                          {tabSources.map((tab, index) => {
                            const active = selectedTabId === tab.id;
                            return (
                              <div key={tab.id} className={`group flex shrink-0 items-center gap-0.5 rounded-lg border p-0.5 text-xs font-semibold transition ${active ? 'border-slate-900 bg-slate-900 text-white shadow-xs' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'}`}>
                                {editingTabId === tab.id ? <input autoFocus autoComplete="off" value={tab.label} onChange={event => setTabSources(current => current.map(item => item.id === tab.id ? { ...item, label: event.target.value } : item))} onBlur={() => setEditingTabId('')} onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') setEditingTabId(''); }} className="h-7 w-32 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 outline-none" aria-label="Edit tab name" /> : <button type="button" onClick={() => void activateTab(tab.id)} className="flex items-center gap-1.5 rounded-md px-2 py-1"><span>{index + 1}.</span><span className="max-w-36 truncate">{tab.label || 'Untitled tab'}</span><span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}`}>{tab.fileIds.length}</span></button>}
                                <button type="button" onClick={() => setEditingTabId(tab.id)} className={`rounded p-1 transition ${active ? 'text-slate-300 hover:text-white' : 'text-slate-400 hover:text-slate-700'}`} title="Rename tab" aria-label="Rename tab"><Edit3 size={12}/></button>
                                <button type="button" onClick={() => moveTab(tab.id, -1)} disabled={index === 0} className={`rounded p-1 transition disabled:hidden ${active ? 'text-slate-300 hover:text-white' : 'text-slate-400 hover:text-slate-700'}`} title="Move left" aria-label="Move tab left"><ArrowUp size={12}/></button>
                                <button type="button" onClick={() => moveTab(tab.id, 1)} disabled={index === tabSources.length - 1} className={`rounded p-1 transition disabled:hidden ${active ? 'text-slate-300 hover:text-white' : 'text-slate-400 hover:text-slate-700'}`} title="Move right" aria-label="Move tab right"><ArrowDown size={12}/></button>
                                <button type="button" onClick={() => { setTabSources(current => current.filter(item => item.id !== tab.id)); if (selectedTabId === tab.id) { setSelectedTabId(''); setShowSelectedTabMedia(false); selectDisplayFolder('all'); } }} className={`rounded p-1 transition ${active ? 'text-rose-300 hover:text-rose-100' : 'text-rose-400 hover:bg-rose-50'}`} title="Delete tab" aria-label="Delete tab"><Trash2 size={12}/></button>
                              </div>
                            );
                          })}
                          {!tabSources.length && <span className="px-2 text-xs text-slate-500">Create your first tab.</span>}
                        </div>
                        <div className="flex w-full items-center gap-1.5 sm:ml-auto sm:w-auto sm:min-w-[220px] sm:max-w-sm">
                          <input autoComplete="off" value={newTabName} onChange={e => setNewTabName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddTab()} placeholder="New tab name" className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-slate-900" />
                          <button type="button" onClick={handleAddTab} disabled={!newTabName.trim()} className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white disabled:opacity-40"><Plus size={14}/>Add tab</button>
                        </div>
                      </div>
                    </section>
  );
}
