import { watchLibrary } from '../../services/librarySync';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Film, Image as ImageIcon, Plus, Trash2 } from 'lucide-react';
import type { AlbumMediaType, MediaAlbumRecord } from '../../domain/media';
import { galleryRepository } from '../../services/galleryRepository';
import { FilePreview, libraryButton, libraryInput, libraryPrimary, MediaPicker } from '../ui/MediaPicker';

type Props = { type: AlbumMediaType; notify?: (message: string, type: 'success' | 'error' | 'info') => void };
type Item = Awaited<ReturnType<typeof galleryRepository.listItems>>['items'][number];

export function AlbumManager({ type, notify }: Props) {
  const [albums, setAlbums] = useState<MediaAlbumRecord[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [items, setItems] = useState<Item[]>([]);
  const [itemCursor, setItemCursor] = useState<string | null>(null);
  const [picker, setPicker] = useState<'add' | 'cover' | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [itemLoading, setItemLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let timer: number | undefined;
    const stop = watchLibrary(area => {
      if (area === 'folders') return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setRevision(value => value + 1), 180);
    });
    return () => { stop(); window.clearTimeout(timer); };
  }, []);
  const active = albums.find(album => album.id === selected);
  const cover = active?.coverFileId ? '/api/library/files/' + active.coverFileId + '/content' : null;
  const titleLabel = type === 'photo' ? 'Photo albums' : 'Video albums';
  const KindIcon = type === 'photo' ? ImageIcon : Film;

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([galleryRepository.listAlbums(type, 48), selected ? galleryRepository.getAlbum(selected).catch(() => null) : null]).then(([page, selectedAlbum]) => {
      if (active) {
        setAlbums(selectedAlbum && !page.items.some(item => item.id === selectedAlbum.id) ? [...page.items, selectedAlbum] : page.items);
        setCursor(page.cursor);
      }
    }).catch(cause => { if (active) setError(cause.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [type, revision, selected]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    setItemLoading(true);
    galleryRepository.listItems(selected, 60).then(page => {
      if (active) { setItems(page.items); setItemCursor(page.cursor); }
    }).catch(cause => { if (active) setError(cause.message); }).finally(() => { if (active) setItemLoading(false); });
    return () => { active = false; };
  }, [selected, revision]);

  async function mutate(operation: () => Promise<unknown>, message?: string) {
    setBusy(true);
    setError('');
    try {
      await operation();
      setRevision(value => value + 1);
      if (message) notify?.(message, 'success');
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  const create = () => {
    const name = newName.trim();
    if (!name) return;
    void mutate(async () => {
      const id = await galleryRepository.createAlbum({ name, type, visibility: 'private', coverFileId: null });
      setSelected(id); setTitle(name); setItems([]); setNewName(''); setCreating(false);
    }, 'Draft album created.');
  };

  async function moreAlbums() {
    if (!cursor) return;
    setLoading(true);
    try {
      const page = await galleryRepository.listAlbums(type, 48, cursor);
      setAlbums(current => [...current, ...page.items.filter(album => !current.some(item => item.id === album.id))]);
      setCursor(page.cursor);
    } catch (cause) { setError((cause as Error).message); }
    finally { setLoading(false); }
  }

  async function moreItems() {
    if (!selected || !itemCursor) return;
    setItemLoading(true);
    try {
      const page = await galleryRepository.listItems(selected, 60, itemCursor);
      setItems(current => [...current, ...page.items]);
      setItemCursor(page.cursor);
    } catch (cause) { setError((cause as Error).message); }
    finally { setItemLoading(false); }
  }

  return <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
      <div className="flex items-center gap-3"><span className="rounded-lg bg-orange-50 p-2 text-orange-700"><KindIcon size={21}/></span><div><h2 className="text-lg font-bold text-slate-900">{titleLabel}</h2><p className="text-xs text-slate-500">Curate files from the shared library</p></div></div>
      <button type="button" className={libraryPrimary} disabled={busy} onClick={() => setCreating(value => !value)}><Plus size={16}/> New album</button>
    </header>
    {creating && <form className="flex flex-wrap items-end gap-2 border-b bg-slate-50 p-4" onSubmit={event => { event.preventDefault(); create(); }}>
      <label className="min-w-52 flex-1 text-sm font-semibold">New album name<input autoFocus className={libraryInput + ' mt-1'} maxLength={255} value={newName} onChange={event => setNewName(event.target.value)}/></label>
      <button type="button" className={libraryButton} onClick={() => setCreating(false)}>Cancel</button>
      <button type="submit" className={libraryPrimary} disabled={busy || !newName.trim()}>Create draft</button>
    </form>}
    {error && <p className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">{error}</p>}
    {selected && active ? <div className="space-y-4 p-4">
      <button className={libraryButton} onClick={() => { setSelected(null); setItems([]); setItemCursor(null); }}><ArrowLeft size={16}/> All albums</button>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-52 flex-1 text-sm font-semibold">Album name<input value={title} maxLength={255} className={libraryInput + ' mt-1'} onChange={event => setTitle(event.target.value)}/></label>
        <button className={libraryButton} disabled={busy || !title.trim() || title.trim() === active.name} onClick={() => void mutate(() => galleryRepository.updateAlbum(active.id, { name: title }), 'Album name saved.')}>Save name</button>
        <button className={libraryButton} disabled={busy} onClick={() => void mutate(() => galleryRepository.updateAlbum(active.id, { visibility: active.visibility === 'public' ? 'private' : 'public' }), active.visibility === 'public' ? 'Album unpublished.' : 'Album published.')}>{active.visibility === 'public' ? 'Unpublish' : 'Publish'}</button>
        <button className={libraryButton + ' text-rose-700'} disabled={busy} onClick={() => { if (window.confirm('Delete this album? Its files will stay in the library.')) void mutate(async () => { await galleryRepository.deleteAlbum(active.id); setSelected(null); setItems([]); }, 'Album deleted.'); }}><Trash2 size={16}/> Delete album</button>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-slate-50 p-3">
        {cover && <img src={cover} className="h-14 w-20 rounded-md object-cover" alt="Album cover"/>}
        <span className={'mr-auto text-sm font-semibold ' + (active.visibility === 'public' ? 'text-emerald-700' : 'text-slate-600')}>{active.visibility === 'public' ? 'Published' : 'Draft'} · {active.itemCount} {type === 'photo' ? 'photos' : 'videos'}</span>
        <button className={libraryButton} onClick={() => setPicker('cover')}>{active.coverFileId ? 'Change cover' : 'Choose cover'}</button>
        {active.coverFileId && <button className={libraryButton} disabled={busy} onClick={() => void mutate(() => galleryRepository.updateAlbum(active.id, { coverFileId: null }))}>Clear cover</button>}
        <button className={libraryPrimary} onClick={() => setPicker('add')}><Plus size={16}/> Add from library</button>
      </div>
      {itemLoading && !items.length && <p className="text-sm text-slate-500">Loading album…</p>}
      {!itemLoading && !items.length && <p className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">Choose files from the library to fill this album.</p>}
      <ol className="divide-y rounded-xl border">{items.map((item, index) => <li key={item.id} className="flex flex-wrap items-center gap-3 p-3">
        <div className="grid h-14 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100"><FilePreview file={{ id: item.file.id, name: item.file.name, type: item.file.type, url: item.file.original.url, variants: item.file.variants, size: item.file.bytes, folder: item.file.folderId, folderId: item.file.folderId, uploadedAt: '', alt: item.file.alt }}/></div>
        <div className="min-w-44 flex-1"><p className="truncate text-sm font-semibold">{item.file.name}</p><form className="mt-1 flex gap-2" onSubmit={event => { event.preventDefault(); const caption = String(new FormData(event.currentTarget).get('caption') ?? ''); void mutate(() => galleryRepository.updateItem(active.id, item.id, { caption }), 'Caption saved.'); }}><input className={libraryInput} name="caption" aria-label="Caption" placeholder="Caption" maxLength={1000} defaultValue={item.caption}/><button className={libraryButton} disabled={busy} type="submit">Save</button></form></div>
        <div className="flex gap-1">
          <button className={libraryButton} aria-label="Move item up" disabled={busy || index === 0} onClick={() => void mutate(() => galleryRepository.moveItem(active.id, item.id, 'up'))}><ArrowUp size={15}/></button>
          <button className={libraryButton} aria-label="Move item down" disabled={busy || index === items.length - 1 && !itemCursor} onClick={() => void mutate(() => galleryRepository.moveItem(active.id, item.id, 'down'))}><ArrowDown size={15}/></button>
          <button className={libraryButton + ' text-rose-700'} aria-label="Remove from album" disabled={busy} onClick={() => void mutate(() => galleryRepository.removeItem(active.id, item.id), 'Removed from album.')}><Trash2 size={15}/></button>
        </div>
      </li>)}</ol>
      {itemCursor && <button className={libraryButton} disabled={itemLoading} onClick={() => void moreItems()}>Load more items</button>}
      {picker && <MediaPicker kind={picker === 'cover' ? 'photo' : type} multiple={picker === 'add'} onClose={() => setPicker(null)} onPick={async files => {
        try {
          if (picker === 'cover') await galleryRepository.updateAlbum(active.id, { coverFileId: files[0].id });
          else for (const file of files) await galleryRepository.addItem(active.id, { fileId: file.id, position: 0, caption: '', altOverride: '' });
          setPicker(null);
        } finally { setRevision(value => value + 1); }
      }}/>}
    </div> : <div className="p-4">
      {loading && !albums.length && <p className="text-sm text-slate-500">Loading albums…</p>}
      {!loading && !albums.length && !error && <div className="rounded-xl border border-dashed bg-slate-50 p-12 text-center text-sm text-slate-500"><KindIcon size={32} className="mx-auto mb-3 text-slate-400"/>No albums yet. Create a draft to get started.</div>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{albums.map(album => <button key={album.id} className="rounded-xl border p-4 text-left hover:border-orange-300 hover:bg-orange-50/40" onClick={() => { setSelected(album.id); setTitle(album.name); setItems([]); setItemCursor(null); setError(''); }}>
        <div className="flex items-center gap-2"><KindIcon size={17} className="shrink-0 text-orange-700"/><span className="truncate font-semibold">{album.name}</span></div>
        <div className="mt-2 text-xs text-slate-500">{album.visibility === 'public' ? 'Published' : 'Draft'} · {album.itemCount} items</div>
      </button>)}</div>
      {cursor && <button className={libraryButton + ' mt-4'} disabled={loading} onClick={() => void moreAlbums()}>Load more albums</button>}
    </div>}
  </div>;
}
