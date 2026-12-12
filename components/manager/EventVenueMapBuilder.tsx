import React, { useEffect, useState } from 'react';
import { Grid, LayoutTemplate, Plus, Save, Trash2 } from 'lucide-react';
import type { EventTicketTierRecord, EventVenueMapType, EventVenueUnitRecord, EventVenueUnitType } from '../../domain/eventBookings';
import { libraryButton, libraryInput, libraryPrimary } from '../ui/MediaPicker';

interface EditableUnit {
  id?: string;
  tierId: string | null;
  code: string;
  label: string;
  unitType: EventVenueUnitType;
  posX: number;
  posY: number;
  width: number;
  height: number;
  status: 'AVAILABLE' | 'HELD' | 'BOOKED' | 'BLOCKED';
}

export const EventVenueMapBuilder: React.FC<{
  eventId: string;
  tiers: EventTicketTierRecord[];
  notify: (message: string, type?: 'success' | 'info' | 'error') => void;
}> = ({ eventId, tiers, notify }) => {
  const [name, setName] = useState('Main Fair / Venue Map');
  const [mapType, setMapType] = useState<EventVenueMapType>('STALL_GRID');
  const [columns, setColumns] = useState(8);
  const [rows, setRows] = useState(5);
  const [units, setUnits] = useState<EditableUnit[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/events/${eventId}/availability`)
      .then(r => r.json())
      .then(data => {
        if (data.venueMap) {
          setName(data.venueMap.name);
          setMapType(data.venueMap.mapType);
          setColumns(data.venueMap.columns);
          setRows(data.venueMap.rows);
          setUnits((data.venueMap.units as EventVenueUnitRecord[]).map(u => ({
            id: u.id,
            tierId: u.tierId,
            code: u.code,
            label: u.label,
            unitType: u.unitType,
            posX: u.posX,
            posY: u.posY,
            width: u.width,
            height: u.height,
            status: u.status,
          })));
        } else {
          setUnits([]);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [eventId]);

  const generateStallGrid = () => {
    const defaultTierId = tiers[0]?.id ?? null;
    const next: EditableUnit[] = [];
    let count = 1;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        if (y === Math.floor(rows / 2) && x > 0 && x < columns - 1) continue; // center walkway
        const code = `ST-${String(count).padStart(2, '0')}`;
        next.push({
          tierId: defaultTierId,
          code,
          label: `Stall ${count}`,
          unitType: 'STALL',
          posX: x,
          posY: y,
          width: 1,
          height: 1,
          status: 'AVAILABLE',
        });
        count++;
      }
    }
    setUnits(next);
    setMapType('STALL_GRID');
  };

  const generateBusSeatRows = () => {
    const defaultTierId = tiers[0]?.id ?? null;
    const next: EditableUnit[] = [];
    const aisleX = Math.floor(columns / 2);
    for (let y = 0; y < rows; y++) {
      const rowLetter = String.fromCharCode(65 + y);
      let seatNum = 1;
      for (let x = 0; x < columns; x++) {
        if (x === aisleX) continue; // aisle gap
        const code = `${rowLetter}${seatNum}`;
        next.push({
          tierId: defaultTierId,
          code,
          label: `Seat ${code}`,
          unitType: 'SEAT',
          posX: x,
          posY: y,
          width: 1,
          height: 1,
          status: 'AVAILABLE',
        });
        seatNum++;
      }
    }
    setUnits(next);
    setMapType('SEATING_CHART');
  };

  const saveMap = async () => {
    setSaving(true);
    try {
      const res = await fetch(`/api/events/manage/${eventId}/venue-map`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mapType, columns, rows, units, decor: [] }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed to save venue map.');
      notify('Venue / Stall map saved.');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const selected = selectedIdx !== null ? units[selectedIdx] ?? null : null;

  if (loading) return <p className="text-sm text-slate-500">Loading venue map…</p>;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-4">
        <label className="text-xs font-bold text-slate-700 sm:col-span-2">
          Map Name
          <input value={name} onChange={e => setName(e.target.value)} className={libraryInput + ' mt-1'} />
        </label>
        <label className="text-xs font-bold text-slate-700">
          Columns
          <input type="number" min={2} max={30} value={columns} onChange={e => setColumns(Number(e.target.value))} className={libraryInput + ' mt-1'} />
        </label>
        <label className="text-xs font-bold text-slate-700">
          Rows
          <input type="number" min={2} max={30} value={rows} onChange={e => setRows(Number(e.target.value))} className={libraryInput + ' mt-1'} />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={libraryButton} onClick={generateStallGrid}>
          <Grid size={15} /> Generate Mela Stall Grid
        </button>
        <button type="button" className={libraryButton} onClick={generateBusSeatRows}>
          <LayoutTemplate size={15} /> Generate Bus / Hall Seat Rows
        </button>
        <button
          type="button"
          className={libraryButton}
          onClick={() => {
            const idx = units.length + 1;
            setUnits([...units, {
              tierId: tiers[0]?.id ?? null,
              code: `U-${idx}`,
              label: `Unit ${idx}`,
              unitType: 'STALL',
              posX: 0,
              posY: 0,
              width: 1,
              height: 1,
              status: 'AVAILABLE',
            }]);
            setSelectedIdx(units.length);
          }}
        >
          <Plus size={15} /> Add Unit
        </button>
        <button type="button" disabled={saving} className={libraryPrimary + ' ml-auto'} onClick={() => void saveMap()}>
          <Save size={15} /> {saving ? 'Saving…' : 'Save Map'}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-100 p-4">
          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(48px, 1fr))` }}>
            {units.map((unit, idx) => (
              <button
                key={`${unit.code}-${idx}`}
                type="button"
                onClick={() => setSelectedIdx(idx)}
                style={{
                  gridColumn: `${unit.posX + 1} / span ${unit.width}`,
                  gridRow: `${unit.posY + 1} / span ${unit.height}`,
                }}
                className={`flex min-h-[42px] flex-col items-center justify-center rounded-lg border text-[10px] font-bold transition ${
                  selectedIdx === idx
                    ? 'border-orange-600 bg-orange-50 text-orange-900 ring-2 ring-orange-300'
                    : unit.status === 'BOOKED'
                      ? 'border-slate-300 bg-slate-300 text-slate-600'
                      : unit.status === 'BLOCKED'
                        ? 'border-rose-200 bg-rose-50 text-rose-700'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-orange-400'
                }`}
              >
                <span>{unit.code}</span>
              </button>
            ))}
          </div>
        </div>

        {selected && selectedIdx !== null && (
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">Edit Unit ({selected.code})</h4>
            <label className="block text-xs font-bold text-slate-700">
              Code
              <input
                value={selected.code}
                onChange={e => setUnits(u => u.map((item, i) => i === selectedIdx ? { ...item, code: e.target.value } : item))}
                className={libraryInput + ' mt-1'}
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Label
              <input
                value={selected.label}
                onChange={e => setUnits(u => u.map((item, i) => i === selectedIdx ? { ...item, label: e.target.value } : item))}
                className={libraryInput + ' mt-1'}
              />
            </label>
            <label className="block text-xs font-bold text-slate-700">
              Ticket Tier
              <select
                value={selected.tierId ?? ''}
                onChange={e => setUnits(u => u.map((item, i) => i === selectedIdx ? { ...item, tierId: e.target.value || null } : item))}
                className={libraryInput + ' mt-1'}
              >
                <option value="">Select Tier…</option>
                {tiers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-bold text-slate-700">
                Col (X)
                <input type="number" min={0} max={columns - 1} value={selected.posX} onChange={e => setUnits(u => u.map((item, i) => i === selectedIdx ? { ...item, posX: Number(e.target.value) } : item))} className={libraryInput + ' mt-1'} />
              </label>
              <label className="text-xs font-bold text-slate-700">
                Row (Y)
                <input type="number" min={0} max={rows - 1} value={selected.posY} onChange={e => setUnits(u => u.map((item, i) => i === selectedIdx ? { ...item, posY: Number(e.target.value) } : item))} className={libraryInput + ' mt-1'} />
              </label>
            </div>
            {(selected.status === 'AVAILABLE' || selected.status === 'BLOCKED') && (
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={selected.status === 'BLOCKED'}
                  onChange={e => setUnits(u => u.map((item, i) => i === selectedIdx ? { ...item, status: e.target.checked ? 'BLOCKED' : 'AVAILABLE' } : item))}
                />
                Block unit from public booking
              </label>
            )}
            <button
              type="button"
              className={libraryButton + ' w-full justify-center text-rose-700'}
              onClick={() => {
                setUnits(u => u.filter((_, i) => i !== selectedIdx));
                setSelectedIdx(null);
              }}
            >
              <Trash2 size={14} /> Remove Unit
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
