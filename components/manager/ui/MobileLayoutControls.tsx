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
    ? 'h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-[11px] font-bold text-slate-700 outline-none focus:border-orange-400'
    : 'h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none focus:border-orange-400';

  return (
    <div className={`rounded-xl border border-orange-200/70 bg-orange-50/40 ${compact ? 'space-y-2 p-2.5' : 'space-y-2 p-3'}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-orange-700">
          <Smartphone size={12} />
          {label}
        </span>
        <span className="rounded bg-white px-1.5 py-0.5 text-[9px] font-bold text-slate-500 ring-1 ring-slate-200">
          Live Sync
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="block text-[10px] font-bold text-slate-600">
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

        <label className="block text-[10px] font-bold text-slate-600">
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

        <label className="block text-[10px] font-bold text-slate-600">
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
