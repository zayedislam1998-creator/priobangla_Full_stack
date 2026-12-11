import React from 'react';
import { Smartphone } from 'lucide-react';
import type { MobileColumns, MobileDisplayMode, MobileLayoutConfig, MobileRows } from '../../../domain/mobileLayout';

interface MobileLayoutControlsProps {
  value: MobileLayoutConfig;
  onChange: (next: MobileLayoutConfig) => void;
  columnOptions?: readonly MobileColumns[];
  rowOptions?: readonly MobileRows[];
  compact?: boolean;
  label?: string;
}

const DEFAULT_COLS: readonly MobileColumns[] = [1, 2];
const DEFAULT_ROWS: readonly MobileRows[] = [1, 2, 3, 4, 0];

export const MobileLayoutControls: React.FC<MobileLayoutControlsProps> = ({
  value,
  onChange,
  columnOptions = DEFAULT_COLS,
  rowOptions = DEFAULT_ROWS,
  compact = false,
  label = 'Mobile App Layout (< 768px)',
}) => {
  const selectClass = compact
    ? 'h-9 w-full min-w-0 rounded-lg border border-slate-200/90 bg-white px-2 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900'
    : 'h-9 w-full min-w-0 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900';

  return (
    <div className={`rounded-xl border border-slate-200/90 bg-slate-50/80 ${compact ? 'space-y-2 p-2.5' : 'space-y-2 p-3'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-800">
          <Smartphone size={13} className="text-slate-600" />
          {label}
        </span>
        <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
          Live Sync
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="block min-w-0 text-[11px] font-semibold text-slate-600">
          View Mode
          <select
            aria-label="Mobile view mode"
            value={value.mode}
            onChange={event => onChange({ ...value, mode: event.target.value as MobileDisplayMode })}
            className={`mt-1 ${selectClass}`}
          >
            <option value="grid">Grid</option>
            <option value="slider">Swipe Slider</option>
          </select>
        </label>

        <label className="block min-w-0 text-[11px] font-semibold text-slate-600">
          Per Row
          <select
            aria-label="Mobile columns per row"
            value={value.columns}
            onChange={event => onChange({ ...value, columns: Number(event.target.value) as MobileColumns })}
            className={`mt-1 ${selectClass}`}
          >
            {columnOptions.map(col => (
              <option key={col} value={col}>
                {col} {col === 1 ? 'Col' : 'Cols'}
              </option>
            ))}
          </select>
        </label>

        <label className="block min-w-0 text-[11px] font-semibold text-slate-600">
          {value.mode === 'slider' ? 'Items' : 'Rows'}
          <select
            aria-label="Mobile rows"
            value={value.rows}
            disabled={value.mode === 'slider'}
            onChange={event => onChange({ ...value, rows: Number(event.target.value) as MobileRows })}
            className={`mt-1 ${selectClass} disabled:bg-slate-100 disabled:text-slate-400`}
          >
            {rowOptions.map(row => (
              <option key={row} value={row}>
                {row === 0 ? 'All' : `${row} ${row === 1 ? 'Row' : 'Rows'}`}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
};
