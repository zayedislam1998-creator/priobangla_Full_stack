import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Image as ImageIcon, Plus, X } from 'lucide-react';
import { defaultEventTimeZone, eventDateLabel, eventLocalTime, type EventDraft, type EventRecord, type EventStatus } from '../../domain/events';
import type { MediaAlbumRecord } from '../../domain/media';
import { eventRepository } from '../../services/eventRepository';
import { AlbumPicker } from '../ui/AlbumPicker';
import { libraryButton, libraryInput, libraryPrimary, MediaPicker } from '../ui/MediaPicker';

const timezoneOptions = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Asia/Dhaka', 'Europe/London', 'UTC'];
const statusLabel: Record<EventStatus, string> = { DRAFT: 'Draft', PUBLISHED: 'Published', ARCHIVED: 'Archived' };
const empty = (): EventDraft => ({
  title: '', description: '', location: '', startLocal: '', endLocal: '',
  timeZone: defaultEventTimeZone, status: 'DRAFT', coverId: null, albumIds: [],
});

export function EventManager({ notify }: { notify: (message: string, type?: 'success' | 'info' | 'error') => void }) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<EventRecord | 'new' | null>(null);
  const [revision, refresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const generation = useRef(0);

  useEffect(() => {
    generation.current++;
    const abort = new AbortController();
    setLoading(true);
    setError('');
    setCursor(null);
    const timer = window.setTimeout(() => {
      eventRepository.listManaged(query, undefined, abort.signal)
        .then(result => { if (!abort.signal.aborted) { setEvents(result.items); setCursor(result.cursor); } })
        .catch(cause => { if (!abort.signal.aborted) setError(cause.message); })
        .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    }, query ? 200 : 0);
    return () => { window.clearTimeout(timer); abort.abort(); };
  }, [query, revision]);

  const loadMore = async () => {
    if (!cursor) return;
    const request = generation.current;
    setLoading(true);
    try {
      const result = await eventRepository.listManaged(query, cursor);
      if (request === generation.current) {
        setEvents(values => [...values, ...result.items.filter(item => !values.some(value => value.id === item.id))]);
        setCursor(result.cursor);
      }
    } catch (cause) { if (request === generation.current) setError((cause as Error).message); }
    finally { if (request === generation.current) setLoading(false); }
  };

  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4">
      <div className="flex items-center gap-3"><span className="rounded-lg bg-orange-50 p-2 text-orange-700"><CalendarDays size={21}/></span><h2 className="text-lg font-bold text-slate-900">Events</h2></div>
      {!editing && <button type="button" className={libraryPrimary} onClick={() => setEditing('new')}><Plus size={16}/> New event</button>}
    </header>
    {editing ? <EventEditor key={editing === 'new' ? 'new' : editing.id} initial={editing === 'new' ? null : editing} cancel={() => setEditing(null)}
      onSaved={record => { setEditing(null); refresh(value => value + 1); notify('Event ' + (record.status === 'PUBLISHED' ? 'published.' : record.status === 'ARCHIVED' ? 'archived.' : 'saved as draft.')); }}/>
      : <div className="space-y-4 p-5">
        <label className="block max-w-sm text-sm font-semibold">Search events<input type="search" className={libraryInput + ' mt-1'} value={query} maxLength={120} onChange={event => setQuery(event.target.value)}/></label>
        {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        {loading && <p role="status" className="text-sm text-slate-500">Loading events…</p>}
        {!loading && !events.length && !error && <p className="rounded-xl border border-dashed bg-slate-50 p-10 text-center text-sm text-slate-500">{query ? 'No matching events.' : 'No events yet. Create an event to get started.'}</p>}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {events.map(event => <button key={event.id} type="button" className="rounded-xl border border-slate-200 p-4 text-left hover:border-orange-400 hover:bg-orange-50/30" onClick={() => setEditing(event)}>
            <span className={'rounded-md px-2 py-1 text-xs font-semibold ' + (event.status === 'PUBLISHED' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600')}>{statusLabel[event.status]}</span>
            <h3 className="mt-2 break-words text-base font-bold text-slate-900">{event.title}</h3>
            <p className="mt-1 text-xs text-slate-600">{eventDateLabel(event)}</p>
            {event.location && <p className="mt-1 text-xs text-slate-500">{event.location}</p>}
          </button>)}
        </div>
        {cursor && <button type="button" className={libraryButton} disabled={loading} onClick={() => void loadMore()}>Load more events</button>}
      </div>}
  </section>;
}

function EventEditor({ initial, cancel, onSaved }: { initial: EventRecord | null; cancel: () => void; onSaved: (record: EventRecord) => void }) {
  const [draft, setDraft] = useState<EventDraft>(() => initial ? ({
    title: initial.title, description: initial.description, location: initial.location,
    startLocal: eventLocalTime(initial.startsAt, initial.timeZone),
    endLocal: initial.endsAt ? eventLocalTime(initial.endsAt, initial.timeZone) : '',
    timeZone: initial.timeZone, status: initial.status, coverId: initial.cover?.id ?? null,
    albumIds: initial.albums.map(album => album.id),
  }) : empty());
  const [coverUrl, setCoverUrl] = useState(initial?.cover?.variants.w640?.url ?? initial?.cover?.original.url ?? '');
  const [chosen, setChosen] = useState<MediaAlbumRecord[]>(initial?.albums ?? []);
  const [chooseCover, setChooseCover] = useState(false);
  const [chooseAlbums, setChooseAlbums] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = <K extends keyof EventDraft>(key: K, value: EventDraft[K]) => setDraft(current => ({ ...current, [key]: value }));

  function selectAlbum(album: MediaAlbumRecord) {
    const next = chosen.some(item => item.id === album.id) ? chosen.filter(item => item.id !== album.id) : [...chosen, album];
    if (next.length > 24) { setError('Choose up to 24 albums.'); return; }
    setChosen(next);
    set('albumIds', next.map(item => item.id));
  }

  async function save() {
    setSaving(true);
    setError('');
    try { onSaved(await eventRepository.save(initial?.id ?? null, draft)); }
    catch (cause) { setError((cause as Error).message); }
    finally { setSaving(false); }
  }

  return <form className="space-y-5 p-5" onSubmit={event => { event.preventDefault(); void save(); }}>
    <h3 className="text-lg font-bold text-slate-900">{initial ? 'Edit event' : 'New event'}</h3>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    <fieldset disabled={saving} className="grid gap-4 md:grid-cols-2">
      <label className="text-sm font-semibold">Event title<input required maxLength={255} value={draft.title} className={libraryInput + ' mt-1'} onChange={e => set('title', e.target.value)}/></label>
      <label className="text-sm font-semibold">Location<input maxLength={300} value={draft.location} className={libraryInput + ' mt-1'} onChange={e => set('location', e.target.value)}/></label>
      <label className="text-sm font-semibold">Start date and time<input aria-label="Start date and time" type="datetime-local" required value={draft.startLocal} className={libraryInput + ' mt-1'} onChange={e => set('startLocal', e.target.value)}/></label>
      <label className="text-sm font-semibold">End date and time (optional)<input type="datetime-local" value={draft.endLocal} className={libraryInput + ' mt-1'} onChange={e => set('endLocal', e.target.value)}/></label>
      <label className="text-sm font-semibold">Event time zone<input required maxLength={80} list="event-time-zones" value={draft.timeZone} className={libraryInput + ' mt-1'} onChange={e => set('timeZone', e.target.value)}/><datalist id="event-time-zones">{timezoneOptions.map(value => <option key={value} value={value}/>)}</datalist></label>
      <label className="text-sm font-semibold">Publication status<select value={draft.status} className={libraryInput + ' mt-1'} onChange={e => set('status', e.target.value as EventStatus)}>{Object.entries(statusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="text-sm font-semibold md:col-span-2">Description<textarea rows={5} maxLength={12000} value={draft.description} className={libraryInput + ' mt-1'} onChange={e => set('description', e.target.value)}/></label>
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">Cover image</h4>
        {coverUrl && <img src={coverUrl} alt="Event cover" className="h-32 w-56 rounded-lg border object-cover"/>}
        <div className="flex flex-wrap gap-2"><button type="button" className={libraryButton} onClick={() => setChooseCover(true)}><ImageIcon size={16}/> {coverUrl ? 'Change cover' : 'Choose cover'}</button>
          {coverUrl && <button type="button" className={libraryButton} onClick={() => { set('coverId', null); setCoverUrl(''); }}>Remove cover</button>}</div>
      </div>
      <div className="space-y-2">
        <h4 className="text-sm font-semibold">Linked albums</h4>
        <p className="text-xs text-slate-500">Published albums appear on the public event page.</p>
        <div className="flex flex-wrap gap-1">{chosen.map(album => <button key={album.id} type="button" className={libraryButton + ' max-w-full text-xs'} title={'Unlink ' + album.name} onClick={() => selectAlbum(album)}><span className="truncate">{album.name}</span><X size={14}/></button>)}</div>
        <button type="button" className={libraryButton} onClick={() => setChooseAlbums(value => !value)}>{chooseAlbums ? 'Close album picker' : 'Choose photo or video albums'}</button>
        {chooseAlbums && <AlbumPicker unavailable={album => Boolean(album.eventId && album.eventId !== initial?.id)} selected={draft.albumIds} onToggle={selectAlbum}/>}
      </div>
    </fieldset>
    <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
      <button type="button" disabled={saving} className={libraryButton} onClick={cancel}>Cancel</button>
      <button type="submit" disabled={saving} className={libraryPrimary}>{saving ? 'Saving…' : draft.status === 'PUBLISHED' ? 'Publish event' : draft.status === 'ARCHIVED' ? 'Archive event' : 'Save draft'}</button>
    </div>
    {chooseCover && <MediaPicker kind="photo" onClose={() => setChooseCover(false)} onPick={files => {
      const file = files[0];
      set('coverId', file.id); setCoverUrl(file.variants?.w640?.url ?? file.url); setChooseCover(false);
    }}/>}
  </form>;
}

