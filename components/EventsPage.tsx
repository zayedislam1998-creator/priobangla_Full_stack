import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Calendar, Film, Images, MapPin, X } from 'lucide-react';
import { PageLayoutRenderer } from './PageLayoutRenderer';
import { eventDateLabel, type EventMode, type EventRecord } from '../domain/events';
import type { MediaAlbumRecord } from '../domain/media';
import { Page } from '../types';
import { sectionService } from '../services/sectionService';
import { useSiteData } from '../hooks/useSiteData';
import { eventRepository } from '../services/eventRepository';
import { PublishedAlbumItems } from './gallery/PublishedAlbumItems';
import Button from './ui/Button';
import SectionHeader from './ui/SectionHeader';
import { ScrollableTabStrip } from './ui/ScrollableTabStrip';
import SmartMedia from './ui/SmartMedia';
import { PageBanner } from './PageContent';

interface EventsListProps { mode?: EventMode; year?: string; title?: string; description?: string }

function EventCover({ event, className }: { event: EventRecord; className: string }) {
  if (event.cover) return <SmartMedia src={event.cover.variants.w640?.url ?? event.cover.original.url} variants={event.cover.variants} width={event.cover.width} height={event.cover.height}
    alt={event.cover.alt || event.title} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className={className}/>;
  return <div className={'grid place-items-center bg-orange-50 text-orange-300 ' + className}><Calendar size={44} aria-hidden="true"/></div>;
}

export function EventsList({ mode = 'all', year, title = 'Cultural events and community programs', description }: EventsListProps) {
  const [filter, setFilter] = useState<EventMode>(mode);
  const targetMode = mode === 'all' ? filter : mode;
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<EventRecord | null>(null);
  const [reload, setReload] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    const request = ++generation.current;
    const abort = new AbortController();
    setEvents([]); setCursor(null); setLoading(true); setError(''); setSelected(null);
    eventRepository.list({ mode: targetMode, year, limit: 18 }, abort.signal)
      .then(result => { if (request === generation.current) { setEvents(result.items); setCursor(result.cursor); } })
      .catch(cause => { if (request === generation.current) setError(cause.message); })
      .finally(() => { if (request === generation.current) setLoading(false); });
    const onEventsChanged = () => {
      eventRepository.list({ mode: targetMode, year, limit: 18 }, abort.signal)
        .then(result => { if (request === generation.current) { setEvents(result.items); setCursor(result.cursor); } })
        .catch(() => undefined);
    };
    window.addEventListener('prio-events-changed', onEventsChanged);
    return () => { generation.current++; abort.abort(); window.removeEventListener('prio-events-changed', onEventsChanged); };
  }, [targetMode, year, reload]);

  async function more() {
    if (!cursor) return;
    const request = generation.current;
    setError(''); setLoading(true);
    try {
      const result = await eventRepository.list({ mode: targetMode, year, limit: 18, cursor });
      if (request === generation.current) {
        setEvents(current => [...current, ...result.items.filter(item => !current.some(event => event.id === item.id))]);
        setCursor(result.cursor);
      }
    } catch (cause) { if (request === generation.current) setError((cause as Error).message); }
    finally { if (request === generation.current) setLoading(false); }
  }

  return <div className="space-y-4 sm:space-y-5">
    <SectionHeader eyebrow="Community events" title={title} description={description} compactMobile />
    {mode === 'all' && (
      <ScrollableTabStrip
        activeKey={filter}
        ariaLabel="Filter events"
        desktopAlign="start"
        fadeTone="white"
        trackClassName="gap-1.5 sm:gap-2 py-0.5"
      >
        {([{ value: 'all', label: 'All events' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'recent', label: 'Past events' }] as const).map(item => (
          <Button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={filter === item.value}
            aria-pressed={filter === item.value}
            data-tab-active={filter === item.value ? 'true' : undefined}
            variant={filter === item.value ? 'primary' : 'outline'}
            size="sm"
            className="shrink-0 whitespace-nowrap"
            onClick={() => setFilter(item.value)}
          >
            {item.label}
          </Button>
        ))}
      </ScrollableTabStrip>
    )}
    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-800"><p>{error}</p><Button type="button" variant="outline" size="sm" onClick={() => cursor ? void more() : setReload(value => value + 1)}>Retry</Button></div>}
    <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
      {events.map(event => <button key={event.id} type="button" onClick={() => setSelected(event)} className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-sm transition hover:border-orange-300 hover:shadow-md focus-visible:outline-orange-600">
        <div className="aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden"><EventCover event={event} className="h-full w-full transition duration-300 group-hover:scale-105"/></div>
        <div className="flex flex-1 flex-col space-y-1 sm:space-y-2 p-2.5 sm:p-4">
          <p className="text-[10px] sm:text-xs font-semibold text-orange-700 line-clamp-1">{eventDateLabel(event)}</p>
          <h3 className="break-words text-xs sm:text-lg font-bold leading-snug text-slate-900 line-clamp-2">{event.title}</h3>
          {event.location && <p className="flex items-center gap-1 text-[10px] sm:text-sm text-slate-600 line-clamp-1"><MapPin className="shrink-0 text-orange-600" size={13}/><span className="truncate">{event.location}</span></p>}
          <span className="mt-auto inline-flex items-center gap-1 pt-1 text-[10.5px] sm:text-sm font-semibold text-orange-700">Details <ArrowRight size={13}/></span>
        </div>
      </button>)}
    </div>
    {loading && <p role="status" className="text-sm text-slate-500">Loading events…</p>}
    {!loading && !error && !events.length && <p className="rounded-xl border border-dashed bg-slate-50 p-10 text-center text-sm text-slate-600">No published events in this view.</p>}
    {cursor && <Button type="button" variant="outline" disabled={loading} onClick={() => void more()}>Load more events</Button>}
    {selected && <EventDetails key={selected.id} event={selected} close={() => setSelected(null)}/>}
  </div>;
}

function EventDetails({ event, close }: { event: EventRecord; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [album, setAlbum] = useState<MediaAlbumRecord | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  return <dialog ref={dialog} aria-labelledby="event-details-title" onCancel={e => { e.preventDefault(); close(); }}
    className="max-h-[88vh] w-[min(94vw,860px)] overflow-y-auto rounded-2xl border bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-white px-5 py-3">
      {album && <button type="button" className="flex items-center gap-1 text-sm font-semibold text-orange-700" onClick={() => setAlbum(null)}><ArrowLeft size={16}/> Event details</button>}
      <h2 id="event-details-title" className="min-w-0 flex-1 truncate text-lg font-bold">{album?.name ?? event.title}</h2>
      <button type="button" aria-label="Close event details" className="rounded-lg border p-2" onClick={close}><X size={17}/></button>
    </header>
    {album ? <PublishedAlbumItems key={album.id} album={album}/> : <div className="space-y-5 p-5">
      {event.cover && <div className="aspect-[16/7] overflow-hidden rounded-lg"><EventCover event={event} className="h-full w-full"/></div>}
      <div className="space-y-2 text-sm text-slate-600">
        <p className="flex items-center gap-2"><Calendar size={16} className="text-orange-700"/>{eventDateLabel(event)}</p>
        {event.location && <p className="flex items-center gap-2"><MapPin size={16} className="text-orange-700"/>{event.location}</p>}
      </div>
      {event.description && <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{event.description}</p>}
      {event.albums.length > 0 && <section aria-label="Event albums" className="space-y-3 border-t pt-4">
        <h3 className="text-base font-bold">Event albums</h3>
        <div className="grid gap-2 sm:grid-cols-2">{event.albums.map(item => {
          const Icon = item.type === 'video' ? Film : Images;
          return <button key={item.id} type="button" onClick={() => setAlbum(item)} className="flex items-center gap-3 rounded-xl border p-3 text-left hover:bg-orange-50">
            <Icon size={18} className="shrink-0 text-orange-700"/><span className="min-w-0 flex-1 truncate font-semibold">{item.name}</span><span className="shrink-0 text-xs text-slate-500">{item.itemCount} files</span>
          </button>;
        })}</div>
      </section>}
    </div>}
  </dialog>;
}

export function EventsPage({ mode = 'all', year, pageTitle = 'Our Events', subtitle }: { mode?: EventMode; year?: string; pageTitle?: string; subtitle?: string }) {
  const config = sectionService.getPageConfig(Page.EVENTS);
  const { getTxt } = useSiteData();
  if (!config) return null;

  return <PageLayoutRenderer pageConfig={config} renderSection={name => {
    if (name === 'PageBanner') return <PageBanner title={pageTitle} subtitle={subtitle || getTxt('events_subtitle', 'Experience the rhythm of Bengal in Arlington.')} bgImage="/images/prio-bangla-logo-cutout.png" icon={<Calendar size={28}/>}/>;
    if (name === 'EventsList') return <EventsList key={mode + (year ?? '')} mode={mode} year={year}
      title={pageTitle === 'Our Events' ? 'Cultural events and community programs' : pageTitle} description={subtitle}/>;
    return null;
  }}/>;
}
