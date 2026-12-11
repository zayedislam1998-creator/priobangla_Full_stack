import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Film, Image as ImageIcon, X } from 'lucide-react';
import type { AlbumMediaType } from '../domain/media';
import { publicGalleryService, type PublicAlbum, type PublicAlbumItem } from '../services/publicGalleryService';
import { sectionService } from '../services/sectionService';
import type { PageConfig } from '../types';
import { Page } from '../types';
import { PageLayoutRenderer } from './PageLayoutRenderer';
import { PageBanner } from './PageContent';
import SectionHeader from './ui/SectionHeader';
import SmartMedia from './ui/SmartMedia';

const coverUrl = (album: PublicAlbum) => album.cover?.variants?.w640?.url || album.cover?.original.url || '';

const NormalizedGallery: React.FC<{ type: AlbumMediaType }> = ({ type }) => {
  const [albums, setAlbums] = useState<PublicAlbum[]>([]);
  const [albumCursor, setAlbumCursor] = useState<string | null>(null);
  const [albumsHaveMore, setAlbumsHaveMore] = useState(false);
  const [albumLoadingMore, setAlbumLoadingMore] = useState(false);
  const [active, setActive] = useState<PublicAlbum | null>(null);
  const [items, setItems] = useState<PublicAlbumItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [itemLoading, setItemLoading] = useState(false);
  const [itemCursor, setItemCursor] = useState<string | null>(null);
  const [itemsHaveMore, setItemsHaveMore] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const lightboxTouchX = useRef<number | null>(null);

  useEffect(() => {
    let live = true; setLoading(true); setError('');
    publicGalleryService.listAlbumPage(type, 12).then(page => {
      if (!live) return;
      setAlbums(page.items);
      setAlbumCursor(page.cursor);
      setAlbumsHaveMore(page.hasMore);
    }).catch(cause => { if (live) setError(cause.message); }).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [type]);

  const loadMoreAlbums = async () => {
    if (!albumCursor || albumLoadingMore) return;
    setAlbumLoadingMore(true);
    try {
      const page = await publicGalleryService.listAlbumPage(type, 12, albumCursor);
      setAlbums(current => [...current, ...page.items]);
      setAlbumCursor(page.cursor);
      setAlbumsHaveMore(page.hasMore);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setAlbumLoadingMore(false);
    }
  };

  const open = async (album: PublicAlbum) => {
    setActive(album); setItems([]); setItemCursor(null); setItemsHaveMore(false); setItemLoading(true); setError('');
    try { const page = await publicGalleryService.listAlbumItemPage(album.id); setItems(page.items); setItemCursor(page.cursor); setItemsHaveMore(page.hasMore); } catch (cause) { setError((cause as Error).message); } finally { setItemLoading(false); }
  };
  const loadMore = async () => {
    if (!active || !itemCursor) return; setItemLoading(true);
    try { const page = await publicGalleryService.listAlbumItemPage(active.id, 40, itemCursor); setItems(current => [...current, ...page.items]); setItemCursor(page.cursor); setItemsHaveMore(page.hasMore); } catch (cause) { setError((cause as Error).message); } finally { setItemLoading(false); }
  };

  const errorNotice = error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>;

  if (active) return <div className="space-y-6">
    {errorNotice}
    <button onClick={() => { setActive(null); setItems([]); }} className="flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-orange-600"><ArrowLeft size={16}/>Back to albums</button>
    <div><h2 className="text-3xl font-black text-slate-900">{active.name}</h2><p className="text-sm text-slate-500">{active.itemCount} {type === 'photo' ? 'photos' : 'videos'}</p></div>
    {itemLoading ? <div className="grid min-h-52 grid-cols-2 gap-4 md:grid-cols-4">{Array.from({ length: 8 }).map((_, index) => <div key={index} className="aspect-square animate-pulse rounded-2xl bg-slate-100"/>)}</div> : type === 'photo' ? <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">{items.map((item, index) => <button key={item.id} onClick={() => setLightbox(index)} className="aspect-square overflow-hidden rounded-2xl bg-slate-100"><SmartMedia src={item.url} variants={item.file?.variants} width={item.file?.width} height={item.file?.height} sizes="(min-width:1024px) 25vw, (min-width:768px) 33vw, 50vw" alt={item.altOverride || item.file?.alt || item.caption || active.name} className="h-full w-full transition-transform duration-500 hover:scale-105"/></button>)}</div> : <div className="grid gap-6 md:grid-cols-2">{items.map(item => <div key={item.id} className="aspect-video overflow-hidden rounded-2xl bg-black"><video src={item.url} preload="metadata" aria-label={item.caption || active.name} className="h-full w-full" controls playsInline/></div>)}</div>}
    {!itemLoading && !items.length && <div className="rounded-2xl border border-dashed p-16 text-center text-slate-400">This album has no published items yet.</div>}{itemsHaveMore && <button onClick={loadMore} disabled={itemLoading} className="mx-auto block rounded-lg border px-5 py-2 text-xs font-bold">Load more</button>}
    {lightbox !== null && items[lightbox] && <div className="fixed inset-0 z-[9999] grid place-items-center bg-black/95 p-4" onTouchStart={e => { lightboxTouchX.current = e.touches[0]?.clientX ?? null; }} onTouchEnd={e => { if (lightboxTouchX.current === null || items.length < 2) return; const dx = (e.changedTouches[0]?.clientX ?? lightboxTouchX.current) - lightboxTouchX.current; lightboxTouchX.current = null; if (Math.abs(dx) < 40) return; setLightbox(v => v === null ? null : (v + (dx < 0 ? 1 : -1) + items.length) % items.length); }}><button onClick={() => setLightbox(null)} className="absolute right-5 top-5 text-white"><X/></button><button onClick={() => setLightbox(value => value === null ? null : (value - 1 + items.length) % items.length)} className="absolute left-4 text-white"><ChevronLeft size={34}/></button><SmartMedia priority src={items[lightbox].file?.original.url || items[lightbox].url} width={items[lightbox].file?.width} height={items[lightbox].file?.height} alt={items[lightbox].altOverride || items[lightbox].caption || active.name} fit="contain" className="max-h-[85vh] max-w-[90vw]"/><button onClick={() => setLightbox(value => value === null ? null : (value + 1) % items.length)} className="absolute right-4 text-white"><ChevronRight size={34}/></button></div>}
  </div>;

  return <div className="space-y-5 sm:space-y-8"><SectionHeader eyebrow="Gallery" title={type === 'photo' ? 'Photo Albums' : 'Video Collections'} description="Explore community events, performances and cultural memories."/>
    {errorNotice}
    {loading ? <div className="grid grid-cols-2 gap-2.5 sm:gap-6 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="aspect-[4/3] animate-pulse rounded-xl sm:rounded-2xl bg-slate-100"/>)}</div> : <div className="grid grid-cols-2 gap-2.5 sm:gap-6 lg:grid-cols-3">{albums.map(album => <button key={album.id} onClick={() => open(album)} className="overflow-hidden rounded-xl sm:rounded-2xl border bg-white text-left shadow-sm transition-shadow hover:shadow-lg"><div className="aspect-[4/3] bg-slate-100">{coverUrl(album) ? <SmartMedia src={album.cover!.original.url} variants={album.cover?.variants} width={album.cover?.width} height={album.cover?.height} sizes="(min-width:1024px) 33vw, (min-width:768px) 50vw, 50vw" alt={album.name} className="h-full w-full"/> : <div className="grid h-full place-items-center text-slate-300">{type === 'photo' ? <ImageIcon size={32}/> : <Film size={32}/>}</div>}</div><div className="p-2.5 sm:p-5"><h3 className="line-clamp-2 text-xs sm:text-base font-black leading-snug text-slate-800">{album.name}</h3><p className="mt-0.5 sm:mt-1 text-[10px] sm:text-xs text-slate-500">{album.itemCount} items</p></div></button>)}</div>}
    {!loading && !albums.length && <div className="rounded-2xl border border-dashed p-16 text-center text-slate-400">No public albums are available.</div>}
    {albumsHaveMore && <button type="button" onClick={() => void loadMoreAlbums()} disabled={albumLoadingMore} className="mx-auto flex min-w-36 items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:border-orange-300 hover:text-orange-600 disabled:cursor-wait disabled:opacity-60">{albumLoadingMore ? 'Loading...' : 'Load more albums'}</button>}
  </div>;
};

const GalleryRoute: React.FC<{ type: AlbumMediaType; page: Page }> = ({ type, page }) => {
  const [config, setConfig] = useState<PageConfig>();
  useEffect(() => setConfig(sectionService.getPageConfig(page)), [page]);
  if (!config) return <div><PageBanner title={type === 'photo' ? 'Photo Gallery' : 'Video Gallery'} subtitle="Our community arts archive." bgImage="" icon={type === 'photo' ? <ImageIcon size={28}/> : <Film size={28}/>} /><main className="mx-auto max-w-7xl px-4 py-8"><NormalizedGallery type={type}/></main></div>;
  return <PageLayoutRenderer pageConfig={config} renderSection={name => name === 'PageBanner' ? <PageBanner title={type === 'photo' ? 'Photo Gallery' : 'Video Gallery'} subtitle="Our community arts archive." bgImage="" icon={type === 'photo' ? <ImageIcon size={28}/> : <Film size={28}/>} /> : name === 'GalleryGrid' ? <NormalizedGallery type={type}/> : null}/>;
};

export const PhotoGalleryPage = () => <GalleryRoute type="photo" page={Page.PHOTO_GALLERY}/>;
export const VideoGalleryPage = () => <GalleryRoute type="video" page={Page.VIDEO_GALLERY}/>;
export const GalleryPage = () => {
  const [config, setConfig] = useState<PageConfig>(); useEffect(() => setConfig(sectionService.getPageConfig(Page.GALLERY)), []); if (!config) return null;
  return <PageLayoutRenderer pageConfig={config} renderSection={name => name === 'PageBanner' ? <PageBanner title="Gallery Portal" subtitle="A visual archive of events, performances and memories." bgImage="" icon={<ImageIcon size={28}/>} /> : name === 'GalleryGrid' ? <div className="space-y-16"><NormalizedGallery type="photo"/><NormalizedGallery type="video"/></div> : null}/>;
};
