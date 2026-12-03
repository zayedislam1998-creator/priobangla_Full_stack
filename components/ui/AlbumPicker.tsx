import { useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { AlbumMediaType, MediaAlbumRecord } from '../../domain/media';
import { galleryRepository } from '../../services/galleryRepository';
import { libraryButton, libraryInput } from './MediaPicker';

export function AlbumPicker({ selected, onToggle, unavailable }: { selected: string[]; onToggle: (album: MediaAlbumRecord) => void; unavailable?: (album: MediaAlbumRecord) => boolean }) {
  const [kind, setKind] = useState<AlbumMediaType>('photo');
  const query = useInfiniteQuery({
    queryKey: ['library', 'albums', kind],
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam}) => galleryRepository.listAlbums(kind, 25, pageParam),
    getNextPageParam: page => page.cursor ?? undefined,
  });
  const albums = query.data?.pages.flatMap(page => page.items) ?? [];
  const loading = query.isLoading || query.isFetchingNextPage;
  const error = query.error?.message;
  const cursor = query.hasNextPage;
  const more = () => query.fetchNextPage({cancelRefetch:false});

  return <div className="space-y-2 rounded-lg border bg-slate-50 p-3">
    <select aria-label="Album type" className={libraryInput} value={kind} onChange={e => setKind(e.target.value as AlbumMediaType)}><option value="photo">Photo albums</option><option value="video">Video albums</option></select>
    {error && <p role="alert" className="text-xs text-rose-800">{error} <button type="button" className={libraryButton} onClick={() => void query.refetch()}>Retry</button></p>}
    {loading && <p className="text-xs text-slate-500">Loading albums…</p>}
    {!loading && !albums.length && !error && <p className="text-xs text-slate-500">No albums of this type yet.</p>}
    <ul className="max-h-56 space-y-1 overflow-auto">{albums.map(album => {
      const elsewhere = Boolean(unavailable?.(album));
      return <li key={album.id}><label className="flex items-center gap-2 rounded bg-white px-2 py-1 text-sm"><input type="checkbox" checked={selected.includes(album.id)} disabled={elsewhere} onChange={() => onToggle(album)}/><span className="min-w-0 flex-1 truncate">{album.name}</span><span className="text-xs text-slate-500">{elsewhere ? 'Linked elsewhere' : album.visibility === 'public' ? 'Published' : 'Draft'}</span></label></li>;
    })}</ul>
    {cursor && <button type="button" className={libraryButton} disabled={loading} onClick={() => void more()}>Load more albums</button>}
  </div>;
}
