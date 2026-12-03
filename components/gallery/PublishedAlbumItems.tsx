import { useEffect, useRef, useState } from 'react';
import type { MediaAlbumRecord } from '../../domain/media';
import { publicGalleryService, type PublicAlbumItem } from '../../services/publicGalleryService';
import Button from '../ui/Button';
import SmartMedia from '../ui/SmartMedia';

export function PublishedAlbumItems({ album }: { album: MediaAlbumRecord }) {
  const [items, setItems] = useState<PublicAlbumItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const mounted = useRef(false);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    publicGalleryService.listAlbumItemPage(album.id, 24)
      .then(result => { if (active) { setItems(result.items); setCursor(result.cursor); } })
      .catch(cause => { if (active) setError(cause.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; mounted.current = false; };
  }, [album.id]);

  async function more() {
    if (!cursor) return;
    setLoading(true); setError('');
    try {
      const page = await publicGalleryService.listAlbumItemPage(album.id, 24, cursor);
      if (mounted.current) { setItems(current => [...current, ...page.items]); setCursor(page.cursor); }
    } catch (cause) { if (mounted.current) setError((cause as Error).message); }
    finally { if (mounted.current) setLoading(false); }
  }

  return <div className="space-y-4 p-5">
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    {loading && <p role="status" className="text-sm text-slate-500">Loading album…</p>}
    {!loading && !items.length && !error && <p className="text-sm text-slate-500">This album is empty.</p>}
    <div className="grid gap-3 sm:grid-cols-2">{items.map(item => <figure key={item.id} className="overflow-hidden rounded-lg border">
      {album.type === 'video'
        ? <video src={item.url} controls playsInline preload="metadata" aria-label={item.caption || album.name} className="aspect-video w-full bg-black"/>
        : <a href={item.displayUrl || item.url} target="_blank" rel="noreferrer" aria-label="Open full-size photo" className="block aspect-video"><SmartMedia src={item.url} variants={item.file?.variants} width={item.file?.width} height={item.file?.height} alt={item.altOverride || item.file?.alt || item.caption || album.name} className="h-full w-full"/></a>}
      {item.caption && <figcaption className="p-2 text-sm text-slate-600">{item.caption}</figcaption>}
    </figure>)}</div>
    {cursor && <Button type="button" variant="outline" disabled={loading} onClick={() => void more()}>Load more album files</Button>}
  </div>;
}

