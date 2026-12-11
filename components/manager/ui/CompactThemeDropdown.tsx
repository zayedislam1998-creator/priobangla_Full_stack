import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { ThemePresetOption } from '../galleryBuilder/ThemePresetPicker';

interface CompactThemeDropdownProps {
  label: string;
  value: string;
  options: ThemePresetOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
}

/**
 * Minimalist dropdown theme selector showing a compact mini swatch + theme title,
 * expanding into a clean floating visual preset menu on click.
 */
export const CompactThemeDropdown: React.FC<CompactThemeDropdownProps> = ({
  label,
  value,
  options,
  onChange,
  ariaLabel,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const active = options.find(opt => opt.id === value) || options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative min-w-0">
      <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">{label}</span>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel || label}
        onClick={() => setOpen(prev => !prev)}
        className={`flex h-9 w-full items-center gap-2 rounded-lg border bg-white px-2.5 text-left text-xs font-semibold text-slate-800 transition ${
          open
            ? 'border-slate-900 ring-2 ring-slate-200'
            : 'border-slate-200/90 hover:border-slate-300'
        }`}
      >
        <span className="block w-7 shrink-0 overflow-hidden rounded [&>*]:!h-5 [&>*]:!p-0.5">{active?.preview}</span>
        <span className="min-w-0 flex-1 truncate">{active?.title || value}</span>
        <ChevronDown size={14} className={`shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <>
          <div
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-slate-950/25 backdrop-blur-[1px] sm:hidden"
          />
          <div
            role="listbox"
            aria-label={label}
            className="fixed inset-x-3 bottom-3 z-50 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-[0_24px_60px_-12px_rgba(15,23,42,0.35)] sm:inset-x-auto sm:bottom-auto sm:absolute sm:left-0 sm:top-[calc(100%+6px)] sm:w-[360px] sm:rounded-xl sm:p-2"
          >
            <div className="mb-1.5 flex items-center justify-between border-b border-slate-100 px-1 pb-1.5 sm:hidden">
              <span className="text-xs font-bold text-slate-800">{label}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600"
              >
                Done
              </button>
            </div>
            <div className="max-h-[60vh] space-y-1 overflow-y-auto pr-0.5 sm:max-h-72">
              {options.map(option => {
                const selected = option.id === value;
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(option.id);
                      setOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-lg border p-2 text-left transition ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-transparent bg-slate-50/70 text-slate-800 hover:border-slate-200 hover:bg-slate-100/80'
                    }`}
                  >
                    <div className="w-12 shrink-0 overflow-hidden rounded-md bg-white/95 [&>*]:!h-8">{option.preview}</div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-bold">{option.title}</span>
                        {option.badge && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-semibold ${
                              selected ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                            }`}
                          >
                            {option.badge}
                          </span>
                        )}
                      </div>
                      <p className={`mt-0.5 line-clamp-1 text-[10.5px] ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                        {option.desc}
                      </p>
                    </div>
                    {selected && <Check size={14} className="shrink-0 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
