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
                    <section className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1 text-[10px] font-black uppercase tracking-wider text-slate-400">Tabs</span>
                        {tabSources.map((tab, index) => <div key={tab.id} className={`group flex items-center gap-0.5 rounded-lg border p-0.5 text-xs font-bold transition ${selectedTabId === tab.id ? 'border-orange-400 bg-orange-50 text-orange-700 shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-orange-200'}`}>
                          {editingTabId === tab.id ? <input autoFocus autoComplete="off" value={tab.label} onChange={event => setTabSources(current => current.map(item => item.id === tab.id ? { ...item, label: event.target.value } : item))} onBlur={() => setEditingTabId('')} onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') setEditingTabId(''); }} className="w-32 rounded-md border border-orange-300 bg-white px-2 py-1 outline-none" aria-label="Edit tab name" /> : <button type="button" onClick={() => void activateTab(tab.id)} className="flex items-center gap-1.5 rounded-md px-2 py-1"><span>{index + 1}</span><span className="max-w-36 truncate">{tab.label || 'Untitled tab'}</span><span className={`rounded-full px-1.5 py-0.5 text-[9px] ${selectedTabId === tab.id ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-400'}`}>{tab.fileIds.length}</span></button>}
                          <button type="button" onClick={() => setEditingTabId(tab.id)} className="rounded p-1 text-slate-400 opacity-50 hover:bg-white hover:text-orange-600 group-hover:opacity-100" title="Rename tab"><Edit3 size={11}/></button>
                          <button type="button" onClick={() => moveTab(tab.id, -1)} disabled={index === 0} className="rounded p-1 text-slate-400 opacity-0 hover:bg-white disabled:hidden group-hover:opacity-100" title="Move left"><ArrowUp size={11}/></button>
                          <button type="button" onClick={() => moveTab(tab.id, 1)} disabled={index === tabSources.length - 1} className="rounded p-1 text-slate-400 opacity-0 hover:bg-white disabled:hidden group-hover:opacity-100" title="Move right"><ArrowDown size={11}/></button>
                          <button type="button" onClick={() => { setTabSources(current => current.filter(item => item.id !== tab.id)); if (selectedTabId === tab.id) { setSelectedTabId(''); setShowSelectedTabMedia(false); selectDisplayFolder('all'); } }} className="rounded p-1 text-rose-400 opacity-0 hover:bg-rose-50 group-hover:opacity-100" title="Delete tab"><Trash2 size={11}/></button>
                        </div>)}
                        {!tabSources.length && <span className="px-2 text-xs text-slate-400">Create your first tab.</span>}
                        <div className="ml-auto flex min-w-[220px] flex-1 items-center gap-1.5 sm:max-w-sm">
                          <input autoComplete="off" value={newTabName} onChange={e => setNewTabName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddTab()} placeholder="New tab name" className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:ring-2 focus:ring-orange-400" />
                          <button type="button" onClick={handleAddTab} disabled={!newTabName.trim()} className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-40"><Plus size={13}/>Add tab</button>
                        </div>
                      </div>
                    </section>
  );
}
