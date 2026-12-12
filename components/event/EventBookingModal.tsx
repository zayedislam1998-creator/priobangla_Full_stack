import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, CheckCircle2, MapPin, Minus, Plus, QrCode, Ticket, X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import type { EventRecord } from '../../domain/events';
import type { EventBookingRecord, EventTicketTierRecord, EventVenueMapRecord, EventVenueUnitRecord } from '../../domain/eventBookings';
import { buildGoogleCalendarUrl } from '../../services/eventCalendarService';
import { generateQrDataUrl } from '../../services/eventQrService';
import { getUsCitiesByState, getUsStates, lookupUsZip } from '../../services/usGeoService';

interface AvailabilityPayload {
  eventId: string;
  bookingMode: string;
  totalCapacity: number | null;
  reservedTotal: number;
  requireApproval: boolean;
  isPaid: boolean;
  currency: string;
  showRemainingCount: boolean;
  tiers: EventTicketTierRecord[];
  venueMap: EventVenueMapRecord | null;
}

export const EventBookingModal: React.FC<{
  event: EventRecord;
  onClose: () => void;
  onBooked?: () => void;
}> = ({ event, onClose, onBooked }) => {
  const [loading, setLoading] = useState(true);
  const [avail, setAvail] = useState<AvailabilityPayload | null>(null);
  const [error, setError] = useState('');
  const [tierQuantities, setTierQuantities] = useState<Record<string, number>>({});
  const [selectedUnitIds, setSelectedUnitIds] = useState<string[]>([]);
  const [holdSessionId] = useState(() => 'sess-' + crypto.randomUUID());
  const [heldUntil, setHeldUntil] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => 'book-' + crypto.randomUUID());

  // Attendee & US Geo form
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [stateCode, setStateCode] = useState('');
  const [stateName, setStateName] = useState('');
  const [city, setCity] = useState('');
  const [notes, setNotes] = useState('');
  const [zipLoading, setZipLoading] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{ booking: EventBookingRecord; lookupToken: string } | null>(null);
  const [passQrs, setPassQrs] = useState<Record<string, string>>({});

  const usStates = useMemo(() => getUsStates(), []);
  const usCities = useMemo(() => getUsCitiesByState(stateCode), [stateCode]);

  const loadAvailability = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/events/${event.id}/availability`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to load ticket availability.');
      setAvail(data);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAvailability();
  }, [event.id]);

  // Auto-lookup US ZIP code
  useEffect(() => {
    const clean = zipCode.trim();
    if (!/^\d{5}$/.test(clean)) return;
    const abort = new AbortController();
    setZipLoading(true);
    lookupUsZip(clean, abort.signal)
      .then(result => {
        if (!result || abort.signal.aborted) return;
        setStateCode(result.stateCode);
        setStateName(result.stateName);
        setCity(result.city);
      })
      .catch(() => {})
      .finally(() => {
        if (!abort.signal.aborted) setZipLoading(false);
      });
    return () => abort.abort();
  }, [zipCode]);

  // Generate QR images for confirmed passes
  useEffect(() => {
    if (!confirmation?.booking.passes?.length) return;
    let active = true;
    Promise.all(
      confirmation.booking.passes
        .filter(p => p.qrToken)
        .map(async p => [p.id, await generateQrDataUrl(p.qrToken!, 160)] as const),
    ).then(entries => {
      if (active) setPassQrs(Object.fromEntries(entries));
    });
    return () => { active = false; };
  }, [confirmation]);

  const toggleUnit = async (unit: EventVenueUnitRecord) => {
    if (unit.status !== 'AVAILABLE' && !selectedUnitIds.includes(unit.id)) return;
    const next = selectedUnitIds.includes(unit.id)
      ? selectedUnitIds.filter(id => id !== unit.id)
      : [...selectedUnitIds, unit.id];
    setSelectedUnitIds(next);
    if (next.length > 0) {
      try {
        const res = await fetch(`/api/events/${event.id}/holds`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ holdSessionId, venueUnitIds: next }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? 'Selected spot is no longer available.');
          await loadAvailability();
          return;
        }
        setHeldUntil(data.heldUntil ?? null);
      } catch {
        // Ignore transient hold error; final checkout validates atomically
      }
    }
  };

  const totalSelectedCount = useMemo(() => {
    const generalCount = Object.values(tierQuantities).reduce((s, q) => s + q, 0);
    return generalCount + selectedUnitIds.length;
  }, [tierQuantities, selectedUnitIds]);

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (totalSelectedCount === 0) {
      setError('Please select at least one ticket or seat/stall.');
      return;
    }
    setSubmitting(true);
    try {
      const generalItems = Object.entries(tierQuantities)
        .filter(([, qty]) => qty > 0)
        .map(([tierId, quantity]) => ({ tierId, quantity }));
      const res = await fetch(`/api/events/${event.id}/bookings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          holdSessionId,
          fullName,
          email,
          phone,
          addressLine,
          zipCode,
          city,
          stateCode,
          stateName: stateName || stateCode,
          notes,
          generalItems,
          venueUnitIds: selectedUnitIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Unable to complete booking.');
      setConfirmation({ booking: data.booking, lookupToken: data.lookupToken });
      onBooked?.();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const tierMap = useMemo(() => new Map((avail?.tiers ?? []).map(t => [t.id, t])), [avail?.tiers]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-5" role="dialog" aria-modal="true" aria-label={`Book ${event.title}`}>
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-black uppercase tracking-[0.14em] text-orange-600">Event Reservation</p>
            <h3 className="truncate font-heading text-lg font-black text-slate-900 sm:text-xl">{event.title}</h3>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900" aria-label="Close booking dialog">
            <X size={20} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              {error}
            </div>
          )}

          {confirmation ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 size={30} />
              </div>
              <div>
                <p className="text-xs font-black uppercase tracking-widest text-emerald-700">
                  {confirmation.booking.bookingStatus === 'CONFIRMED' ? 'Reservation Confirmed' : 'Submitted for Admin Approval'}
                </p>
                <h4 className="mt-1 font-heading text-2xl font-black text-slate-900">
                  Booking Code: {confirmation.booking.bookingCode}
                </h4>
                <p className="mt-1 text-sm text-slate-600">
                  {confirmation.booking.bookingStatus === 'CONFIRMED'
                    ? 'Your passes are issued below. Save or screenshot your QR code(s) for entry.'
                    : 'Your reservation is holding your spot(s) and has been submitted to the Prio Bangla team for approval.'}
                </p>
              </div>

              {confirmation.booking.bookingStatus === 'CONFIRMED' && confirmation.booking.passes.length > 0 && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {confirmation.booking.passes.map(pass => (
                    <div key={pass.id} className="flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50 p-4">
                      {passQrs[pass.id] ? (
                        <img src={passQrs[pass.id]} alt={`QR ${pass.passCode}`} className="h-32 w-32 rounded-lg bg-white p-1.5 shadow-sm" />
                      ) : (
                        <div className="flex h-32 w-32 items-center justify-center rounded-lg bg-white text-slate-400">
                          <QrCode size={40} />
                        </div>
                      )}
                      <p className="mt-2 font-mono text-xs font-bold text-slate-900">{pass.passCode}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <a
                  href={buildGoogleCalendarUrl(event)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Calendar size={14} /> Google Calendar
                </a>
                <a
                  href={`/api/events/${event.id}/calendar.ics`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <Calendar size={14} /> Apple / Outlook (.ics)
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-bold text-white hover:bg-slate-800"
                >
                  Done
                </button>
              </div>
            </div>
          ) : loading ? (
            <p className="py-12 text-center text-sm font-medium text-slate-500">Loading live ticket &amp; stall availability…</p>
          ) : avail ? (
            <form onSubmit={submitBooking} className="space-y-6">
              {/* Step 1A: General Ticket Tiers */}
              {(avail.bookingMode === 'GENERAL_TICKETS' || avail.bookingMode === 'HYBRID') && avail.tiers.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-800">
                    <Ticket size={16} className="text-orange-600" /> Select Tickets / Passes
                  </h4>
                  <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50/40">
                    {avail.tiers.map(tier => {
                      const qty = tierQuantities[tier.id] ?? 0;
                      const maxAllowed = Math.min(tier.maxPerOrder, tier.remaining);
                      return (
                        <div key={tier.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              {tier.colorHex && <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: tier.colorHex }} />}
                              <p className="text-sm font-bold text-slate-900">{tier.name}</p>
                              <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                                {tier.remaining} left
                              </span>
                            </div>
                            {tier.description && <p className="mt-0.5 text-xs text-slate-500">{tier.description}</p>}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={qty <= 0}
                              onClick={() => setTierQuantities(c => ({ ...c, [tier.id]: Math.max(0, (c[tier.id] ?? 0) - 1) }))}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 disabled:opacity-40"
                              aria-label={`Decrease ${tier.name}`}
                            >
                              <Minus size={14} />
                            </button>
                            <span className="w-7 text-center text-sm font-black text-slate-900">{qty}</span>
                            <button
                              type="button"
                              disabled={qty >= maxAllowed}
                              onClick={() => setTierQuantities(c => ({ ...c, [tier.id]: Math.min(maxAllowed, (c[tier.id] ?? 0) + 1) }))}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 disabled:opacity-40"
                              aria-label={`Increase ${tier.name}`}
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Step 1B: Interactive Seat / Stall Map */}
              {(avail.bookingMode === 'SEAT_STALL_MAP' || avail.bookingMode === 'HYBRID') && avail.venueMap && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-slate-800">
                      <MapPin size={16} className="text-orange-600" /> {avail.venueMap.name} (Select Seats / Stalls)
                    </h4>
                    {heldUntil && selectedUnitIds.length > 0 && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        Held {selectedUnitIds.length} spot(s) for 10 min
                      </span>
                    )}
                  </div>
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100/80">
                    <TransformWrapper initialScale={1} minScale={0.6} maxScale={2.5}>
                      {({ zoomIn, zoomOut, resetTransform }) => (
                        <>
                          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2 text-[11px] font-semibold text-slate-600">
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-emerald-500" /> Available</span>
                              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-orange-500" /> Selected</span>
                              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded bg-slate-400" /> Booked/Blocked</span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button type="button" onClick={() => zoomIn()} className="rounded p-1 hover:bg-slate-100" aria-label="Zoom in"><ZoomIn size={14} /></button>
                              <button type="button" onClick={() => zoomOut()} className="rounded p-1 hover:bg-slate-100" aria-label="Zoom out"><ZoomOut size={14} /></button>
                              <button type="button" onClick={() => resetTransform()} className="rounded p-1 hover:bg-slate-100" aria-label="Reset zoom"><RotateCcw size={14} /></button>
                            </div>
                          </div>
                          <TransformComponent wrapperClass="!w-full !max-h-72" contentClass="p-4">
                            <div
                              className="grid gap-1.5"
                              style={{
                                gridTemplateColumns: `repeat(${avail.venueMap!.columns}, minmax(44px, 1fr))`,
                              }}
                            >
                              {avail.venueMap!.units.map(unit => {
                                const isSelected = selectedUnitIds.includes(unit.id);
                                const isAvailable = unit.status === 'AVAILABLE' || isSelected;
                                const tier = unit.tierId ? tierMap.get(unit.tierId) : undefined;
                                return (
                                  <button
                                    key={unit.id}
                                    type="button"
                                    disabled={!isAvailable}
                                    onClick={() => void toggleUnit(unit)}
                                    title={`${unit.label}${tier ? ` (${tier.name})` : ''} — ${unit.status}`}
                                    style={{
                                      gridColumn: `${unit.posX + 1} / span ${unit.width}`,
                                      gridRow: `${unit.posY + 1} / span ${unit.height}`,
                                      borderColor: isSelected ? '#ea580c' : (tier?.colorHex ?? undefined),
                                    }}
                                    className={`flex min-h-[40px] flex-col items-center justify-center rounded-lg border text-[10px] font-bold transition ${
                                      isSelected
                                        ? 'bg-orange-500 text-white shadow-md ring-2 ring-orange-300'
                                        : unit.status === 'AVAILABLE'
                                          ? 'bg-white text-slate-800 hover:border-emerald-500 hover:bg-emerald-50'
                                          : 'cursor-not-allowed bg-slate-300/80 text-slate-500'
                                    }`}
                                  >
                                    <span>{unit.code}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </TransformComponent>
                        </>
                      )}
                    </TransformWrapper>
                  </div>
                </div>
              )}

              {/* Step 2: Attendee & US Address Fields */}
              <div className="space-y-3">
                <h4 className="text-sm font-black uppercase tracking-wider text-slate-800">Attendee &amp; US Location Details</h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-bold text-slate-700">
                    Full Name *
                    <input required maxLength={160} value={fullName} onChange={e => setFullName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal focus:border-orange-500 focus:outline-none" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Phone Number *
                    <input required type="tel" maxLength={40} value={phone} onChange={e => setPhone(e.target.value)} placeholder="(571) 000-0000" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal focus:border-orange-500 focus:outline-none" />
                  </label>
                  <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                    Email Address *
                    <input required type="email" maxLength={180} value={email} onChange={e => setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal focus:border-orange-500 focus:outline-none" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    US ZIP Code * {zipLoading && <span className="text-[10px] text-orange-600">(Looking up…)</span>}
                    <input required pattern="\d{5}(-\d{4})?" maxLength={10} value={zipCode} onChange={e => setZipCode(e.target.value)} placeholder="22204" className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal focus:border-orange-500 focus:outline-none" />
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    US State *
                    <select
                      required
                      value={stateCode}
                      onChange={e => {
                        const code = e.target.value;
                        const found = usStates.find(s => s.code === code);
                        setStateCode(code);
                        setStateName(found?.name ?? code);
                        setCity('');
                      }}
                      className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-normal focus:border-orange-500 focus:outline-none"
                    >
                      <option value="">Select US State…</option>
                      {usStates.map(s => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    City *
                    <input
                      required
                      list="us-city-options"
                      maxLength={120}
                      value={city}
                      onChange={e => setCity(e.target.value)}
                      placeholder="Arlington"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal focus:border-orange-500 focus:outline-none"
                    />
                    <datalist id="us-city-options">
                      {usCities.map(c => <option key={c} value={c} />)}
                    </datalist>
                  </label>
                  <label className="text-xs font-bold text-slate-700">
                    Street Address (Optional)
                    <input maxLength={255} value={addressLine} onChange={e => setAddressLine(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal focus:border-orange-500 focus:outline-none" />
                  </label>
                  <label className="text-xs font-bold text-slate-700 sm:col-span-2">
                    Notes / Stall Name (Optional)
                    <textarea rows={2} maxLength={1000} value={notes} onChange={e => setNotes(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-normal focus:border-orange-500 focus:outline-none" />
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-slate-600">
                  Selected: <span className="font-black text-slate-900">{totalSelectedCount}</span> spot(s)
                  {avail.requireApproval && ' · Admin approval required'}
                </p>
                <button
                  type="submit"
                  disabled={submitting || totalSelectedCount === 0}
                  className="inline-flex items-center justify-center rounded-full bg-gradient-to-r from-rose-500 via-fuchsia-600 to-indigo-600 px-6 py-2.5 text-sm font-black text-white shadow-lg transition hover:opacity-95 disabled:opacity-50"
                >
                  {submitting ? 'Submitting…' : 'Confirm Reservation'}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
};
