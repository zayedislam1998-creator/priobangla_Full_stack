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
                  {displayTab === 'wide_slider' && (
                    <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-black text-slate-600">External image URLs <span className="font-medium text-slate-400">({displayUrls.length})</span></summary>
                      <textarea
                        value={displayUrls.join('\n')}
                        onChange={e => setDisplayUrls(e.target.value.split(/\n|,/).map(value => value.trim()).filter(Boolean))}
                        rows={3}
                        placeholder="One HTTPS image URL per line"
                        className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </details>
                  )}

                  {displayTab === 'video_gallery' && (
                    <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-black text-slate-600">External video links <span className="font-medium text-slate-400">({mainVideoUrls.length} main · {featuredVideoUrls.length} featured)</span></summary>
                      <div className="mt-2 grid gap-2 lg:grid-cols-2">
                      <div className="space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Main Video Gallery Links</label>
                        <textarea
                          value={mainVideoUrls.join('\n')}
                          onChange={e => setMainVideoUrls(e.target.value.split(/\n|,/).map(value => value.trim()).filter(value => /^https?:\/\//i.test(value)))}
                          rows={4}
                          placeholder="One YouTube/Facebook video URL per line"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Featured Highlight Video Links</label>
                        <textarea
                          value={featuredVideoUrls.join('\n')}
                          onChange={e => setFeaturedVideoUrls(e.target.value.split(/\n|,/).map(value => value.trim()).filter(value => /^https?:\/\//i.test(value)))}
                          rows={4}
                          placeholder="One featured YouTube/Facebook URL per line"
                          className="w-full rounded-xl border border-orange-200 bg-orange-50/40 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      </div>
                    </details>
                  )}

                  {displayTab === 'video_gallery' && displayFiles.length > 0 && (
                    <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-black text-slate-600">Direct media label</summary>
                      <input aria-label="Direct Media Tab Label"
                        value={directSourceLabel}
                        onChange={e => setDirectSourceLabel(e.target.value)}
                        placeholder="Featured gallery"
                        className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-orange-400"
                      />
                    </details>
                  )}

                  {/* Tab Label Customizer — shown when Tabs display + albums selected */}
                  {displayTab === 'video_gallery' && displayAlbums.length > 0 && (
                    <details className="rounded-lg border border-orange-100 bg-orange-50/40 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-black text-slate-700">Album labels <span className="font-medium text-slate-400">({displayAlbums.length})</span></summary>
                      <div className="mt-2 space-y-2">
                        {displayAlbums.map(albumId => {
                          const album = albums.find(a => a.id === albumId);
                          return (
                            <div key={albumId} className="flex items-center gap-3">
                              <span className="text-xs font-bold text-slate-500 w-32 truncate shrink-0" title={album?.name}>{album?.name || albumId}</span>
                              <input
                                value={tabSourceLabels[albumId] || ''}
                                onChange={e => setTabSourceLabels(prev => ({ ...prev, [albumId]: e.target.value }))}
                                placeholder={album?.name || 'Tab label'}
                                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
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
