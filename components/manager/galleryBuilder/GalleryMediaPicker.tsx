import { lazy, Suspense, useState, type Dispatch, type SetStateAction } from 'react';
import { CheckCircle2, Crosshair, Film, FolderIcon, FolderUp, Layers, Link2, X } from 'lucide-react';
import type { DisplayKind, MediaAlbumRecord } from '../../../domain/media';
import type { MediaFile, MediaFolder } from '../../../services/mediaService';
import type { useMediaLibrary } from '../../../hooks/useMediaLibrary';
import SmartMedia from '../../ui/SmartMedia';
import type { TabSourceDraft } from './displayBuilderConstants';

const EmbeddedFileManager = lazy(() => import('../MediaManager').then(m => ({ default: m.MediaManager })));

interface GalleryMediaPickerProps {
  displayTab: DisplayKind;
  selectedDisplayFiles: MediaFile[];
  selectedTabFiles: MediaFile[];
  selectedTab: TabSourceDraft | null;
  showSelectedTabMedia: boolean;
  selectedPreviewLimit: number;
  setSelectedPreviewLimit: Dispatch<SetStateAction<number>>;
  focalPoints: Record<string, { x: number; y: number; scale?: number }>;
  setFocusModalFileId: Dispatch<SetStateAction<string | null>>;
  setFocusModalUrl: Dispatch<SetStateAction<string | null>>;
  displayFiles: string[];
  setDisplayFiles: Dispatch<SetStateAction<string[]>>;
  toggleFileForSelectedTab: (fileId: string) => void;
  displayFolderId: string;
  selectDisplayFolder: (folderId: string) => void;
  folderStats: Map<string, { total: number; selected: number }>;
  rootFolders: MediaFolder[];
  activeRootFolderId: string;
  branchFolderOptions: Array<{ folder: MediaFolder; depth: number }>;
  sourceLoading: boolean;
  albumList: { error: Error | null; refetch: () => unknown };
  albums: MediaAlbumRecord[];
  displayAlbums: string[];
  setDisplayAlbums: Dispatch<SetStateAction<string[]>>;
  eligibleDisplayFiles: MediaFile[];
  mediaVisibleLimit: number;
  setMediaVisibleLimit: Dispatch<SetStateAction<number>>;
  library: ReturnType<typeof useMediaLibrary>;
  selectedMedia: { error: Error | null; refetch: () => unknown };
  displayUrls?: string[];
  setDisplayUrls?: Dispatch<SetStateAction<string[]>>;
  onApplyFiles?: (fileIds: string[]) => void;
}

export function GalleryMediaPicker(p: GalleryMediaPickerProps) {
  const {
    displayTab, selectedDisplayFiles, selectedTabFiles, selectedTab,
    showSelectedTabMedia, selectedPreviewLimit, setSelectedPreviewLimit, focalPoints,
    setFocusModalFileId, setFocusModalUrl, displayFiles, setDisplayFiles, toggleFileForSelectedTab,
    displayFolderId, selectDisplayFolder, folderStats, rootFolders, activeRootFolderId,
    branchFolderOptions, sourceLoading, albumList, albums, displayAlbums,
    setDisplayAlbums, eligibleDisplayFiles, mediaVisibleLimit, setMediaVisibleLimit,
    library, selectedMedia, displayUrls = [], setDisplayUrls, onApplyFiles,
  } = p;

  const isWideCompact = displayTab === 'wide_slider';
  const showCompactToolbar = displayTab !== 'tabs';
  const [openTray, setOpenTray] = useState<'none' | 'selected' | 'urls' | 'albums'>('none');
  const [urlDraft, setUrlDraft] = useState(() => displayUrls.join('\n'));
  const [fileManagerOpen, setFileManagerOpen] = useState(false);
  const activePickedIds = displayTab === 'tabs' && selectedTab ? selectedTab.fileIds : displayFiles;

  const toggleTray = (next: 'selected' | 'urls' | 'albums') => {
    if (next === 'urls') setUrlDraft(displayUrls.join('\n'));
    setOpenTray(current => (current === next ? 'none' : next));
  };

  const applyExternalUrls = () => {
    if (!setDisplayUrls) return;
    const parsed = urlDraft.split(/\n|,/).map(v => v.trim()).filter(Boolean);
    setDisplayUrls(parsed);
  };

  return (
                  <div className="space-y-2">
                    {/* Unified Compact Media Toolbar across Wide Slider, Banner, Smart Slider, Grid & Video */}
                    {showCompactToolbar && (
                      <div className="rounded-xl border border-slate-200/90 bg-white p-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900">Media Library</span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                              Showing {Math.min(mediaVisibleLimit, eligibleDisplayFiles.length)} of {eligibleDisplayFiles.length}
                            </span>
                            {mediaVisibleLimit < eligibleDisplayFiles.length && (
                              <button
                                type="button"
                                onClick={() => setMediaVisibleLimit(limit => limit + 10)}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                Load 10 more
                              </button>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setFileManagerOpen(true)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-orange-600 bg-orange-600 px-2.5 text-[11px] font-bold text-white shadow-xs transition hover:bg-orange-700"
                            >
                              <FolderUp size={12} />
                              File Manager &amp; Upload
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleTray('selected')}
                              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                                openTray === 'selected'
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <CheckCircle2 size={12} />
                              Selected media ({selectedDisplayFiles.length})
                            </button>
                            {displayTab !== 'video_gallery' && (
                              <button
                                type="button"
                                onClick={() => toggleTray('urls')}
                                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                                  openTray === 'urls'
                                    ? 'border-slate-900 bg-slate-900 text-white'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <Link2 size={12} />
                                External image URLs ({displayUrls.length})
                              </button>
                            )}
                            {albums.length > 0 && (
                              <button
                                type="button"
                                onClick={() => toggleTray('albums')}
                                className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                                  openTray === 'albums'
                                    ? 'border-slate-900 bg-slate-900 text-white'
                                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                <Layers size={12} />
                                Albums ({displayAlbums.length})
                              </button>
                            )}
                          </div>
                        </div>

                        {openTray === 'selected' && (
                          <div className="mt-2.5 border-t border-slate-100 pt-2">
                            {selectedDisplayFiles.length === 0 ? (
                              <p className="text-[11px] text-slate-500">Click photos below to add them to this component.</p>
                            ) : (
                              <>
                                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10 xl:grid-cols-12">
                                  {selectedDisplayFiles.slice(0, selectedPreviewLimit).map(file => (
                                    <div key={file.id} className={`group relative aspect-square overflow-hidden rounded-md border bg-white ${focalPoints[file.id] ? 'border-emerald-500 ring-1 ring-emerald-200' : 'border-slate-200'}`}>
                                      {file.type === 'photo' ? <SmartMedia src={file.variants?.w320?.url || file.url} variants={file.variants} sizes="(min-width: 1280px) 8vw, 20vw" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center bg-slate-800"><Film size={14} className="text-white"/></div>}
                                      {file.type === 'photo' && ['wide_slider', 'slider', 'banner'].includes(displayTab) && <button type="button" onClick={() => { setFocusModalFileId(file.id); setFocusModalUrl(file.url); }} className={`absolute bottom-0.5 left-0.5 grid h-5 w-5 place-items-center rounded text-white opacity-90 ${focalPoints[file.id] ? 'bg-emerald-600' : 'bg-slate-950/80 hover:bg-orange-600'}`} title={focalPoints[file.id] ? 'Focus saved — edit focus' : 'Crop and focus'}><Crosshair size={11}/></button>}
                                      <button type="button" onClick={() => setDisplayFiles(current => current.filter(fileId => fileId !== file.id))} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded bg-rose-600 text-white opacity-90 transition sm:opacity-0 sm:group-hover:opacity-100" title="Remove"><X size={11}/></button>
                                    </div>
                                  ))}
                                </div>
                                {selectedPreviewLimit < selectedDisplayFiles.length && (
                                  <div className="mt-1.5 flex justify-end">
                                    <button type="button" onClick={() => setSelectedPreviewLimit(limit => limit + 10)} className="rounded-md bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-200">Load 10 more</button>
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {openTray === 'urls' && setDisplayUrls && (
                          <div className="mt-2.5 flex flex-col gap-2 border-t border-slate-100 pt-2 sm:flex-row sm:items-start">
                            <textarea
                              aria-label="External image URLs"
                              value={urlDraft}
                              onChange={e => setUrlDraft(e.target.value)}
                              rows={2}
                              placeholder="Paste one HTTPS image URL per line, then click Load…"
                              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-slate-900 focus:bg-white"
                            />
                            <button
                              type="button"
                              onClick={applyExternalUrls}
                              className="h-9 shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white transition hover:bg-slate-800"
                            >
                              Load ({urlDraft.split(/\n|,/).map(v => v.trim()).filter(Boolean).length})
                            </button>
                          </div>
                        )}

                        {openTray === 'albums' && (
                          <div className="mt-2.5 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto border-t border-slate-100 pt-2">
                            {albums.map(album => {
                              const isSelected = displayAlbums.includes(album.id);
                              return (
                                <button
                                  key={album.id}
                                  type="button"
                                  onClick={() => setDisplayAlbums(cur => isSelected ? cur.filter(id => id !== album.id) : [...cur, album.id])}
                                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${isSelected ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'}`}
                                >
                                  <Layers size={11} />
                                  {album.name}
                                  <span className={isSelected ? 'text-slate-300' : 'text-slate-400'}>{album.itemCount}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {!showCompactToolbar && displayTab !== 'tabs' && selectedDisplayFiles.length > 0 && <details className="rounded-lg border border-orange-100 bg-orange-50/40 p-1.5">
                      <summary className="cursor-pointer px-1 text-[10px] font-black uppercase tracking-wider text-orange-700">Selected media ({selectedDisplayFiles.length})</summary>
                      <div className="mt-1.5 grid grid-cols-5 gap-1.5 sm:grid-cols-8 xl:grid-cols-10">
                        {selectedDisplayFiles.slice(0, selectedPreviewLimit).map(file => <div key={file.id} className={`group relative aspect-square overflow-hidden rounded-md border bg-white ${focalPoints[file.id] ? 'border-emerald-500 ring-1 ring-emerald-200' : 'border-orange-200'}`}>
                          {file.type === 'photo' ? <SmartMedia src={file.variants?.w320?.url || file.url} variants={file.variants} sizes="(min-width: 1280px) 10vw, (min-width: 640px) 12.5vw, 20vw" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center bg-slate-800"><Film size={14} className="text-white"/></div>}
                          {file.type === 'photo' && ['wide_slider', 'slider', 'banner'].includes(displayTab) && <button type="button" onClick={() => { setFocusModalFileId(file.id); setFocusModalUrl(file.url); }} className={`absolute bottom-0.5 left-0.5 grid h-5 w-5 place-items-center rounded text-white opacity-90 ${focalPoints[file.id] ? 'bg-emerald-600' : 'bg-slate-950/80 hover:bg-orange-600'}`} title={focalPoints[file.id] ? 'Focus saved — edit focus' : 'Crop and focus'}><Crosshair size={11}/></button>}
                          <button type="button" onClick={() => setDisplayFiles(current => current.filter(fileId => fileId !== file.id))} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded bg-rose-600 text-white opacity-0 transition group-hover:opacity-100" title="Remove"><X size={11}/></button>
                        </div>)}
                      </div>
                      {selectedPreviewLimit < selectedDisplayFiles.length && <div className="mt-1.5 flex justify-end"><button type="button" onClick={() => setSelectedPreviewLimit(limit => limit + 10)} className="rounded-md bg-white px-2 py-1 text-[10px] font-bold text-orange-600 shadow-sm">Load 10 more</button></div>}
                    </details>}

                    {displayTab === 'tabs' && selectedTab && showSelectedTabMedia && selectedTabFiles.length > 0 && <div className="rounded-lg border border-orange-100 bg-orange-50/40 p-1.5">
                      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 xl:grid-cols-10">
                        {selectedTabFiles.slice(0, selectedPreviewLimit).map(file => <div key={file.id} className={`group relative aspect-square overflow-hidden rounded-md border bg-white ${focalPoints[file.id] ? 'border-emerald-500 ring-1 ring-emerald-200' : 'border-orange-200'}`}>
                          {file.type === 'photo' ? <SmartMedia src={file.variants?.w320?.url || file.url} variants={file.variants} sizes="(min-width: 1280px) 10vw, (min-width: 640px) 12.5vw, 20vw" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center bg-slate-800"><Film size={14} className="text-white"/></div>}
                          {file.type === 'photo' && <button type="button" onClick={() => { setFocusModalFileId(file.id); setFocusModalUrl(file.url); }} className={`absolute bottom-0.5 left-0.5 grid h-5 w-5 place-items-center rounded text-white opacity-90 ${focalPoints[file.id] ? 'bg-emerald-600' : 'bg-slate-950/80 hover:bg-orange-600'}`} title={focalPoints[file.id] ? 'Focus saved — edit focus' : 'Crop and focus'}><Crosshair size={11}/></button>}
                          <button type="button" onClick={() => toggleFileForSelectedTab(file.id)} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded bg-rose-600 text-white opacity-0 transition group-hover:opacity-100" title="Remove from tab"><X size={11}/></button>
                        </div>)}
                      </div>
                      {!!selectedTabFiles.length && <div className="mt-1.5 flex items-center justify-end gap-2 text-[10px] font-bold text-slate-500"><span>Showing {Math.min(selectedPreviewLimit, selectedTabFiles.length)} of {selectedTabFiles.length}</span>{selectedPreviewLimit < selectedTabFiles.length && <button type="button" onClick={() => setSelectedPreviewLimit(limit => limit + 10)} className="rounded-md bg-white px-2 py-1 text-orange-600 shadow-sm hover:bg-orange-50">Load 10 more</button>}</div>}
                    </div>}

                    {(displayTab !== 'tabs' || selectedTab) && <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5">
                      <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5">
                        <FolderIcon size={14} className="mx-1 shrink-0 text-orange-600"/>
                        <button type="button" onClick={() => selectDisplayFolder('all')} className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition ${displayFolderId === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>All media <span className={`rounded-full px-1.5 text-[9px] font-extrabold ${displayFolderId === 'all' ? 'bg-white/20 text-white' : 'bg-white text-slate-600'}`}>{folderStats.get('all')?.total || 0}</span>
                          {(folderStats.get('all')?.selected || 0) > 0 && <span className="rounded-full bg-orange-500 px-1.5 text-[9px] font-extrabold text-white">{folderStats.get('all')?.selected} sel</span>}
                        </button>
                        {rootFolders.map(folder => {
                          const stat = folderStats.get(folder.id);
                          const isActive = activeRootFolderId === folder.id;
                          const subCount = folder.subfolderCount ?? 0;
                          return (
                            <button
                              type="button"
                              key={folder.id}
                              onClick={() => selectDisplayFolder(folder.id)}
                              title={`${folder.name}: ${stat?.total || 0} files${subCount > 0 ? `, ${subCount} subfolders` : ''}`}
                              className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${isActive ? 'border-orange-400 bg-orange-50 text-orange-800 ring-1 ring-orange-200' : 'border-slate-200 text-slate-700 hover:border-orange-200 hover:bg-slate-50'}`}
                            >
                              <span>{folder.name}</span>
                              <span className={`rounded-full px-1.5 text-[9px] font-extrabold ${isActive ? 'bg-orange-200/70 text-orange-900' : 'bg-slate-100 text-slate-600'}`}>{stat?.total || 0}</span>
                              {subCount > 0 && <span className="rounded-full bg-slate-100 px-1.5 text-[9px] font-bold text-slate-500">+{subCount} sub</span>}
                              {(stat?.selected || 0) > 0 && <span className="rounded-full bg-orange-600 px-1.5 text-[9px] font-extrabold text-white">{stat?.selected} sel</span>}
                            </button>
                          );
                        })}
                      </div>
                      {activeRootFolderId !== 'all' && branchFolderOptions.length > 0 && (
                        <div className="space-y-1.5 border-t border-slate-100 pt-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="pl-1 text-[10px] font-black uppercase tracking-wider text-slate-400">Subfolder</span>
                            <button
                              type="button"
                              onClick={() => selectDisplayFolder(activeRootFolderId)}
                              className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition ${displayFolderId === activeRootFolderId ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
                            >
                              <span>Root</span>
                              <span className="opacity-75">({folderStats.get(activeRootFolderId)?.total || 0})</span>
                            </button>
                            {branchFolderOptions.map(({ folder, depth }) => {
                              const stat = folderStats.get(folder.id);
                              const isCurrent = displayFolderId === folder.id;
                              const subCount = folder.subfolderCount ?? 0;
                              return (
                                <button
                                  type="button"
                                  key={folder.id}
                                  onClick={() => selectDisplayFolder(folder.id)}
                                  className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-bold transition ${isCurrent ? 'border-orange-500 bg-orange-600 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-700 hover:border-orange-300 hover:bg-orange-50/50'}`}
                                >
                                  {depth > 0 && <span className="opacity-60">{'›'.repeat(depth)}</span>}
                                  <span>{folder.name}</span>
                                  <span className={`rounded-full px-1.5 text-[9px] font-extrabold ${isCurrent ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'}`}>{stat?.total || 0}</span>
                                  {subCount > 0 && <span className={`text-[9px] ${isCurrent ? 'text-orange-100' : 'text-slate-400'}`}>+{subCount}</span>}
                                  {(stat?.selected || 0) > 0 && <span className={`rounded-full px-1.5 text-[9px] font-extrabold ${isCurrent ? 'bg-white text-orange-700' : 'bg-orange-100 text-orange-700'}`}>{stat?.selected} sel</span>}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>}

                    {(displayTab !== 'tabs' || selectedTab) && <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-2">
                      {albumList.error && <button type="button" onClick={() => void albumList.refetch()}>Retry album list</button>}
                      {!showCompactToolbar && displayTab !== 'tabs' && albums.length > 0 && (
                        <details className="mb-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                          <summary className="cursor-pointer text-[11px] font-black text-slate-600">Albums <span className="ml-1 font-medium text-slate-400">({displayAlbums.length} selected)</span></summary>
                          <div className="mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                            {albums.map(album => {
                              const isSelected = displayAlbums.includes(album.id);
                              return (
                                <button
                                  key={album.id}
                                  onClick={() => setDisplayAlbums(cur => isSelected ? cur.filter(id => id !== album.id) : [...cur, album.id])}
                                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${isSelected ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}
                                >
                                  <Layers size={12}/>{album.name}<span className="text-slate-400">{album.itemCount}</span>{isSelected && <CheckCircle2 size={12}/>}
                                </button>
                              );
                            })}
                          </div>
                        </details>
                      )}

                      {!showCompactToolbar && (
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] font-semibold text-slate-600">
                          <div className="flex items-center gap-2">
                            <span>Media Library</span>
                            <button
                              type="button"
                              onClick={() => setFileManagerOpen(true)}
                              className="inline-flex h-7 items-center gap-1 rounded-md border border-orange-600 bg-orange-600 px-2 text-[11px] font-bold text-white transition hover:bg-orange-700"
                            >
                              <FolderUp size={11} />
                              File Manager &amp; Upload
                            </button>
                          </div>
                          <div className="flex items-center gap-2"><span>Showing {Math.min(mediaVisibleLimit, eligibleDisplayFiles.length)} of {eligibleDisplayFiles.length}</span>{mediaVisibleLimit < eligibleDisplayFiles.length && <button type="button" onClick={() => setMediaVisibleLimit(limit => limit + 10)} className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-semibold text-slate-700 hover:bg-slate-50">Load 10 more</button>}</div>
                        </div>
                      )}
                      <div>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-10">
                          {eligibleDisplayFiles.slice(0, mediaVisibleLimit).map(file => {
                            const isSelected = displayTab === 'tabs' ? Boolean(selectedTab?.fileIds.includes(file.id)) : displayFiles.includes(file.id);
                            return <div key={file.id} className="group relative aspect-square">
                              <button
                                type="button"
                                onClick={() => displayTab === 'tabs' ? toggleFileForSelectedTab(file.id) : setDisplayFiles(cur => isSelected ? cur.filter(id => id !== file.id) : [...cur, file.id])}
                                disabled={displayTab === 'tabs' && !selectedTab}
                                className={`h-full w-full overflow-hidden rounded-lg border-2 transition disabled:cursor-not-allowed disabled:opacity-40 ${isSelected ? 'border-orange-500 ring-2 ring-orange-100' : 'border-transparent hover:border-orange-300'}`}
                              >
                                {file.type === 'photo' ? <SmartMedia src={file.variants?.w320?.url || file.url} variants={file.variants} sizes="(min-width: 1280px) 10vw, (min-width: 640px) 12.5vw, 20vw" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center bg-slate-800"><Film className="text-white" size={22}/></div>}
                                {isSelected && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-orange-600 text-white shadow"><CheckCircle2 size={13}/></span>}
                              </button>
                              {isSelected && file.type === 'photo' && ['wide_slider', 'slider', 'banner', 'tabs'].includes(displayTab) && <button type="button" onClick={() => { setFocusModalFileId(file.id); setFocusModalUrl(file.url); }} className={`absolute bottom-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-md text-white opacity-90 transition hover:opacity-100 ${focalPoints[file.id] ? 'bg-emerald-600 ring-2 ring-white' : 'bg-slate-950/75 hover:bg-orange-600'}`} title={focalPoints[file.id] ? 'Focus saved — edit focus' : 'Set crop focus'}><Crosshair size={13}/></button>}
                            </div>;
                          })}
                        </div>
                        {library.loadError && <button type="button" className="p-2 text-sm text-rose-700" onClick={library.refresh}>{library.loadError} · Retry</button>}
                        {selectedMedia.error && <button type="button" className="p-2 text-sm text-rose-700" onClick={() => void selectedMedia.refetch()}>Reload selected files</button>}
                        {library.cursor && mediaVisibleLimit >= eligibleDisplayFiles.length && <button type="button" className="p-2 text-sm font-bold text-orange-700" disabled={library.refreshing} onClick={() => { library.loadMore(); setMediaVisibleLimit(limit => limit + 10); }}>Load more files</button>}
                        {!library.loadError && !sourceLoading && !eligibleDisplayFiles.length && <p className="p-8 text-center text-xs text-slate-400">No media found in this folder.</p>}
                      </div>
                    </div>}

                    {fileManagerOpen && (
                      <div
                        className="fixed inset-0 z-[950] flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-xs sm:p-4"
                        onKeyDown={event => { if (event.key === 'Escape') setFileManagerOpen(false); }}
                      >
                        <div
                          role="dialog"
                          aria-modal="true"
                          aria-label="Smart File Manager"
                          className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-3xl shadow-2xl"
                        >
                          <Suspense fallback={<div className="rounded-3xl bg-white p-10 text-center text-sm font-semibold text-slate-600">Opening Smart File Manager…</div>}>
                            <EmbeddedFileManager
                              picker={{
                                kind: displayTab === 'video_gallery' ? undefined : 'photo',
                                selectedIds: activePickedIds,
                                title: displayTab === 'tabs' && selectedTab
                                  ? `Smart File Manager · Pick Media for "${selectedTab.label}"`
                                  : 'Smart File Manager · Upload, Optimize & Select',
                                onApply: files => {
                                  const nextIds = files.map(file => file.id);
                                  if (onApplyFiles) onApplyFiles(nextIds);
                                  else setDisplayFiles(nextIds);
                                },
                                onClose: () => setFileManagerOpen(false),
                              }}
                            />
                          </Suspense>
                        </div>
                      </div>
                    )}
                  </div>
  );
}
