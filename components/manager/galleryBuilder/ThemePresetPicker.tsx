import React from 'react';

export interface ThemePresetOption {
  id: string;
  title: string;
  desc: string;
  badge?: string;
  preview: React.ReactNode;
}

interface ThemePresetPickerProps {
  label: string;
  activeValue: string;
  options: ThemePresetOption[];
  onChange: (value: string) => void;
  columnsClass?: string;
  extraControls?: React.ReactNode;
}

/**
 * Compact visual theme-card picker for gallery builders so admins can preview
 * 3D, layered-shadow, glass, and collage designs at a glance instead of guessing from <select>.
 */
export const ThemePresetPicker: React.FC<ThemePresetPickerProps> = ({
  label,
  activeValue,
  options,
  onChange,
  columnsClass = 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
  extraControls,
}) => {
  const activeOption = options.find(opt => opt.id === activeValue);

  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">{label}</h3>
          <p className="text-[11px] text-slate-500">Pick a visual design card below — changes apply live across open pages on Save.</p>
        </div>
        <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-orange-700">
          Active: {activeOption?.title || activeValue}
        </span>
      </div>

      <div className={`grid gap-2 ${columnsClass}`}>
        {options.map(option => {
          const active = option.id === activeValue;
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.id)}
              className={`group flex flex-col rounded-xl border p-2.5 text-left transition-all ${
                active
                  ? 'border-orange-500 bg-white ring-2 ring-orange-200 shadow-sm'
                  : 'border-slate-200/90 bg-white/85 hover:border-orange-300 hover:bg-white'
              }`}
            >
              <div className="mb-2 w-full">{option.preview}</div>
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11.5px] font-black leading-tight text-slate-900">{option.title}</span>
                {(active || option.badge) && (
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[8.5px] font-black uppercase ${
                      active ? 'bg-orange-600 text-white' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {active ? 'Active' : option.badge}
                  </span>
                )}
              </div>
              <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-slate-500">{option.desc}</p>
            </button>
          );
        })}
      </div>

      {extraControls && (
        <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-200/80 pt-2.5">
          {extraControls}
        </div>
      )}
    </section>
  );
};

export const BANNER_THEME_PRESETS: ThemePresetOption[] = [
  {
    id: 'clean-banner',
    title: 'Clean Hero Banner',
    desc: 'Classic sleek full-width dark-framed banner.',
    preview: (
      <div className="flex h-11 items-end rounded-lg border border-slate-300 bg-gradient-to-br from-slate-800 to-slate-950 p-1.5">
        <span className="h-1 w-6 rounded-full bg-orange-500" />
      </div>
    ),
  },
  {
    id: '3d-elevated-card',
    title: '3D Elevated Frame',
    badge: '3D Shadow',
    desc: 'Deep multi-tier ambient box-shadow with floating glass controls.',
    preview: (
      <div className="relative h-11 p-1">
        <div className="h-full w-full rounded-lg border border-orange-200/80 bg-gradient-to-br from-slate-800 via-slate-900 to-orange-950 shadow-[0_6px_14px_-4px_rgba(234,88,12,0.5)]" />
      </div>
    ),
  },
  {
    id: 'layered-ribbon',
    title: 'Layered Ribbon Stage',
    badge: 'Layered',
    desc: 'Offset 3D shadow back-plate + floating pill caption & progress bar.',
    preview: (
      <div className="relative h-11 pb-1 pr-1">
        <div className="absolute inset-x-1 bottom-0 top-1.5 rounded-lg bg-orange-300/75" />
        <div className="relative flex h-full items-start justify-between rounded-lg border border-slate-300 bg-slate-900 p-1.5">
          <span className="h-1.5 w-8 rounded-full bg-white/85" />
          <span className="h-1.5 w-3 rounded-full bg-orange-500" />
        </div>
      </div>
    ),
  },
  {
    id: 'glass-stage',
    title: 'Frosted Glass Stage',
    badge: 'Glass',
    desc: 'Gradient frosted outer bezel with animated slide progress bar.',
    preview: (
      <div className="flex h-11 items-center rounded-lg border border-orange-200 bg-gradient-to-r from-orange-100 via-white to-cyan-100 p-1">
        <div className="flex h-full w-full items-end rounded bg-slate-800/85 p-1">
          <span className="h-0.5 w-full rounded-full bg-orange-400" />
        </div>
      </div>
    ),
  },
  {
    id: 'split-collage-banner',
    title: '3D Split Collage Banner',
    badge: 'Collage',
    desc: 'Active hero on left + live 3D shadow mini-collage of next slides on right.',
    preview: (
      <div className="grid h-11 grid-cols-[2fr_1fr] gap-1">
        <div className="rounded-lg bg-slate-900 ring-1 ring-slate-700" />
        <div className="grid grid-rows-2 gap-1">
          <div className="rounded bg-orange-200 ring-1 ring-orange-300" />
          <div className="rounded bg-slate-300 ring-1 ring-slate-400/50" />
        </div>
      </div>
    ),
  },
];

export const SMART_SLIDER_PRESETS: ThemePresetOption[] = [
  {
    id: 'classic',
    title: 'Classic Clean',
    desc: 'Crisp bordered photo tiles with clean hover lift.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1.5">
        <div className="rounded bg-white ring-1 ring-slate-200" />
        <div className="rounded bg-white ring-1 ring-slate-200" />
        <div className="rounded bg-white ring-1 ring-slate-200" />
      </div>
    ),
  },
  {
    id: 'glassmorphism',
    title: 'Frosted Glass Mat',
    badge: 'Updated',
    desc: 'Warm frosted gradient mat frame with soft elevation.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-gradient-to-r from-orange-50 via-white to-sky-50 p-1.5">
        <div className="rounded border border-white bg-white/80 p-0.5 shadow-sm"><div className="h-full rounded-sm bg-orange-200/70" /></div>
        <div className="rounded border border-white bg-white/80 p-0.5 shadow-sm"><div className="h-full rounded-sm bg-sky-200/70" /></div>
        <div className="rounded border border-white bg-white/80 p-0.5 shadow-sm"><div className="h-full rounded-sm bg-amber-200/70" /></div>
      </div>
    ),
  },
  {
    id: 'modern-card',
    title: 'Gallery Mat Cards',
    desc: 'Thick gallery photo mat with warm accent rim & hover pop.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 p-1">
        <div className="rounded bg-white p-0.5 shadow ring-1 ring-orange-200"><div className="h-full rounded-sm bg-slate-800" /></div>
        <div className="rounded bg-white p-0.5 shadow ring-1 ring-orange-200"><div className="h-full rounded-sm bg-slate-700" /></div>
        <div className="rounded bg-white p-0.5 shadow ring-1 ring-orange-200"><div className="h-full rounded-sm bg-slate-800" /></div>
      </div>
    ),
  },
  {
    id: 'cinematic',
    title: 'Cinematic Spotlight',
    desc: 'Dark theater frames with deep shadow & dramatic vignette.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1.5">
        <div className="rounded bg-slate-700 ring-1 ring-white/15" />
        <div className="rounded bg-slate-600 ring-1 ring-orange-400/50" />
        <div className="rounded bg-slate-700 ring-1 ring-white/15" />
      </div>
    ),
  },
  {
    id: '3d-coverflow',
    title: '3D Perspective Coverflow',
    badge: '3D Stage',
    desc: 'Center tile elevated in focus while side tiles angle in 3D depth.',
    preview: (
      <div className="flex h-11 items-center justify-center gap-1 bg-slate-50 px-1.5">
        <div className="h-6 w-6 -skew-y-6 rounded bg-slate-300 opacity-80" />
        <div className="h-9 w-9 rounded-md bg-orange-500 shadow-md ring-2 ring-white" />
        <div className="h-6 w-6 skew-y-6 rounded bg-slate-300 opacity-80" />
      </div>
    ),
  },
  {
    id: 'layered-polaroid',
    title: '3D Layered Polaroid Deck',
    badge: 'Polaroid 3D',
    desc: 'Stacked shadow back-plates + thick white polaroids with gentle tilt.',
    preview: (
      <div className="flex h-11 items-center justify-center gap-1.5 bg-orange-50/50 px-1.5">
        <div className="h-8 w-7 -rotate-3 rounded bg-white p-0.5 pb-1.5 shadow ring-1 ring-slate-200"><div className="h-full bg-slate-700" /></div>
        <div className="h-8 w-7 rotate-2 rounded bg-white p-0.5 pb-1.5 shadow ring-1 ring-slate-200"><div className="h-full bg-orange-400" /></div>
        <div className="h-8 w-7 -rotate-2 rounded bg-white p-0.5 pb-1.5 shadow ring-1 ring-slate-200"><div className="h-full bg-slate-700" /></div>
      </div>
    ),
  },
];
