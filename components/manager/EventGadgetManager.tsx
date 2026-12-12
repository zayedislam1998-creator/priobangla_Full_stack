import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  createEventGadgetConfig,
  EVENT_STYLE_PRESETS,
  normalizeEventGadgetConfig,
  type EventGadgetConfig,
  type EventGadgetDesignStyle,
  type EventGadgetDisplayMode,
  type EventGadgetStatus,
} from '../../domain/eventGadgets';
import type { EventRecord } from '../../domain/events';
import { eventGadgetService } from '../../services/eventGadgetService';
import { eventRepository } from '../../services/eventRepository';
import { EventShowcaseGadget } from '../event/EventShowcaseGadget';
import { libraryButton, libraryInput, libraryPrimary } from '../ui/MediaPicker';

export const EventGadgetManager: React.FC<{
  notify: (message: string, type?: 'success' | 'info' | 'error') => void;
}> = ({ notify }) => {
  const [instances, setInstances] = useState<EventGadgetConfig[]>([]);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EventGadgetConfig | null>(null);
  const [saving, setSaving] = useState(false);

  const loadAll = async () => {
    try {
      const [items, evts] = await Promise.all([
        eventGadgetService.list(),
        eventRepository.listManaged('', undefined),
      ]);
      const normalized = items.map((item, idx) => normalizeEventGadgetConfig(item, idx + 1));
      setInstances(normalized);
      setEvents(evts.items);
      if (normalized.length > 0) {
        const active = (selectedId ? normalized.find(i => i.id === selectedId) : undefined) ?? normalized[0];
        setSelectedId(active.id);
        setDraft(active);
      } else {
        setDraft(createEventGadgetConfig(1));
      }
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  useEffect(() => {
    void loadAll();
    const onEventsChanged = () => void loadAll();
    window.addEventListener('prio-events-changed', onEventsChanged);
    return () => window.removeEventListener('prio-events-changed', onEventsChanged);
  }, []);

  const handleCreate = async () => {
    const next = createEventGadgetConfig(instances.length + 1);
    setSaving(true);
    try {
      await eventGadgetService.save(next);
      notify(`Created ${next.code}`);
      setSelectedId(next.id);
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await eventGadgetService.save(draft);
      notify(`Saved ${draft.code}`);
      setSelectedId(draft.id);
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const newId = await eventGadgetService.duplicate(draft.id);
      notify('Duplicated instance.');
      setSelectedId(newId);
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await eventGadgetService.remove(draft.id);
      notify(`Deleted ${draft.code}`);
      setSelectedId(null);
      await loadAll();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const addTab = () => {
    if (!draft) return;
    const defaultEv = events[0];
    setDraft({
      ...draft,
      tabs: [
        ...draft.tabs,
        {
          id: 'tab-' + crypto.randomUUID().slice(0, 8),
          eventId: defaultEv?.id ?? '',
          tabLabel: defaultEv?.title ?? `Event ${draft.tabs.length + 1}`,
        },
      ],
    });
  };

  const moveTab = (index: number, dir: -1 | 1) => {
    if (!draft) return;
    const target = index + dir;
    if (target < 0 || target >= draft.tabs.length) return;
    const next = [...draft.tabs];
    [next[index], next[target]] = [next[target], next[index]];
    setDraft({ ...draft, tabs: next });
  };

  return (
    <div className="space-y-3">
      {/* Compact 1-Line Instance Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-lg bg-orange-50 px-2.5 py-1 text-[11px] font-black text-orange-700">E-SHOWCASE</span>
          {instances.map(item => (
            <button
              key={item.id}
              type="button"
              onClick={() => { setSelectedId(item.id); setDraft(item); }}
              className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                draft?.id === item.id
                  ? 'border-orange-500 bg-orange-50 text-orange-900'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
              }`}
            >
              {item.name} <span className="font-mono text-[10px] opacity-60">({item.displayMode === 'tabbed' ? 'Tabs' : 'Single'})</span>
            </button>
          ))}
        </div>
        <button type="button" disabled={saving} className={libraryPrimary + ' !py-1.5 !text-xs'} onClick={() => void handleCreate()}>
          <Plus size={14} /> New
        </button>
      </div>

      {draft && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4">
          {/* Row 1: 4 Controls in 1 Line on Desktop, 2 Cols on Mobile */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <label className="text-[11px] font-bold text-slate-700">
              Gadget Type
              <select
                value={draft.displayMode}
                onChange={e => setDraft({ ...draft, displayMode: e.target.value as EventGadgetDisplayMode })}
                className={libraryInput + ' mt-1 !py-1.5 !text-xs'}
              >
                <option value="single">Single Event</option>
                <option value="tabbed">Tabbed Events</option>
              </select>
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Instance Name
              <input value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} className={libraryInput + ' mt-1 !py-1.5 !text-xs'} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Status
              <select value={draft.status} onChange={e => setDraft({ ...draft, status: e.target.value as EventGadgetStatus })} className={libraryInput + ' mt-1 !py-1.5 !text-xs'}>
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Design Theme
              <select
                value={draft.designStyle}
                onChange={e => setDraft({ ...draft, designStyle: e.target.value as EventGadgetDesignStyle })}
                className={libraryInput + ' mt-1 !py-1.5 !text-xs'}
              >
                {EVENT_STYLE_PRESETS.map(p => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
            </label>
          </div>

          {/* Row 2: 3 Controls in 1 Line */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {draft.displayMode === 'single' ? (
              <label className="text-[11px] font-bold text-slate-700">
                Select Event (Any Date)
                <select
                  value={draft.targetEventId ?? ''}
                  onChange={e => setDraft({ ...draft, targetEventId: e.target.value || null })}
                  className={libraryInput + ' mt-1 !py-1.5 !text-xs'}
                >
                  <option value="">Latest Created Event</option>
                  {events.map(ev => (
                    <option key={ev.id} value={ev.id}>{ev.title} ({ev.status})</option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="text-[11px] font-bold text-slate-700">
                Section Title
                <input
                  value={draft.sectionTitle}
                  onChange={e => setDraft({ ...draft, sectionTitle: e.target.value })}
                  placeholder="Featured Events & Programs"
                  className={libraryInput + ' mt-1 !py-1.5 !text-xs'}
                />
              </label>
            )}
            <label className="text-[11px] font-bold text-slate-700">
              Badge Label
              <input value={draft.badgeText} onChange={e => setDraft({ ...draft, badgeText: e.target.value })} className={libraryInput + ' mt-1 !py-1.5 !text-xs'} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              CTA Button Label
              <input value={draft.ctaLabel} onChange={e => setDraft({ ...draft, ctaLabel: e.target.value })} className={libraryInput + ' mt-1 !py-1.5 !text-xs'} />
            </label>
          </div>

          {/* Tabbed Mode Builder: Select Specific Events per Tab */}
          {draft.displayMode === 'tabbed' && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-800">Event Tabs ({draft.tabs.length})</span>
                <button type="button" onClick={addTab} className={libraryButton + ' !py-1 !text-xs'}>
                  <Plus size={13} /> Add Event Tab
                </button>
              </div>
              {draft.tabs.length === 0 ? (
                <p className="text-[11px] text-slate-500">No tabs added yet — click &quot;Add Event Tab&quot; to assign events to tabs.</p>
              ) : (
                <div className="space-y-1.5">
                  {draft.tabs.map((tab, idx) => (
                    <div key={tab.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-slate-200 bg-white p-2">
                      <select
                        value={tab.eventId}
                        onChange={e => {
                          const evId = e.target.value;
                          const ev = events.find(x => x.id === evId);
                          setDraft({
                            ...draft,
                            tabs: draft.tabs.map((t, i) => i === idx ? { ...t, eventId: evId, tabLabel: t.tabLabel || ev?.title || '' } : t),
                          });
                        }}
                        className={libraryInput + ' !py-1 !text-xs'}
                      >
                        <option value="">Choose Event…</option>
                        {events.map(ev => <option key={ev.id} value={ev.id}>{ev.title}</option>)}
                      </select>
                      <input
                        value={tab.tabLabel}
                        onChange={e => setDraft({
                          ...draft,
                          tabs: draft.tabs.map((t, i) => i === idx ? { ...t, tabLabel: e.target.value } : t),
                        })}
                        placeholder="Tab label"
                        className={libraryInput + ' !py-1 !text-xs'}
                      />
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => moveTab(idx, -1)} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Move tab up"><ArrowUp size={13} /></button>
                        <button type="button" onClick={() => moveTab(idx, 1)} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Move tab down"><ArrowDown size={13} /></button>
                        <button type="button" onClick={() => setDraft({ ...draft, tabs: draft.tabs.filter((_, i) => i !== idx) })} className="rounded p-1 text-rose-600 hover:bg-rose-50" aria-label="Remove tab"><Trash2 size={13} /></button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Row 3: Compact Pill Toggles + Actions on 1 Line */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                ['showCountdown', 'Countdown'],
                ['showRemainingCount', 'Spots'],
                ['showDirections', 'Map'],
                ['showAddToCalendar', 'Calendar'],
                ['showQrButton', 'QR'],
                ['showHostedBy', 'Hosted By'],
              ].map(([key, label]) => {
                const active = Boolean(draft[key as keyof EventGadgetConfig]);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDraft({ ...draft, [key]: !active })}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                      active
                        ? 'border-orange-300 bg-orange-50 text-orange-800'
                        : 'border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {instances.some(i => i.id === draft.id) && (
                <>
                  <button type="button" disabled={saving} className={libraryButton + ' !py-1.5 !text-xs'} onClick={() => void handleDuplicate()}>
                    <Copy size={13} /> Duplicate
                  </button>
                  <button type="button" disabled={saving} className={libraryButton + ' !py-1.5 !text-xs text-rose-700'} onClick={() => void handleDelete()}>
                    <Trash2 size={13} /> Delete
                  </button>
                </>
              )}
              <button type="button" disabled={saving} className={libraryPrimary + ' !py-1.5 !text-xs'} onClick={() => void handleSave()}>
                <Sparkles size={13} /> {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {draft && (
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Live 3D Preview</p>
          <div className="overflow-hidden rounded-xl border border-slate-100">
            <EventShowcaseGadget config={draft} />
          </div>
        </div>
      )}
    </div>
  );
};
