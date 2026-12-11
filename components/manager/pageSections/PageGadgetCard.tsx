import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Copy } from 'lucide-react';
import { normalizeSectionLayout } from '../../../services/sectionService';
import { getHomeGadget, type HomeGadgetCategory } from '../../../services/homeGadgetCatalog';
import type { SectionDeviceVisibility, SectionLayout, SectionLayoutMode, SectionPagePlacement } from '../../../types';
import { HOME_GADGET_GROUPS, type GadgetInstanceOption, type HomeGadgetHealth, type HomeStructureItem } from './homeStructure';

const CompactNumberControl: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}> = ({ label, value, min, max, onChange }) => {
  const commit = (next: number) => onChange(Math.min(max, Math.max(min, Math.round(next))));
  return (
    <label className="flex h-7 items-center overflow-hidden rounded border border-slate-200 bg-white text-[8px] font-black uppercase text-slate-400">
      <span className="px-1.5">{label}</span>
      <button type="button" onClick={() => commit(value - 1)} className="h-full w-5 border-l border-slate-200 text-slate-500 hover:bg-slate-50" aria-label={`Decrease ${label}`}>−</button>
      <input
        key={`${label}-${value}`}
        type="number"
        min={min}
        max={max}
        defaultValue={value}
        onBlur={event => commit(Number(event.currentTarget.value))}
        className="h-full w-10 border-x border-slate-200 text-center text-[9px] font-black text-slate-700 outline-none"
      />
      <button type="button" onClick={() => commit(value + 1)} className="h-full w-5 text-slate-500 hover:bg-slate-50" aria-label={`Increase ${label}`}>+</button>
    </label>
  );
};

export const PageGadgetCard: React.FC<{
  slot: HomeStructureItem;
  sectionNumber: number;
  showPlacementControl?: boolean;
  expanded: boolean;
  onToggle: () => void;
  getInstances: (slot: HomeStructureItem) => GadgetInstanceOption[];
  getHealth: (slot: HomeStructureItem) => HomeGadgetHealth;
  onCommit: (draft: HomeStructureItem) => Promise<HomeStructureItem | null>;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDuplicate: () => void;
}> = ({
  slot,
  sectionNumber,
  showPlacementControl = false,
  expanded,
  onToggle,
  getInstances,
  getHealth,
  onCommit,
  onMoveUp,
  onMoveDown,
  onDuplicate,
}) => {
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [draft, setDraft] = useState<HomeStructureItem>(() => (
    slot.builderDraft ? { ...slot, visible: true } : slot
  ));
  const [dirty, setDirty] = useState(slot.builderDraft);
  const [saving, setSaving] = useState(false);
  const updateDraft = (updates: Partial<HomeStructureItem>) => {
    setDraft(current => ({ ...current, ...updates }));
    setDirty(true);
  };
  const updateLayout = (updates: Partial<SectionLayout>) => {
    setDraft(current => ({
      ...current,
      layout: normalizeSectionLayout({ ...current.layout, ...updates, gapAfter: 0 }),
    }));
    setDirty(true);
  };
  const instances = getInstances(draft);
  const health = getHealth(draft);
  const slotSignature = JSON.stringify(slot);

  useEffect(() => {
    if (dirty || saving) return;
    setDraft(slot);
  }, [slotSignature, dirty, saving]);

  const commitDraft = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      const saved = await onCommit(draft);
      if (!saved) return;
      setDraft(saved);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  return (
  <article className={`overflow-hidden rounded-md border bg-white ${expanded ? 'border-slate-300 shadow-sm' : 'border-slate-200'}`}>
    <div className="flex h-9 items-center gap-1 px-1.5">
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
        <span className="truncate text-[11px] font-black text-slate-900">Section {sectionNumber}</span>
        <span className="truncate text-[9px] font-bold text-slate-400">· {draft.gadgetTitle}</span>
        {draft.layout.deviceVisibility === 'desktop' && (
          <span className="shrink-0 rounded bg-sky-50 px-1.5 py-0.5 text-[8px] font-black uppercase text-sky-700">PC Only</span>
        )}
        {draft.layout.deviceVisibility === 'mobile' && (
          <span className="shrink-0 rounded bg-purple-50 px-1.5 py-0.5 text-[8px] font-black uppercase text-purple-700">Mobile Only</span>
        )}
        {showPlacementControl && draft.layout.pagePlacement === 'below' && (
          <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[8px] font-black uppercase text-amber-700">Below</span>
        )}
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${health.state === 'ready' ? 'bg-emerald-500' : health.state === 'missing' ? 'bg-rose-400' : 'bg-slate-300'}`} title={health.label} />
      </button>
      <button type="button" onClick={onMoveUp} disabled={!onMoveUp} title="Move up" className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20"><ChevronUp size={12}/></button>
      <button type="button" onClick={onMoveDown} disabled={!onMoveDown} title="Move down" className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20"><ChevronDown size={12}/></button>
      <button type="button" onClick={onDuplicate} title="Duplicate section" className="p-1 text-slate-400 hover:text-slate-700"><Copy size={12}/></button>
      {expanded && (
        <button type="button" onClick={() => setLayoutOpen(value => !value)} className={`h-6 rounded px-2 text-[8px] font-black uppercase ${layoutOpen ? 'bg-orange-50 text-orange-700' : 'bg-slate-50 text-slate-500'}`}>
          Layout
        </button>
      )}
      {(expanded || dirty) && (
        <button
          type="button"
          onClick={commitDraft}
          disabled={!dirty || saving}
          className={`h-6 rounded px-2 text-[8px] font-black uppercase ${
            dirty && !saving ? 'bg-orange-600 text-white hover:bg-orange-700' : 'bg-slate-100 text-slate-300'
          }`}
        >
          {saving ? 'Saving' : slot.builderDraft ? 'Save' : 'Update'}
        </button>
      )}
      <button type="button" onClick={() => updateDraft({ visible: !draft.visible })} className={`h-6 rounded px-2 text-[8px] font-black uppercase ${draft.visible ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>{draft.visible ? 'Visible' : 'Hidden'}</button>
      <button type="button" onClick={onToggle} title={expanded ? 'Collapse' : 'Expand'} className="p-1 text-slate-400">{expanded ? <ChevronUp size={13}/> : <ChevronDown size={13}/>}</button>
    </div>

    {expanded && (
      <div className="border-t border-slate-100 p-1.5">
        <div className="grid gap-1 md:grid-cols-2 xl:grid-cols-[1fr_1.35fr_9rem]">
          <select
            aria-label={`Gadget for section ${sectionNumber}`}
            value={draft.gadgetId}
            onChange={event => {
              const gadget = getHomeGadget(event.currentTarget.value);
              if (!gadget) return;
              updateDraft({
                gadgetId: gadget.id,
                gadgetInstanceId: undefined,
                gadgetTitle: gadget.title,
                gadgetCategory: gadget.category,
                gadgetCode: gadget.codePrefix,
                source: gadget.source,
                sourceKey: gadget.sourceKey,
                adminLocation: gadget.adminLocation,
                placement: gadget.placement,
                componentName: gadget.componentName,
                sectionType: gadget.sectionType,
                note: gadget.note,
              });
            }}
            className="h-7 min-w-0 rounded border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700 outline-none focus:border-orange-400"
          >
            {(Object.entries(HOME_GADGET_GROUPS) as Array<[HomeGadgetCategory, typeof HOME_GADGET_GROUPS[HomeGadgetCategory]]>).map(([category, gadgets]) => (
              <optgroup key={category} label={category}>
                {gadgets.map(gadget => <option key={gadget.id} value={gadget.id}>{gadget.title}</option>)}
              </optgroup>
            ))}
          </select>
          {draft.gadgetCategory === 'Main Gadgets' ? (
            <select
              aria-label={`Saved ${draft.gadgetTitle} for section ${sectionNumber}`}
              value={draft.gadgetInstanceId || ''}
              onChange={event => updateDraft({ gadgetInstanceId: event.currentTarget.value || undefined })}
              className="h-7 min-w-0 rounded border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700 outline-none focus:border-orange-400"
            >
              <option value="">Default instance</option>
              {instances.map(instance => (
                <option key={instance.id} value={instance.id}>{instance.code} · {instance.name}{instance.status === 'inactive' ? ' · Draft' : ''}</option>
              ))}
            </select>
          ) : <span className="flex h-7 items-center truncate rounded bg-slate-50 px-2 text-[9px] font-bold text-slate-400">Built-in gadget</span>}
          <select
            aria-label={`Layout mode for section ${sectionNumber}`}
            value={draft.layout.mode}
            onChange={event => updateLayout({ mode: event.currentTarget.value as SectionLayoutMode })}
            className="h-7 rounded border border-slate-200 bg-white px-2 text-[9px] font-black text-slate-700"
          >
            <option value="section-width">Section frame</option>
            <option value="gadget-full-width">Gadget full width</option>
          </select>
        </div>

        <div className={`grid transition-[grid-template-rows,opacity] duration-200 ${layoutOpen ? 'mt-1 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
          <div className="overflow-hidden">
            <div className="flex min-w-0 flex-wrap items-center gap-1 rounded border border-slate-100 bg-slate-50/70 p-1">
              {draft.layout.mode === 'section-width' && ([
                ['widthPercent', 'Width', draft.layout.widthPercent, 1, 100],
                ['gutterX', 'Gutter', draft.layout.gutterX, 0, 160],
                ['paddingX', 'Pad X', draft.layout.paddingX, 0, 400],
                ['paddingTop', 'Pad T', draft.layout.paddingTop, 0, 400],
                ['paddingBottom', 'Pad B', draft.layout.paddingBottom, 0, 400],
              ] as Array<[keyof SectionLayout, string, number, number, number]>).map(([key, label, value, min, max]) => (
                <CompactNumberControl key={key} label={label} value={value} min={min} max={max} onChange={next => updateLayout({ [key]: next })} />
              ))}
              {draft.layout.mode === 'section-width' && (
                <>
                  <CompactNumberControl
                    label="Mob X"
                    value={draft.layout.mobilePaddingX ?? Math.min(12, draft.layout.gutterX + draft.layout.paddingX)}
                    min={0}
                    max={80}
                    onChange={next => updateLayout({ mobilePaddingX: next })}
                  />
                  <CompactNumberControl
                    label="Mob Y"
                    value={draft.layout.mobilePaddingY ?? Math.min(16, Math.max(draft.layout.paddingTop, draft.layout.paddingBottom))}
                    min={0}
                    max={160}
                    onChange={next => updateLayout({ mobilePaddingY: next })}
                  />
                </>
              )}
              <select
                aria-label="Section device visibility"
                value={draft.layout.deviceVisibility || 'all'}
                onChange={event => updateLayout({ deviceVisibility: event.currentTarget.value as SectionDeviceVisibility })}
                className="h-7 rounded border border-slate-200 bg-white px-1.5 text-[9px] font-black text-slate-700"
                title="Show on all devices, desktop only, or mobile only"
              >
                <option value="all">All devices</option>
                <option value="desktop">PC only</option>
                <option value="mobile">Mobile only</option>
              </select>
              {showPlacementControl && (
                <select
                  aria-label="Section page placement"
                  value={draft.layout.pagePlacement || 'above'}
                  onChange={event => updateLayout({ pagePlacement: event.currentTarget.value as SectionPagePlacement })}
                  className="h-7 rounded border border-slate-200 bg-white px-1.5 text-[9px] font-black text-slate-700"
                  title="Place section above or below built-in page content"
                >
                  <option value="above">Above body</option>
                  <option value="below">Below body</option>
                </select>
              )}
              <label className="flex h-7 items-center rounded border border-slate-200 bg-white px-1.5 text-[8px] font-black uppercase text-slate-400">
                Min H
                <input value={draft.layout.minHeight} onChange={event => updateLayout({ minHeight: event.currentTarget.value })} className="ml-1 h-5 w-14 rounded border border-slate-200 px-1 text-[9px] font-black normal-case text-slate-700" />
              </label>
              <select aria-label="Section overflow" value={draft.layout.overflow} onChange={event => updateLayout({ overflow: event.currentTarget.value as SectionLayout['overflow'] })} className="h-7 w-20 rounded border border-slate-200 bg-white px-1 text-[9px] font-bold text-slate-700">
                <option value="visible">Visible</option><option value="hidden">Hidden</option><option value="auto">Auto</option>
              </select>
              <select aria-label="Section maximum width" value={draft.maxWidth} onChange={event => updateDraft({ maxWidth: event.currentTarget.value })} className="h-7 w-20 rounded border border-slate-200 bg-white px-1 text-[9px] font-bold text-slate-700">
                <option value="full">Full</option><option value="1440px">1440</option><option value="1280px">1280</option><option value="1024px">1024</option><option value="768px">768</option>
              </select>
              <label className="flex h-7 items-center gap-1 rounded border border-slate-200 bg-white px-1.5 text-[8px] font-black uppercase text-slate-400">
                BG
                <input type="color" value={/^#[0-9a-f]{6}$/i.test(draft.backgroundColor) ? draft.backgroundColor : '#ffffff'} onChange={event => updateDraft({ backgroundColor: event.currentTarget.value })} className="h-5 w-7 rounded border-0 bg-transparent p-0" />
              </label>
              <span className="ml-auto truncate px-1 text-[8px] font-bold text-slate-400">{draft.sectionCode}</span>
            </div>
          </div>
        </div>
      </div>
    )}
  </article>
  );
};
