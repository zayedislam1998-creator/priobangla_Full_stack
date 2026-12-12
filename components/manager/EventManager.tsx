import { useEffect, useRef, useState } from 'react';
import { CalendarDays, CheckCircle2, Image as ImageIcon, LayoutGrid, MapPin, Plus, QrCode, Ticket, Trash2, Users, X } from 'lucide-react';
import type { EventBookingMode, EventBookingRecord, EventTicketCategory, EventTicketTierRecord } from '../../domain/eventBookings';
import { defaultEventTimeZone, eventDateLabel, eventLocalTime, type EventDraft, type EventRecord, type EventStatus } from '../../domain/events';
import type { MediaAlbumRecord } from '../../domain/media';
import { eventRepository } from '../../services/eventRepository';
import { AlbumPicker } from '../ui/AlbumPicker';
import { libraryButton, libraryInput, libraryPrimary, MediaPicker } from '../ui/MediaPicker';
import { EventGadgetManager } from './EventGadgetManager';
import { EventVenueMapBuilder } from './EventVenueMapBuilder';

const timezoneOptions = ['America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Asia/Dhaka', 'Europe/London', 'UTC'];
const statusLabel: Record<EventStatus, string> = { DRAFT: 'Draft', PUBLISHED: 'Published', ARCHIVED: 'Archived' };
const defaultStartLocal = () => {
  const next = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}-${pad(next.getDate())}T18:00`;
};

const empty = (): EventDraft => ({
  title: '', description: '', location: '', hostedBy: '', organizerEmail: '', organizerPhone: '',
  venueName: '', venueAddress: '', startLocal: defaultStartLocal(), endLocal: '',
  timeZone: defaultEventTimeZone, status: 'PUBLISHED', bookingMode: 'DISABLED',
  totalCapacity: null, requireApproval: true, pendingHoldHours: 48, showRemainingCount: true,
  coverId: null, albumIds: [],
});

export function EventManager({ notify }: { notify: (message: string, type?: 'success' | 'info' | 'error') => void }) {
  const [tab, setTab] = useState<'events' | 'visualizer' | 'bookings' | 'maps' | 'checkin'>('events');
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<EventRecord | 'new' | null>(null);
  const [revision, refresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const generation = useRef(0);

  useEffect(() => {
    generation.current++;
    const abort = new AbortController();
    setLoading(true);
    setError('');
    setCursor(null);
    const timer = window.setTimeout(() => {
      eventRepository.listManaged(query, undefined, abort.signal)
        .then(result => {
          if (!abort.signal.aborted) {
            setEvents(result.items);
            setCursor(result.cursor);
            if (!selectedEventId && result.items[0]) setSelectedEventId(result.items[0].id);
          }
        })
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

  const selectedEvent = events.find(e => e.id === selectedEventId) ?? events[0] ?? null;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-slate-50/50 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-orange-50 p-2.5 text-orange-600 ring-1 ring-orange-100"><CalendarDays size={20} /></span>
          <div>
            <h2 className="text-lg font-black text-slate-900">Events &amp; Ticket Booking</h2>
            <p className="text-xs font-medium text-slate-500">Manage events, ticket tiers, stall/seat maps, bookings, and homepage gadgets</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" aria-pressed={tab === 'events'} className={tab === 'events' ? libraryPrimary : libraryButton} onClick={() => setTab('events')}>Events</button>
          <button type="button" aria-pressed={tab === 'visualizer'} className={tab === 'visualizer' ? libraryPrimary : libraryButton} onClick={() => { setEditing(null); setTab('visualizer'); }}><LayoutGrid size={15} /> Event Visualizer</button>
          <button type="button" aria-pressed={tab === 'bookings'} className={tab === 'bookings' ? libraryPrimary : libraryButton} onClick={() => { setEditing(null); setTab('bookings'); }}><Users size={15} /> Bookings</button>
          <button type="button" aria-pressed={tab === 'maps'} className={tab === 'maps' ? libraryPrimary : libraryButton} onClick={() => { setEditing(null); setTab('maps'); }}><MapPin size={15} /> Stall &amp; Seat Maps</button>
          <button type="button" aria-pressed={tab === 'checkin'} className={tab === 'checkin' ? libraryPrimary : libraryButton} onClick={() => { setEditing(null); setTab('checkin'); }}><QrCode size={15} /> Check-in</button>
          {tab === 'events' && !editing && <button type="button" className={libraryButton} onClick={() => setEditing('new')}><Plus size={16} /> New event</button>}
        </div>
      </header>

      {tab === 'visualizer' ? (
        <div className="bg-slate-50/40 p-5"><EventGadgetManager notify={notify} /></div>
      ) : tab === 'bookings' ? (
        <BookingsPanel events={events} selectedEventId={selectedEvent?.id ?? ''} onSelectEvent={setSelectedEventId} notify={notify} />
      ) : tab === 'maps' ? (
        <div className="space-y-4 p-5">
          {events.length > 0 && (
            <label className="block max-w-md text-xs font-bold text-slate-700">
              Select Event for Venue / Stall Map
              <select value={selectedEvent?.id ?? ''} onChange={e => setSelectedEventId(e.target.value)} className={libraryInput + ' mt-1'}>
                {events.map(ev => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
              </select>
            </label>
          )}
          {selectedEvent ? (
            <EventVenueMapBuilder eventId={selectedEvent.id} tiers={selectedEvent.ticketTiers ?? []} notify={notify} />
          ) : (
            <p className="text-sm text-slate-500">Create an event first to build a seat or stall map.</p>
          )}
        </div>
      ) : tab === 'checkin' ? (
        <CheckInPanel notify={notify} />
      ) : editing ? (
        <EventEditor
          key={editing === 'new' ? 'new' : editing.id}
          initial={editing === 'new' ? null : editing}
          cancel={() => setEditing(null)}
          onSaved={record => {
            setEditing(null);
            refresh(value => value + 1);
            notify('Event ' + (record.status === 'PUBLISHED' ? 'published.' : record.status === 'ARCHIVED' ? 'archived.' : 'saved as draft.'));
          }}
        />
      ) : (
        <div className="space-y-4 p-5">
          <label className="block max-w-sm text-sm font-semibold">Search events<input type="search" className={libraryInput + ' mt-1'} value={query} maxLength={120} onChange={event => setQuery(event.target.value)} /></label>
          {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          {loading && <p role="status" className="text-sm text-slate-500">Loading events…</p>}
          {!loading && !events.length && !error && <p className="rounded-xl border border-dashed bg-slate-50 p-10 text-center text-sm text-slate-500">{query ? 'No matching events.' : 'No events yet. Create an event to get started.'}</p>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {events.map(event => (
              <button key={event.id} type="button" className="rounded-xl border border-slate-200 p-4 text-left hover:border-orange-400 hover:bg-orange-50/30" onClick={() => setEditing(event)}>
                <div className="flex items-center justify-between gap-2">
                  <span className={'rounded-md px-2 py-1 text-xs font-semibold ' + (event.status === 'PUBLISHED' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600')}>{statusLabel[event.status]}</span>
                  {event.bookingMode && event.bookingMode !== 'DISABLED' && (
                    <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">{event.bookingMode}</span>
                  )}
                </div>
                <h3 className="mt-2 break-words text-base font-bold text-slate-900">{event.title}</h3>
                <p className="mt-1 text-xs text-slate-600">{eventDateLabel(event)}</p>
                {event.location && <p className="mt-1 text-xs text-slate-500">{event.location}</p>}
              </button>
            ))}
          </div>
          {cursor && <button type="button" className={libraryButton} disabled={loading} onClick={() => void loadMore()}>Load more events</button>}
        </div>
      )}
    </section>
  );
}

function BookingsPanel({
  events,
  selectedEventId,
  onSelectEvent,
  notify,
}: {
  events: EventRecord[];
  selectedEventId: string;
  onSelectEvent: (id: string) => void;
  notify: (message: string, type?: 'success' | 'info' | 'error') => void;
}) {
  const [bookings, setBookings] = useState<EventBookingRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (!selectedEventId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/events/manage/${selectedEventId}/bookings`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to load bookings.');
      setBookings(data.bookings ?? []);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    const onSync = () => void load();
    window.addEventListener('prio-events-changed', onSync);
    return () => window.removeEventListener('prio-events-changed', onSync);
  }, [selectedEventId]);

  const act = async (bookingId: string, action: 'approve' | 'reject' | 'cancel') => {
    try {
      const res = await fetch(`/api/events/manage/bookings/${bookingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Action failed.');
      notify(`Booking ${action}d.`);
      await load();
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block w-full max-w-md text-xs font-bold text-slate-700">
          Filter by Event
          <select value={selectedEventId} onChange={e => onSelectEvent(e.target.value)} className={libraryInput + ' mt-1'}>
            {events.map(ev => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
          </select>
        </label>
        <span className="text-xs font-semibold text-emerald-700">Live auto-synced</span>
      </div>

      {loading ? <p className="text-sm text-slate-500">Loading bookings…</p> : bookings.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-slate-50 p-8 text-center text-sm text-slate-500">No bookings for this event yet.</p>
      ) : (
        <div className="space-y-3">
          {bookings.map(b => (
            <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-black text-slate-900">{b.bookingCode}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    b.bookingStatus === 'CONFIRMED' ? 'bg-emerald-50 text-emerald-700' :
                    b.bookingStatus === 'PENDING_ADMIN' ? 'bg-amber-50 text-amber-800' :
                    'bg-slate-100 text-slate-600'
                  }`}>{b.bookingStatus}</span>
                </div>
                <p className="text-sm font-bold text-slate-900">{b.fullName} · {b.phone} · {b.email}</p>
                <p className="text-xs text-slate-500">{b.city}, {b.stateCode} {b.zipCode} · Qty: {b.totalQuantity}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {b.bookingStatus === 'PENDING_ADMIN' && (
                  <>
                    <button type="button" className={libraryPrimary} onClick={() => void act(b.id, 'approve')}>Approve &amp; Issue QR</button>
                    <button type="button" className={libraryButton + ' text-rose-700'} onClick={() => void act(b.id, 'reject')}>Reject</button>
                  </>
                )}
                {b.bookingStatus === 'CONFIRMED' && (
                  <button type="button" className={libraryButton + ' text-rose-700'} onClick={() => void act(b.id, 'cancel')}>Cancel &amp; Release</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CheckInPanel({ notify }: { notify: (message: string, type?: 'success' | 'info' | 'error') => void }) {
  const [code, setCode] = useState('');
  const [result, setResult] = useState<{ fullName: string; bookingCode: string; tierName: string; unitCode: string | null } | null>(null);

  const checkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);
    try {
      const res = await fetch('/api/events/manage/check-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qrToken: code, passCode: code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Check-in failed.');
      setResult(data.attendee);
      setCode('');
      notify('Pass checked in successfully!');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  return (
    <div className="max-w-lg space-y-4 p-5">
      <form onSubmit={checkIn} className="space-y-3">
        <label className="block text-sm font-bold text-slate-800">
          Scan QR Token or Enter Pass Code
          <input required value={code} onChange={e => setCode(e.target.value)} placeholder="PASS-XXXX or QR token" className={libraryInput + ' mt-1'} />
        </label>
        <button type="submit" className={libraryPrimary}><CheckCircle2 size={16} /> Verify &amp; Check In</button>
      </form>
      {result && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-black">Checked In: {result.fullName}</p>
          <p className="text-xs">Booking: {result.bookingCode} · Tier: {result.tierName}{result.unitCode ? ` · Unit: ${result.unitCode}` : ''}</p>
        </div>
      )}
    </div>
  );
}

function EventEditor({ initial, cancel, onSaved }: { initial: EventRecord | null; cancel: () => void; onSaved: (record: EventRecord) => void }) {
  const [draft, setDraft] = useState<EventDraft>(() => initial ? ({
    title: initial.title, description: initial.description, location: initial.location,
    hostedBy: initial.hostedBy ?? '', organizerEmail: initial.organizerEmail ?? '', organizerPhone: initial.organizerPhone ?? '',
    venueName: initial.venueName ?? '', venueAddress: initial.venueAddress ?? '',
    startLocal: eventLocalTime(initial.startsAt, initial.timeZone),
    endLocal: initial.endsAt ? eventLocalTime(initial.endsAt, initial.timeZone) : '',
    timeZone: initial.timeZone, status: initial.status,
    bookingMode: initial.bookingMode ?? 'DISABLED',
    totalCapacity: initial.totalCapacity ?? null,
    requireApproval: initial.requireApproval ?? true,
    pendingHoldHours: initial.pendingHoldHours ?? 48,
    showRemainingCount: initial.showRemainingCount ?? true,
    coverId: initial.cover?.id ?? null,
    albumIds: initial.albums.map(album => album.id),
  }) : empty());
  const [tiers, setTiers] = useState<Array<{
    id?: string; name: string; description: string; category: EventTicketCategory;
    quantityTotal: number; minPerOrder: number; maxPerOrder: number; isActive: boolean; colorHex: string;
  }>>(() => (initial?.ticketTiers ?? []).map(t => ({
    id: t.id, name: t.name, description: t.description, category: t.category,
    quantityTotal: t.quantityTotal, minPerOrder: t.minPerOrder, maxPerOrder: t.maxPerOrder,
    isActive: t.isActive, colorHex: t.colorHex ?? '#ea580c',
  })));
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
    try {
      const saved = await eventRepository.save(initial?.id ?? null, draft);
      if (draft.bookingMode !== 'DISABLED' || tiers.length > 0) {
        const res = await fetch(`/api/events/manage/${saved.id}/tickets`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tiers }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Event saved, but ticket tiers failed to update.');
        saved.ticketTiers = data.tiers as EventTicketTierRecord[];
      }
      onSaved(saved);
    }
    catch (cause) { setError((cause as Error).message); }
    finally { setSaving(false); }
  }

  return (
    <form className="space-y-5 p-5" onSubmit={event => { event.preventDefault(); void save(); }}>
      <h3 className="text-lg font-bold text-slate-900">{initial ? 'Edit event' : 'New event'}</h3>
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      <fieldset disabled={saving} className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-semibold">Event title<input required maxLength={255} value={draft.title} className={libraryInput + ' mt-1'} onChange={e => set('title', e.target.value)} /></label>
        <label className="text-sm font-semibold">Location (short)<input maxLength={300} value={draft.location} className={libraryInput + ' mt-1'} onChange={e => set('location', e.target.value)} /></label>
        <label className="text-sm font-semibold">Venue Name<input maxLength={200} value={draft.venueName ?? ''} className={libraryInput + ' mt-1'} onChange={e => set('venueName', e.target.value)} placeholder="Gunston Middle School" /></label>
        <label className="text-sm font-semibold">Full Venue Address (for Google Maps)<input maxLength={300} value={draft.venueAddress ?? ''} className={libraryInput + ' mt-1'} onChange={e => set('venueAddress', e.target.value)} placeholder="2700 S Lang St, Arlington, VA 22206" /></label>
        <label className="text-sm font-semibold">Hosted By<input maxLength={180} value={draft.hostedBy ?? ''} className={libraryInput + ' mt-1'} onChange={e => set('hostedBy', e.target.value)} placeholder="Prio Bangla Community Team" /></label>
        <label className="text-sm font-semibold">Organizer Email<input type="email" maxLength={180} value={draft.organizerEmail ?? ''} className={libraryInput + ' mt-1'} onChange={e => set('organizerEmail', e.target.value)} /></label>
        <label className="text-sm font-semibold">Start date and time<input aria-label="Start date and time" type="datetime-local" required value={draft.startLocal} className={libraryInput + ' mt-1'} onChange={e => set('startLocal', e.target.value)} /></label>
        <label className="text-sm font-semibold">End date and time (optional)<input type="datetime-local" value={draft.endLocal} className={libraryInput + ' mt-1'} onChange={e => set('endLocal', e.target.value)} /></label>
        <label className="text-sm font-semibold">Event time zone<input required maxLength={80} list="event-time-zones" value={draft.timeZone} className={libraryInput + ' mt-1'} onChange={e => set('timeZone', e.target.value)} /><datalist id="event-time-zones">{timezoneOptions.map(value => <option key={value} value={value} />)}</datalist></label>
        <label className="text-sm font-semibold">Publication status<select value={draft.status} className={libraryInput + ' mt-1'} onChange={e => set('status', e.target.value as EventStatus)}>{Object.entries(statusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>

        {/* Booking Configuration */}
        <div className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900"><Ticket size={16} className="text-orange-600" /> Ticket &amp; Stall Booking Configuration</h4>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-xs font-bold text-slate-700">
              Booking Mode
              <select value={draft.bookingMode ?? 'DISABLED'} onChange={e => set('bookingMode', e.target.value as EventBookingMode)} className={libraryInput + ' mt-1'}>
                <option value="DISABLED">Disabled (Info Only)</option>
                <option value="GENERAL_TICKETS">General Tickets / Passes</option>
                <option value="SEAT_STALL_MAP">Interactive Seat / Stall Map</option>
                <option value="HYBRID">Hybrid (Tickets + Stall Map)</option>
              </select>
            </label>
            <label className="text-xs font-bold text-slate-700">
              Global Capacity Cap (Optional)
              <input type="number" min={1} value={draft.totalCapacity ?? ''} onChange={e => set('totalCapacity', e.target.value ? Number(e.target.value) : null)} placeholder="Unlimited / Use tier sum" className={libraryInput + ' mt-1'} />
            </label>
            <label className="text-xs font-bold text-slate-700">
              Pending Hold Hours
              <input type="number" min={1} max={720} value={draft.pendingHoldHours ?? 48} onChange={e => set('pendingHoldHours', Number(e.target.value))} className={libraryInput + ' mt-1'} />
            </label>
          </div>
          <div className="flex flex-wrap gap-5 text-xs font-semibold text-slate-700">
            <label className="flex items-center gap-2"><input type="checkbox" checked={draft.requireApproval !== false} onChange={e => set('requireApproval', e.target.checked)} /> Require Admin Approval before issuing QR</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={draft.showRemainingCount !== false} onChange={e => set('showRemainingCount', e.target.checked)} /> Show Remaining Ticket Count publicly</label>
          </div>

          {draft.bookingMode !== 'DISABLED' && (
            <div className="space-y-2 border-t border-slate-200 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Ticket / Stall Tiers</span>
                <button
                  type="button"
                  className={libraryButton + ' text-xs'}
                  onClick={() => setTiers([...tiers, {
                    name: 'General Admission', description: '', category: 'ENTRY_TICKET',
                    quantityTotal: 100, minPerOrder: 1, maxPerOrder: 10, isActive: true, colorHex: '#ea580c',
                  }])}
                >
                  <Plus size={14} /> Add Tier
                </button>
              </div>
              {tiers.map((tier, idx) => (
                <div key={tier.id ?? idx} className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-5">
                  <input value={tier.name} onChange={e => setTiers(ts => ts.map((t, i) => i === idx ? { ...t, name: e.target.value } : t))} placeholder="Tier Name" className={libraryInput + ' sm:col-span-2'} />
                  <select value={tier.category} onChange={e => setTiers(ts => ts.map((t, i) => i === idx ? { ...t, category: e.target.value as EventTicketCategory } : t))} className={libraryInput}>
                    <option value="ENTRY_TICKET">Entry Ticket</option>
                    <option value="VIP_PASS">VIP Pass</option>
                    <option value="STALL_BOOTH">Stall / Booth</option>
                    <option value="SEAT_ZONE">Seat Zone</option>
                    <option value="SPONSOR_PASS">Sponsor Pass</option>
                  </select>
                  <input type="number" min={0} value={tier.quantityTotal} onChange={e => setTiers(ts => ts.map((t, i) => i === idx ? { ...t, quantityTotal: Number(e.target.value) } : t))} placeholder="Total Qty" className={libraryInput} />
                  <div className="flex items-center gap-1.5">
                    <input type="color" value={tier.colorHex} onChange={e => setTiers(ts => ts.map((t, i) => i === idx ? { ...t, colorHex: e.target.value } : t))} className="h-9 w-10 rounded border" />
                    <button type="button" onClick={() => setTiers(ts => ts.filter((_, i) => i !== idx))} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50" aria-label="Remove tier"><Trash2 size={15} /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <label className="text-sm font-semibold md:col-span-2">Description<textarea rows={4} maxLength={12000} value={draft.description} className={libraryInput + ' mt-1'} onChange={e => set('description', e.target.value)} /></label>
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">Cover image</h4>
          {coverUrl && <img src={coverUrl} alt="Event cover" className="h-32 w-56 rounded-lg border object-cover" />}
          <div className="flex flex-wrap gap-2"><button type="button" className={libraryButton} onClick={() => setChooseCover(true)}><ImageIcon size={16} /> {coverUrl ? 'Change cover' : 'Choose cover'}</button>
            {coverUrl && <button type="button" className={libraryButton} onClick={() => { set('coverId', null); setCoverUrl(''); }}>Remove cover</button>}</div>
        </div>
        <div className="space-y-2">
          <h4 className="text-sm font-semibold">Linked albums</h4>
          <p className="text-xs text-slate-500">Published albums appear on the public event page.</p>
          <div className="flex flex-wrap gap-1">{chosen.map(album => <button key={album.id} type="button" className={libraryButton + ' max-w-full text-xs'} title={'Unlink ' + album.name} onClick={() => selectAlbum(album)}><span className="truncate">{album.name}</span><X size={14} /></button>)}</div>
          <button type="button" className={libraryButton} onClick={() => setChooseAlbums(value => !value)}>{chooseAlbums ? 'Close album picker' : 'Choose photo or video albums'}</button>
          {chooseAlbums && <AlbumPicker unavailable={album => Boolean(album.eventId && album.eventId !== initial?.id)} selected={draft.albumIds} onToggle={selectAlbum} />}
        </div>
      </fieldset>
      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <button type="button" disabled={saving} className={libraryButton} onClick={cancel}>Cancel</button>
        <button type="submit" disabled={saving} className={libraryPrimary}>{saving ? 'Saving…' : draft.status === 'PUBLISHED' ? 'Publish event' : draft.status === 'ARCHIVED' ? 'Archive event' : 'Save draft'}</button>
      </div>
      {chooseCover && <MediaPicker kind="photo" onClose={() => setChooseCover(false)} onPick={files => {
        const file = files[0];
        set('coverId', file.id); setCoverUrl(file.variants?.w640?.url ?? file.url); setChooseCover(false);
      }} />}
    </form>
  );
}
