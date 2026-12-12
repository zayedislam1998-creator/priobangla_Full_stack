import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CalendarDays, Clock, ExternalLink, MapPin, Navigation, QrCode, Ticket, UserCheck } from 'lucide-react';
import type { EventGadgetConfig } from '../../domain/eventGadgets';
import { remainingEventSpots } from '../../domain/eventBookings';
import type { EventRecord } from '../../domain/events';
import { Page } from '../../types';
import { eventRepository } from '../../services/eventRepository';
import { eventGadgetService } from '../../services/eventGadgetService';
import { buildGoogleCalendarUrl, buildGoogleMapsUrl } from '../../services/eventCalendarService';
import { generateQrDataUrl } from '../../services/eventQrService';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { ScrollableTabStrip } from '../ui/ScrollableTabStrip';
import { EventBookingModal } from './EventBookingModal';

function useCountdown(targetIso: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!targetIso) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [targetIso]);

  return useMemo(() => {
    if (!targetIso) return { days: 0, hours: 0, minutes: 0, seconds: 0, expired: true };
    const diff = Math.max(0, new Date(targetIso).getTime() - now);
    const days = Math.floor(diff / 86_400_000);
    const hours = Math.floor((diff % 86_400_000) / 3_600_000);
    const minutes = Math.floor((diff % 3_600_000) / 60_000);
    const seconds = Math.floor((diff % 60_000) / 1000);
    return { days, hours, minutes, seconds, expired: diff === 0 };
  }, [targetIso, now]);
}

function TwoToneEventHeader({ title }: { title: string }) {
  const words = title.trim().split(/\s+/).filter(Boolean);
  const splitIdx = Math.max(1, Math.floor(words.length / 2));
  const firstHalf = words.slice(0, splitIdx).join(' ');
  const secondHalf = words.slice(splitIdx).join(' ');
  return (
    <div className="mb-3 text-center sm:mb-4">
      <h2 className="font-heading text-xl font-black tracking-tight text-slate-900 sm:text-3xl">
        <span>{firstHalf}</span>
        {secondHalf && (
          <>
            {' '}
            <span className="bg-gradient-to-r from-emerald-700 via-orange-600 to-rose-600 bg-clip-text text-transparent">
              {secondHalf}
            </span>
          </>
        )}
      </h2>
      <div className="mx-auto mt-1.5 flex items-center justify-center gap-1">
        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
        <span className="h-0.5 w-16 rounded-full bg-gradient-to-r from-rose-500 via-orange-500 to-emerald-600 sm:w-24" />
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
      </div>
    </div>
  );
}

export const EventShowcaseGadget: React.FC<{
  config?: EventGadgetConfig | null;
  instanceId?: string;
  onNavigate?: (page: Page) => void;
}> = ({ config: propConfig, instanceId, onNavigate }) => {
  const [config, setConfig] = useState<EventGadgetConfig | null>(propConfig ?? null);
  const [allEvents, setAllEvents] = useState<EventRecord[]>([]);
  const [activeTabId, setActiveTabId] = useState<string>('');
  const [bookingOpen, setBookingOpen] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [qrUrl, setQrUrl] = useState('');
  const isMobile = useIsMobileViewport();

  useEffect(() => {
    if (propConfig) {
      setConfig(propConfig);
      return;
    }
    let active = true;
    eventGadgetService.get(instanceId).then(item => {
      if (active) setConfig(item);
    }).catch(() => {});
    return () => { active = false; };
  }, [propConfig, instanceId]);

  const loadEvents = async () => {
    try {
      const all = await eventRepository.list({ mode: 'all', limit: 50 });
      setAllEvents(all.items);
    } catch {
      setAllEvents([]);
    }
  };

  useEffect(() => {
    void loadEvents();
    const onSync = () => void loadEvents();
    window.addEventListener('prio-events-changed', onSync);
    return () => window.removeEventListener('prio-events-changed', onSync);
  }, []);

  const isTabbed = config?.displayMode === 'tabbed';

  const resolvedTabs = useMemo(() => {
    if (!isTabbed) return [];
    const byId = new Map(allEvents.map(e => [e.id, e]));
    const configured = (config?.tabs ?? [])
      .map(t => {
        const ev = byId.get(t.eventId);
        if (!ev) return null;
        return { id: t.id, label: t.tabLabel.trim() || ev.title, event: ev };
      })
      .filter((t): t is { id: string; label: string; event: EventRecord } => Boolean(t));
    if (configured.length > 0) return configured;
    return allEvents.slice(0, 6).map(ev => ({ id: ev.id, label: ev.title, event: ev }));
  }, [isTabbed, config?.tabs, allEvents]);

  useEffect(() => {
    if (!isTabbed || !resolvedTabs.length) return;
    if (!activeTabId || !resolvedTabs.some(t => t.id === activeTabId)) {
      setActiveTabId(resolvedTabs[0].id);
    }
  }, [isTabbed, resolvedTabs, activeTabId]);

  const event = useMemo(() => {
    if (isTabbed) {
      return resolvedTabs.find(t => t.id === activeTabId)?.event ?? resolvedTabs[0]?.event ?? null;
    }
    if (config?.targetEventId) {
      const exact = allEvents.find(item => item.id === config.targetEventId);
      if (exact) return exact;
    }
    return allEvents[0] ?? null;
  }, [isTabbed, resolvedTabs, activeTabId, config?.targetEventId, allEvents]);

  const loadEvent = loadEvents;

  useEffect(() => {
    if (!showQr || !event || typeof window === 'undefined') return;
    const shareUrl = event.qrPublicUrl || `${window.location.origin}/?page=events`;
    generateQrDataUrl(shareUrl, 180).then(setQrUrl).catch(() => {});
  }, [showQr, event]);

  const countdown = useCountdown(event?.startsAt ?? null);

  if (!event) return null;

  const coverUrl = event.cover?.variants.w960?.url ?? event.cover?.variants.w640?.url ?? event.cover?.original.url ?? '';
  const dateFmt = new Intl.DateTimeFormat('en-US', { timeZone: event.timeZone, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(event.startsAt));
  const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: event.timeZone, hour: 'numeric', minute: '2-digit' }).format(new Date(event.startsAt));
  const locationText = event.venueName || event.location || 'Venue TBA';
  const directionsQuery = event.venueAddress || event.location || event.venueName || '';
  const remaining = remainingEventSpots({
    totalCapacity: event.totalCapacity ?? null,
    reservedTotal: event.reservedTotal ?? 0,
    tiers: event.ticketTiers,
  });
  const canBook = Boolean(event.bookingMode && event.bookingMode !== 'DISABLED' && !countdown.expired);
  const isTheme2 = config?.designStyle === 'cinema-banner-ticket-bar';

  const tabHeaderBar = isTabbed && resolvedTabs.length > 0 ? (
    <div className="public-page-inset mx-auto max-w-7xl px-3 pt-4 pb-1 sm:px-6 sm:pt-6 sm:pb-2">
      {config?.sectionTitle && <TwoToneEventHeader title={config.sectionTitle} />}
      <div className="flex justify-center">
        <ScrollableTabStrip
          activeKey={activeTabId}
          ariaLabel="Event tabs"
          desktopAlign="center"
          fadeTone="white"
          surfaceClassName="inline-flex max-w-full rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.06)]"
          trackClassName="gap-1.5"
        >
          {resolvedTabs.map(tab => {
            const active = tab.id === activeTabId;
            return (
              <button
                key={tab.id}
                type="button"
                data-tab-active={active ? 'true' : undefined}
                onClick={() => setActiveTabId(tab.id)}
                className={`shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-black transition sm:px-4 sm:text-[13px] ${
                  active
                    ? 'bg-gradient-to-r from-emerald-700 via-orange-600 to-rose-600 text-white shadow-[0_6px_16px_rgba(234,88,12,0.28)]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </ScrollableTabStrip>
      </div>
    </div>
  ) : null;

  if (isMobile) {
    return (
      <>
        {tabHeaderBar}
        <div className="public-page-inset w-full px-3 py-6">
        <div
          className={`relative rounded-2xl border p-3 shadow-xl ${
            isTheme2
              ? 'border-slate-800 bg-slate-950 text-white'
              : 'border-slate-200/90 bg-white text-slate-900'
          }`}
        >
          {isTheme2 && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
              {coverUrl && (
                <img src={coverUrl} alt="" aria-hidden="true" className="h-full w-full scale-110 object-cover opacity-20 blur-2xl" />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-900/90 to-slate-950/95" />
            </div>
          )}

          {/* Dedicated 2-Column Mobile App Layout: Overhanging Left Poster + Right Hierarchy */}
          <div className="relative grid grid-cols-[46%_minmax(0,1fr)] items-center gap-3">
            {/* Left Half: Large Overhanging 3D Poster */}
            {coverUrl && (
              <div className={`relative z-10 -my-5 overflow-hidden rounded-2xl border-2 ${
                isTheme2
                  ? 'border-white/25 bg-slate-900 shadow-[0_20px_40px_rgba(0,0,0,0.65)]'
                  : 'border-white bg-slate-50 shadow-[0_16px_32px_rgba(15,23,42,0.22)]'
              }`}>
                <img
                  src={coverUrl}
                  alt={event.title}
                  className="aspect-[3/4] min-h-[240px] w-full object-cover"
                />
              </div>
            )}

            {/* Right Half: Headline -> Colorful Countdown -> Larger Date/Time/Venue -> CTA */}
            <div className={`flex min-w-0 flex-col justify-between gap-2.5 py-0.5 ${!coverUrl ? 'col-span-2' : ''}`}>
              {/* 1. Prominent Headline at top + subtle spots pill */}
              <div>
                <h2 className={`font-heading text-[16px] font-black leading-snug tracking-tight line-clamp-2 ${isTheme2 ? 'text-white' : 'text-slate-900'}`}>
                  {event.title}
                </h2>
                {(config?.showRemainingCount ?? true) && remaining !== null && (
                  <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black ${
                    isTheme2 ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30' : 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  }`}>
                    <Ticket size={9} /> {remaining} spots left
                  </span>
                )}
              </div>

              {/* 2. Colorful Countdown right below Headline */}
              {(config?.showCountdown ?? true) && (
                <div className="grid grid-cols-4 gap-1 text-center">
                  {[
                    { label: 'DAY', value: countdown.days, accent: isTheme2 ? 'from-orange-500/25 to-rose-500/20 border-orange-400/40 text-orange-200' : 'from-orange-50 to-amber-50 border-orange-200 text-orange-700' },
                    { label: 'HRS', value: countdown.hours, accent: isTheme2 ? 'from-rose-500/25 to-fuchsia-500/20 border-rose-400/40 text-rose-200' : 'from-rose-50 to-pink-50 border-rose-200 text-rose-700' },
                    { label: 'MIN', value: countdown.minutes, accent: isTheme2 ? 'from-fuchsia-500/25 to-purple-500/20 border-fuchsia-400/40 text-fuchsia-200' : 'from-fuchsia-50 to-purple-50 border-fuchsia-200 text-fuchsia-700' },
                    { label: 'SEC', value: countdown.seconds, accent: isTheme2 ? 'from-indigo-500/25 to-cyan-500/20 border-indigo-400/40 text-cyan-200' : 'from-indigo-50 to-blue-50 border-indigo-200 text-indigo-700' },
                  ].map(box => (
                    <div
                      key={box.label}
                      className={`rounded-xl border bg-gradient-to-b py-1.5 shadow-sm ${box.accent}`}
                    >
                      <div className={`font-heading text-[13px] font-black leading-none ${isTheme2 ? 'text-white' : 'text-slate-900'}`}>
                        {String(box.value).padStart(2, '0')}
                      </div>
                      <div className="mt-0.5 text-[7px] font-black tracking-wider opacity-80">{box.label}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* 3. Larger, clearer Date, Time & Venue */}
              <div className="space-y-1">
                <p className={`flex items-center gap-1.5 text-[11px] font-bold ${isTheme2 ? 'text-slate-100' : 'text-slate-800'}`}>
                  <Calendar size={12} className="shrink-0 text-orange-400" />
                  <span className="truncate">{dateFmt}</span>
                </p>
                <p className={`flex items-center gap-1.5 text-[11px] font-bold ${isTheme2 ? 'text-slate-200' : 'text-slate-700'}`}>
                  <Clock size={12} className="shrink-0 text-rose-400" />
                  <span className="truncate">{timeFmt}</span>
                </p>
                <p className={`flex items-center gap-1.5 text-[11px] font-bold ${isTheme2 ? 'text-slate-200' : 'text-slate-700'}`}>
                  <MapPin size={12} className="shrink-0 text-emerald-400" />
                  <span className="truncate">{locationText}</span>
                </p>
              </div>

              {/* 4. Polished Booking CTA + Quick Links */}
              <div className="space-y-1.5 pt-0.5">
                {canBook ? (
                  <button
                    type="button"
                    onClick={() => setBookingOpen(true)}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-black text-white transition active:scale-[0.98] ${
                      isTheme2
                        ? 'bg-gradient-to-r from-orange-500 via-rose-500 to-fuchsia-600 shadow-[0_10px_24px_rgba(244,63,94,0.4)]'
                        : 'bg-gradient-to-r from-rose-500 via-fuchsia-600 to-indigo-600 shadow-[0_10px_22px_rgba(225,29,72,0.3)]'
                    }`}
                  >
                    <Ticket size={13} /> {config?.ctaLabel || 'Reserve Your Spot'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate?.(Page.EVENTS)}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-full py-2.5 text-xs font-black ${
                      isTheme2 ? 'bg-white text-slate-900' : 'bg-slate-900 text-white'
                    }`}
                  >
                    View Details
                  </button>
                )}

                <div className={`flex items-center justify-between gap-1 px-0.5 text-[9.5px] font-bold ${
                  isTheme2 ? 'text-slate-300' : 'text-slate-600'
                }`}>
                  {(config?.showDirections ?? true) && directionsQuery && (
                    <a href={buildGoogleMapsUrl(directionsQuery)} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">
                      Map
                    </a>
                  )}
                  {(config?.showAddToCalendar ?? true) && (
                    <>
                      <a href={buildGoogleCalendarUrl(event)} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">
                        Google Cal
                      </a>
                      <a href={`/api/events/${event.id}/calendar.ics`} className="truncate hover:underline">
                        .ICS
                      </a>
                    </>
                  )}
                  {(config?.showQrButton ?? true) && (
                    <button type="button" onClick={() => setShowQr(v => !v)} className="inline-flex items-center gap-0.5 hover:underline">
                      <QrCode size={10} /> QR
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {showQr && qrUrl && (
            <div className="relative z-20 mt-4 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 text-slate-800 shadow-md">
              <img src={qrUrl} alt="Event QR Code" className="h-12 w-12 rounded" />
              <span className="text-[10px] font-semibold">Scan to open &amp; share this event</span>
            </div>
          )}
        </div>

        {bookingOpen && (
          <EventBookingModal
            event={event}
            onClose={() => setBookingOpen(false)}
            onBooked={() => void loadEvent()}
          />
        )}
      </div>
      </>
    );
  }

  if (isTheme2) {
    return (
      <>
        {tabHeaderBar}
        <div className="public-page-inset w-full py-8 md:py-14">
        <div className="relative mx-auto max-w-7xl rounded-3xl border border-slate-800/80 bg-slate-950 text-white shadow-[0_28px_70px_rgba(15,23,42,0.32)]">
          {/* Clipped Ambient Blurred Backdrop */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
            {coverUrl && (
              <img
                src={coverUrl}
                alt=""
                aria-hidden="true"
                className="h-full w-full scale-110 object-cover opacity-25 blur-2xl"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-900/85 to-indigo-950/85" />
          </div>

          <div className="relative grid items-center gap-6 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-10">
            {/* Left: Large Overhanging 3D Poster (extends above & below card) + Event Overview */}
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              {coverUrl && (
                <div className="group relative z-10 w-full shrink-0 [perspective:1200px] sm:w-64 md:-my-12 md:w-80 lg:w-[340px]">
                  <div className="overflow-hidden rounded-2xl border-2 border-white/25 bg-slate-900 shadow-[0_28px_65px_rgba(0,0,0,0.65)] ring-1 ring-white/15 transition-transform duration-300 group-hover:[transform:rotateY(-4deg)_translateY(-3px)]">
                    <img src={coverUrl} alt={event.title} className="aspect-[3/4] w-full object-cover" />
                  </div>
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h2 className="font-heading text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl lg:text-[2rem] line-clamp-2">
                  {event.title}
                </h2>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-400/30 bg-orange-500/20 px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-orange-300">
                    <CalendarDays size={13} /> {config?.badgeText || 'UPCOMING EVENT'}
                  </span>
                  {(config?.showRemainingCount ?? true) && remaining !== null && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-black text-emerald-300">
                      <Ticket size={12} /> {remaining} spots left
                    </span>
                  )}
                </div>
                {event.description && (
                  <p className="mt-3 text-xs leading-relaxed text-slate-300 sm:text-sm line-clamp-4">
                    {event.description}
                  </p>
                )}
                {(config?.showHostedBy ?? true) && event.hostedBy && (
                  <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <UserCheck size={14} className="text-orange-400" /> Hosted by <span className="font-bold text-white">{event.hostedBy}</span>
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate(Page.EVENTS)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-[11px] font-black text-white backdrop-blur-sm transition hover:bg-white/20"
                    >
                      All Events <ExternalLink size={12} />
                    </button>
                  )}
                  {(config?.showQrButton ?? true) && (
                    <button
                      type="button"
                      onClick={() => setShowQr(v => !v)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 text-[11px] font-black text-white backdrop-blur-sm transition hover:bg-white/20"
                    >
                      <QrCode size={12} /> Event QR
                    </button>
                  )}
                </div>

                {showQr && qrUrl && (
                  <div className="mt-3 inline-flex items-center gap-3 rounded-xl border border-white/20 bg-white/95 p-2.5 text-slate-800 shadow-lg">
                    <img src={qrUrl} alt="Event QR Code" className="h-16 w-16 rounded" />
                    <span className="text-[11px] font-semibold">Scan to open &amp; share this event</span>
                  </div>
                )}
              </div>
            </div>

            {/* Right: 3D Glass Ticket & Countdown Dock */}
            <div className="rounded-2xl border border-white/15 bg-white/10 p-4 shadow-[0_20px_50px_rgba(0,0,0,0.4)] backdrop-blur-xl sm:p-5">
              {(config?.showCountdown ?? true) && (
                <div className="mb-3.5">
                  <p className="text-[10px] font-black uppercase tracking-[0.14em] text-orange-300">Starts In</p>
                  <div className="mt-1.5 grid grid-cols-4 gap-1.5 text-center">
                    {[
                      { label: 'DAY', value: countdown.days, accent: 'from-orange-500/25 to-rose-500/20 border-orange-400/40 text-orange-200' },
                      { label: 'HRS', value: countdown.hours, accent: 'from-rose-500/25 to-fuchsia-500/20 border-rose-400/40 text-rose-200' },
                      { label: 'MIN', value: countdown.minutes, accent: 'from-fuchsia-500/25 to-purple-500/20 border-fuchsia-400/40 text-fuchsia-200' },
                      { label: 'SEC', value: countdown.seconds, accent: 'from-indigo-500/25 to-cyan-500/20 border-indigo-400/40 text-cyan-200' },
                    ].map(box => (
                      <div key={box.label} className={`rounded-xl border bg-gradient-to-b py-1.5 ${box.accent}`}>
                        <div className="font-heading text-base font-black text-white">{String(box.value).padStart(2, '0')}</div>
                        <div className="text-[9px] font-bold tracking-wider opacity-80">{box.label}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-2 border-t border-white/15 pt-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <Calendar size={14} className="mt-0.5 shrink-0 text-orange-400" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Date &amp; Time</p>
                    <p className="truncate font-semibold text-white">{dateFmt} · {timeFmt}</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin size={14} className="mt-0.5 shrink-0 text-orange-400" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Location</p>
                    <p className="truncate font-semibold text-white">{locationText}</p>
                    {(config?.showDirections ?? true) && directionsQuery && (
                      <a
                        href={buildGoogleMapsUrl(directionsQuery)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-white/25"
                      >
                        <Navigation size={10} /> Get directions
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                {canBook ? (
                  <button
                    type="button"
                    onClick={() => setBookingOpen(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-orange-500 via-rose-500 to-fuchsia-600 px-4 py-2.5 text-xs font-black text-white shadow-[0_10px_25px_rgba(249,115,22,0.35)] transition hover:-translate-y-0.5"
                  >
                    <Ticket size={14} /> {config?.ctaLabel || 'Reserve Your Spot'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate?.(Page.EVENTS)}
                    className="flex w-full items-center justify-center gap-2 rounded-full bg-white px-4 py-2.5 text-xs font-black text-slate-900 transition hover:bg-slate-100"
                  >
                    View Event Details
                  </button>
                )}
              </div>

              {(config?.showAddToCalendar ?? true) && (
                <div className="mt-3 grid grid-cols-2 gap-1.5 border-t border-white/15 pt-2.5">
                  <a
                    href={buildGoogleCalendarUrl(event)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center rounded-lg border border-white/15 bg-white/5 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/15"
                  >
                    Google Cal
                  </a>
                  <a
                    href={`/api/events/${event.id}/calendar.ics`}
                    className="flex items-center justify-center rounded-lg border border-white/15 bg-white/5 py-1 text-[10px] font-bold text-slate-200 hover:bg-white/15"
                  >
                    Apple / Outlook
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>

        {bookingOpen && (
          <EventBookingModal
            event={event}
            onClose={() => setBookingOpen(false)}
            onBooked={() => void loadEvent()}
          />
        )}
      </div>
      </>
    );
  }

  return (
    <>
      {tabHeaderBar}
      <div className="public-page-inset w-full border-y border-slate-200/80 bg-gradient-to-b from-white via-slate-50/40 to-white py-6 md:py-12">
      <div className="mx-auto grid max-w-7xl items-center gap-5 sm:gap-6 rounded-2xl sm:rounded-[1.75rem] border border-slate-200/90 bg-gradient-to-br from-white via-slate-50/80 to-orange-50/30 px-4 py-5 shadow-[0_18px_45px_rgba(15,23,42,0.08)] sm:px-8 sm:py-6 md:grid-cols-[minmax(0,1fr)_350px] md:gap-8">
        {/* Left Side: Uncropped 3D Framed Poster + Event Details */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          {coverUrl && (
            <div className="group relative z-10 w-full shrink-0 [perspective:1000px] sm:w-56 md:-my-8 md:w-64 lg:w-72">
              <div className="overflow-hidden rounded-2xl border-2 border-white bg-white shadow-[0_20px_42px_rgba(15,23,42,0.2)] ring-1 ring-slate-200/80 transition-transform duration-300 group-hover:[transform:rotateY(-4deg)_translateY(-2px)]">
                <img
                  src={coverUrl}
                  alt={event.title}
                  className="aspect-[3/4] w-full object-cover"
                />
              </div>
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/20 bg-orange-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.13em] text-orange-700">
                <CalendarDays size={13} /> {config?.badgeText || 'UPCOMING EVENT'}
              </span>
              {(config?.showRemainingCount ?? true) && remaining !== null && (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-black text-emerald-800">
                  <Ticket size={12} /> {remaining} spots left
                </span>
              )}
            </div>

            <h2 className="mt-2.5 font-heading text-xl font-black leading-tight text-slate-900 sm:text-2xl line-clamp-2">
              {event.title}
            </h2>
            {event.description && (
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm line-clamp-2">
                {event.description}
              </p>
            )}
            {(config?.showHostedBy ?? true) && event.hostedBy && (
              <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <UserCheck size={14} className="text-indigo-600" /> Hosted by <span className="font-bold text-slate-900">{event.hostedBy}</span>
              </p>
            )}

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate(Page.EVENTS)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[11px] font-black text-slate-700 shadow-sm transition hover:border-orange-300 hover:text-orange-700"
                >
                  All Events <ExternalLink size={12} />
                </button>
              )}
              {(config?.showQrButton ?? true) && (
                <button
                  type="button"
                  onClick={() => setShowQr(v => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[11px] font-black text-slate-700 shadow-sm transition hover:border-indigo-300 hover:text-indigo-700"
                >
                  <QrCode size={12} /> Event QR
                </button>
              )}
            </div>

            {showQr && qrUrl && (
              <div className="mt-3 inline-flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
                <img src={qrUrl} alt="Event QR Code" className="h-16 w-16 rounded" />
                <span className="text-[11px] font-medium text-slate-600">Scan to open &amp; share this event</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Side: 3D Floating Overhanging Booking Card (Facebook-style md:-my-10 overhang) */}
        <div className="w-full rounded-2xl border border-white bg-white/95 p-4 shadow-[0_24px_55px_rgba(15,23,42,0.18),0_4px_12px_rgba(234,88,12,0.08)] ring-1 ring-slate-200/80 backdrop-blur-md md:-my-10 md:mr-1">
          {(config?.showCountdown ?? true) && (
            <div className="mb-3">
              <p className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500">Starts In</p>
              <div className="mt-1.5 grid grid-cols-4 gap-1.5 text-center">
                {[
                  { label: 'DAY', value: countdown.days },
                  { label: 'HRS', value: countdown.hours },
                  { label: 'MIN', value: countdown.minutes },
                  { label: 'SEC', value: countdown.seconds },
                ].map(box => (
                  <div key={box.label} className="rounded-xl bg-slate-50 py-1.5 ring-1 ring-slate-200/70">
                    <div className="font-heading text-base font-black text-slate-900">{String(box.value).padStart(2, '0')}</div>
                    <div className="text-[9px] font-bold tracking-wider text-slate-500">{box.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 border-t border-slate-100 pt-2.5 text-xs">
            <div className="flex items-start gap-2.5">
              <Calendar size={14} className="mt-0.5 shrink-0 text-indigo-600" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Date</p>
                <p className="truncate font-semibold text-slate-800">{dateFmt}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Clock size={14} className="mt-0.5 shrink-0 text-indigo-600" />
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Time</p>
                <p className="truncate font-semibold text-slate-800">{timeFmt} ({event.timeZone})</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin size={14} className="mt-0.5 shrink-0 text-indigo-600" />
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Location</p>
                <p className="truncate font-semibold text-slate-800">{locationText}</p>
                {(config?.showDirections ?? true) && directionsQuery && (
                  <a
                    href={buildGoogleMapsUrl(directionsQuery)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[10px] font-bold text-white hover:bg-slate-800"
                  >
                    <Navigation size={10} /> Get directions
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="mt-3.5">
            {canBook ? (
              <button
                type="button"
                onClick={() => setBookingOpen(true)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-rose-500 via-fuchsia-600 to-indigo-600 px-4 py-2.5 text-xs font-black text-white shadow-[0_8px_20px_rgba(225,29,72,0.28)] transition hover:-translate-y-0.5"
              >
                <Ticket size={14} /> {config?.ctaLabel || 'Reserve Your Spot'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate?.(Page.EVENTS)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-black text-white transition hover:bg-slate-800"
              >
                View Event Details
              </button>
            )}
          </div>

          {(config?.showAddToCalendar ?? true) && (
            <div className="mt-3 border-t border-slate-100 pt-2.5">
              <p className="text-[9px] font-black uppercase tracking-widest text-slate-400">Add to Calendar</p>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <a
                  href={buildGoogleCalendarUrl(event)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  Google
                </a>
                <a
                  href={`/api/events/${event.id}/calendar.ics`}
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-200 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  Apple / Outlook
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      {bookingOpen && (
        <EventBookingModal
          event={event}
          onClose={() => setBookingOpen(false)}
          onBooked={() => void loadEvent()}
        />
      )}
    </div>
    </>
  );
};

export const HomeEventShowcase: React.FC<{
  config?: EventGadgetConfig | null;
  instanceId?: string;
  onNavigate?: (page: Page) => void;
}> = props => <EventShowcaseGadget {...props} />;
