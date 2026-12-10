import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { normalizeSectionSeparator } from '../../../services/sectionService';
import type { SectionSeparator } from '../../../types';
import { SandboxedSectionCode } from '../../SandboxedSectionCode';

export const AfterSectionControl: React.FC<{
  sectionTitle: string;
  subSectionNumber: number;
  separator: SectionSeparator;
  expanded: boolean;
  onToggle: () => void;
  onUpdate: (updates: Partial<SectionSeparator>) => void;
  onRemove: () => void;
}> = ({ sectionTitle, subSectionNumber, separator, expanded, onToggle, onUpdate, onRemove }) => {
  const [codeColumns, setCodeColumns] = useState(separator.codeColumns);
  const [activeCodeColumn, setActiveCodeColumn] = useState(0);
  const [showCustomCss, setShowCustomCss] = useState(false);
  const [draftPreview, setDraftPreview] = useState<{
    columnId: string;
    html: string;
    customCss: string;
  } | null>(null);

  useEffect(() => {
    setCodeColumns(separator.codeColumns);
    setActiveCodeColumn(current => Math.min(current, separator.columns - 1));
  }, [separator.codeColumns, separator.columns]);

  useEffect(() => {
    setDraftPreview(null);
  }, [activeCodeColumn]);

  const activeColumn = codeColumns[activeCodeColumn] ?? codeColumns[0];
  const updateActiveColumn = (updates: Partial<(typeof codeColumns)[number]>) => {
    setCodeColumns(current => current.map((column, index) => (
      index === activeCodeColumn ? { ...column, ...updates } : column
    )));
  };

  const status = !separator.enabled
    ? `Sub-section ${subSectionNumber}`
    : separator.kind === 'space'
      ? `Space · ${separator.size}px`
      : separator.kind === 'divider'
        ? 'Divider'
        : `Code · ${separator.columns} col${separator.columns > 1 ? 's' : ''}`;

  return (
    <div className="relative">
      <div className="flex h-4 items-center gap-1" aria-label={`Sub-section after ${sectionTitle}`}>
        <span className="h-px flex-1 bg-slate-200" />
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className={`inline-flex h-4 items-center gap-1 rounded-full border px-1.5 text-[7px] font-black uppercase tracking-wide transition ${
            separator.enabled
              ? 'border-orange-200 bg-orange-50 text-orange-700'
              : 'border-slate-200 bg-white text-slate-400 hover:border-orange-200 hover:text-orange-600'
          }`}
        >
          <Plus size={9} className={expanded ? 'rotate-45' : ''} />
          {status}
        </button>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      {expanded && (
        <div className="mt-0.5 rounded-md border border-orange-100 bg-white p-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <select
              aria-label="Sub-section type"
              value={separator.enabled ? separator.kind : 'none'}
              onChange={event => {
                const kind = event.currentTarget.value;
                if (kind === 'none') onUpdate({ enabled: false });
                else onUpdate({ enabled: true, kind: kind as SectionSeparator['kind'] });
              }}
              className="h-7 w-28 rounded border border-slate-200 bg-white px-1.5 text-[10px] font-bold text-slate-700"
            >
              <option value="none">None</option>
              <option value="space">Space</option>
              <option value="divider">Divider</option>
              <option value="code">Code</option>
            </select>
            <button type="button" onClick={onRemove} className="ml-auto h-7 rounded border border-rose-100 px-2 text-[9px] font-black text-rose-500 hover:bg-rose-50">
              Remove
            </button>

            {separator.enabled && separator.kind === 'space' && (
              <label className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-1.5 text-[9px] font-bold text-slate-500">
                Height
                <input
                  aria-label="Space in pixels"
                  type="number"
                  min="1"
                  max="100"
                  defaultValue={separator.size}
                  onBlur={event => onUpdate({ size: Number(event.currentTarget.value) })}
                  className="h-5 w-12 rounded border border-slate-200 px-1 text-[10px] font-black text-slate-700"
                />
                px
              </label>
            )}

            {separator.enabled && separator.kind === 'divider' && (
              <span className="text-[9px] font-bold text-slate-400">Simple 1px divider</span>
            )}

            {separator.enabled && separator.kind === 'code' && (
              <>
                <select
                  aria-label="Code columns"
                  value={separator.columns}
                  onChange={event => {
                    const columns = Number(event.currentTarget.value) as SectionSeparator['columns'];
                    const normalized = normalizeSectionSeparator({ ...separator, columns, codeColumns });
                    setCodeColumns(normalized.codeColumns);
                    setActiveCodeColumn(current => Math.min(current, columns - 1));
                    onUpdate({
                      columns,
                      codeColumns: normalized.codeColumns,
                      html: normalized.codeColumns[0]?.html ?? '',
                      customCss: normalized.codeColumns[0]?.customCss ?? '',
                    });
                  }}
                  className="h-7 w-20 rounded border border-slate-200 bg-white px-1.5 text-[10px] font-bold text-slate-700"
                >
                  <option value="1">1 column</option>
                  <option value="2">2 columns</option>
                  <option value="3">3 columns</option>
                  <option value="4">4 columns</option>
                </select>
                <div className="flex h-7 items-center overflow-hidden rounded border border-slate-200">
                  {codeColumns.map((column, index) => (
                    <button
                      key={column.id}
                      type="button"
                      onClick={() => {
                        setActiveCodeColumn(index);
                        setShowCustomCss(false);
                      }}
                      className={`h-full min-w-7 border-r border-slate-200 px-1.5 text-[9px] font-black last:border-r-0 ${
                        activeCodeColumn === index
                          ? 'bg-slate-900 text-white'
                          : column.html.trim()
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-white text-slate-400'
                      }`}
                      aria-label={`Edit code column ${index + 1}`}
                    >
                      {index + 1}
                    </button>
                  ))}
                </div>
                <span className="min-w-0 flex-1 truncate text-[9px] font-black uppercase tracking-wide text-slate-500">
                  Column {activeCodeColumn + 1} · HTML/CSS/JS
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!activeColumn) return;
                    setDraftPreview({
                      columnId: activeColumn.id,
                      html: activeColumn.html,
                      customCss: activeColumn.customCss,
                    });
                  }}
                  disabled={!activeColumn?.html.trim() && !activeColumn?.customCss.trim()}
                  className="h-7 rounded border border-emerald-200 bg-emerald-50 px-2 text-[9px] font-black text-emerald-700 hover:bg-emerald-100 disabled:border-slate-200 disabled:bg-white disabled:text-slate-300"
                >
                  View
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomCss(value => !value)}
                  className={`h-7 rounded border px-2 text-[9px] font-black ${
                    showCustomCss || activeColumn?.customCss ? 'border-sky-200 bg-sky-50 text-sky-700' : 'border-slate-200 text-slate-500'
                  }`}
                >
                  CSS{activeColumn?.customCss ? ' •' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = codeColumns.map((column, index) => (
                      index === activeCodeColumn ? { ...column, html: '', customCss: '' } : column
                    ));
                    setCodeColumns(next);
                    setDraftPreview(null);
                    setShowCustomCss(false);
                    const hasCode = next.some(column => column.html.trim());
                    onUpdate({
                      codeColumns: next,
                      html: next[0]?.html ?? '',
                      customCss: next[0]?.customCss ?? '',
                      enabled: hasCode,
                    });
                  }}
                  disabled={!activeColumn?.html && !activeColumn?.customCss}
                  className="h-7 rounded border border-slate-200 px-2 text-[9px] font-black text-slate-500 disabled:opacity-30"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const hasCode = codeColumns.some(column => column.html.trim().length > 0);
                    if (!hasCode) setShowCustomCss(false);
                    onUpdate({
                      codeColumns,
                      html: codeColumns[0]?.html ?? '',
                      customCss: codeColumns[0]?.customCss ?? '',
                      enabled: hasCode,
                    });
                  }}
                  className="h-7 rounded bg-orange-600 px-2.5 text-[9px] font-black text-white hover:bg-orange-700"
                >
                  Apply
                </button>
              </>
            )}
          </div>

          {separator.enabled && separator.kind === 'code' && (
            <>
              <div className="mt-1 grid grid-cols-1 gap-1 lg:grid-cols-2">
                <textarea
                  aria-label={`Code document column ${activeCodeColumn + 1}`}
                  value={activeColumn?.html ?? ''}
                  maxLength={50_000}
                  onChange={event => updateActiveColumn({ html: event.currentTarget.value })}
                  spellCheck={false}
                  placeholder={'<div>...</div>  <style>...</style>  <script>...</script>'}
                  className="h-36 w-full resize-y rounded border border-slate-200 bg-slate-950 p-2 font-mono text-[11px] font-medium leading-5 text-emerald-300 outline-none focus:border-orange-400"
                />
                <div
                  aria-label={`Draft preview column ${activeCodeColumn + 1}`}
                  className="h-36 overflow-auto rounded border border-slate-200 bg-white"
                >
                  {draftPreview?.columnId === activeColumn?.id && (
                    <SandboxedSectionCode
                      html={draftPreview.html}
                      customCss={draftPreview.customCss}
                      title={`Draft preview column ${activeCodeColumn + 1}`}
                    />
                  )}
                </div>
              </div>
              {showCustomCss && (
                <textarea
                  aria-label="Optional custom CSS"
                  value={activeColumn?.customCss ?? ''}
                  maxLength={20_000}
                  onChange={event => updateActiveColumn({ customCss: event.currentTarget.value })}
                  spellCheck={false}
                  placeholder="Optional final CSS override"
                  className="mt-1 h-24 w-full resize-y rounded border border-slate-200 bg-slate-950 p-2 font-mono text-[11px] font-medium leading-5 text-sky-300 outline-none focus:border-orange-400"
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
