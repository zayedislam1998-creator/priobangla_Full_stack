import type { Dispatch, SetStateAction } from 'react';
import type { DisplayKind, MediaAlbumRecord } from '../../../domain/media';

interface GallerySourceDetailsProps {
  displayTab: DisplayKind;
  displayUrls: string[];
  setDisplayUrls: Dispatch<SetStateAction<string[]>>;
  mainVideoUrls: string[];
  setMainVideoUrls: Dispatch<SetStateAction<string[]>>;
  featuredVideoUrls: string[];
  setFeaturedVideoUrls: Dispatch<SetStateAction<string[]>>;
  directSourceLabel: string;
  setDirectSourceLabel: Dispatch<SetStateAction<string>>;
  displayFiles: string[];
  displayAlbums: string[];
  albums: MediaAlbumRecord[];
  tabSourceLabels: Record<string, string>;
  setTabSourceLabels: Dispatch<SetStateAction<Record<string, string>>>;
}

export function GallerySourceDetails(p: GallerySourceDetailsProps) {
  const {
    displayTab, displayUrls, setDisplayUrls, mainVideoUrls, setMainVideoUrls,
    featuredVideoUrls, setFeaturedVideoUrls, directSourceLabel, setDirectSourceLabel,
    displayFiles, displayAlbums, albums, tabSourceLabels, setTabSourceLabels,
  } = p;
  return (
    <>
                  {displayTab === 'video_gallery' && (
                    <details className="rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-800">External video links <span className="font-medium text-slate-500">({mainVideoUrls.length} main · {featuredVideoUrls.length} featured)</span></summary>
                      <div className="mt-2.5 grid gap-2.5 lg:grid-cols-2">
                      <div className="space-y-1">
                        <label className="block text-[11.5px] font-semibold text-slate-700">Main Video Gallery Links</label>
                        <textarea
                          value={mainVideoUrls.join('\n')}
                          onChange={e => setMainVideoUrls(e.target.value.split(/\n|,/).map(value => value.trim()).filter(value => /^https?:\/\//i.test(value)))}
                          rows={3}
                          placeholder="One YouTube/Facebook video URL per line"
                          className="w-full rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-slate-900"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[11.5px] font-semibold text-slate-700">Featured Highlight Video Links</label>
                        <textarea
                          value={featuredVideoUrls.join('\n')}
                          onChange={e => setFeaturedVideoUrls(e.target.value.split(/\n|,/).map(value => value.trim()).filter(value => /^https?:\/\//i.test(value)))}
                          rows={3}
                          placeholder="One featured YouTube/Facebook URL per line"
                          className="w-full rounded-lg border border-slate-200/90 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-slate-900"
                        />
                      </div>
                      </div>
                    </details>
                  )}

                  {displayTab === 'video_gallery' && displayFiles.length > 0 && (
                    <details className="rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-800">Direct media label</summary>
                      <input aria-label="Direct Media Tab Label"
                        value={directSourceLabel}
                        onChange={e => setDirectSourceLabel(e.target.value)}
                        placeholder="Featured gallery"
                        className="mt-2 h-9 w-full rounded-lg border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-800 outline-none focus:border-slate-900"
                      />
                    </details>
                  )}

                  {/* Tab Label Customizer — shown when Tabs display + albums selected */}
                  {displayTab === 'video_gallery' && displayAlbums.length > 0 && (
                    <details className="rounded-xl border border-slate-200/90 bg-slate-50/60 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-semibold text-slate-800">Album labels <span className="font-medium text-slate-500">({displayAlbums.length})</span></summary>
                      <div className="mt-2 space-y-2">
                        {displayAlbums.map(albumId => {
                          const album = albums.find(a => a.id === albumId);
                          return (
                            <div key={albumId} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                              <span className="w-32 shrink-0 truncate text-xs font-semibold text-slate-600" title={album?.name}>{album?.name || albumId}</span>
                              <input
                                value={tabSourceLabels[albumId] || ''}
                                onChange={e => setTabSourceLabels(prev => ({ ...prev, [albumId]: e.target.value }))}
                                placeholder={album?.name || 'Tab label'}
                                className="h-9 flex-1 rounded-lg border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  )}
    </>
  );
}
