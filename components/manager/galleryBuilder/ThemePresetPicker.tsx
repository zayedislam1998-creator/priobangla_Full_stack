import React from 'react';
import { CompactThemeDropdown } from '../ui/CompactThemeDropdown';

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
  mode?: 'cards' | 'dropdown';
  dropdownGridClass?: string;
  extraControls?: React.ReactNode;
  secondaryRow?: React.ReactNode;
}

/**
 * Visual theme selector supporting both a full card grid and a compact SaaS dropdown bar
 * so builders stay uncluttered and touch-friendly on mobile & desktop.
 */
export const ThemePresetPicker: React.FC<ThemePresetPickerProps> = ({
  label,
  activeValue,
  options,
  onChange,
  columnsClass = 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5',
  mode = 'cards',
  dropdownGridClass = 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  extraControls,
  secondaryRow,
}) => {
  const activeOption = options.find(opt => opt.id === activeValue);

  if (mode === 'dropdown') {
    return (
      <section className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3">
        <div className={`grid gap-2.5 lg:items-end ${dropdownGridClass}`}>
          <CompactThemeDropdown
            label={label}
            value={activeValue}
            options={options}
            onChange={onChange}
          />
          {extraControls}
        </div>
        {secondaryRow && (
          <div className="mt-2.5 border-t border-slate-200/75 pt-2.5">
            {secondaryRow}
          </div>
        )}
      </section>
    );
  }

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

export const WIDE_SLIDER_PRESETS: ThemePresetOption[] = [
  {
    id: 'classic',
    title: 'Classic Hero',
    desc: 'Clean rounded frame with pill dots and hover arrows.',
    preview: (
      <div className="flex h-11 items-end rounded-lg border border-slate-300 bg-gradient-to-br from-slate-100 to-slate-200 p-1.5">
        <span className="h-1 w-6 rounded-full bg-slate-700" />
      </div>
    ),
  },
  {
    id: 'cinematic',
    title: 'Cinematic Showcase',
    badge: 'Cinema Bar',
    desc: 'Dark cinema bezel with vignette and animated live progress bar.',
    preview: (
      <div className="flex h-11 items-end rounded-lg border border-slate-700 bg-gradient-to-br from-slate-800 to-slate-950 p-1.5">
        <span className="h-1 w-8 rounded-full bg-orange-500" />
      </div>
    ),
  },
  {
    id: 'glass-frame',
    title: 'Glassmorphic Frame',
    badge: 'Glass',
    desc: 'Soft frosted outer border with floating glass navigation.',
    preview: (
      <div className="flex h-11 items-center rounded-lg border border-orange-200 bg-gradient-to-br from-orange-50 via-white to-cyan-50 p-1">
        <div className="h-full w-full rounded bg-slate-800/80" />
      </div>
    ),
  },
  {
    id: 'editorial',
    title: 'Editorial Card',
    badge: 'Counter',
    desc: 'Elevated warm mat border with monospace slide counter badge.',
    preview: (
      <div className="flex h-11 items-start justify-end rounded-lg border border-amber-200 bg-gradient-to-br from-amber-50 to-slate-100 p-1.5">
        <span className="rounded bg-slate-900 px-1 text-[7px] font-bold text-white">01/04</span>
      </div>
    ),
  },
  {
    id: '3d-floating-stage',
    title: '3D Floating Stage',
    badge: '3D Depth',
    desc: 'Perspective 3D stage with deep multi-layer shadow & warm under-glow.',
    preview: (
      <div className="flex h-11 items-end rounded-lg border border-orange-400/50 bg-gradient-to-br from-slate-900 via-slate-800 to-orange-950 p-1.5 shadow-[0_6px_14px_-4px_rgba(234,88,12,0.5)]">
        <span className="h-1 w-8 rounded-full bg-orange-400" />
      </div>
    ),
  },
  {
    id: 'layered-shadow-deck',
    title: 'Layered 3D Shadow Deck',
    badge: '3D Plates',
    desc: 'Dual angled offset shadow plates stacked behind the hero slider.',
    preview: (
      <div className="relative h-11 pb-1 pr-1">
        <div className="absolute inset-x-1 bottom-0 top-1.5 rounded-lg bg-orange-300/80" />
        <div className="relative h-full rounded-lg border border-slate-300 bg-slate-900" />
      </div>
    ),
  },
  {
    id: '3d-peek-carousel',
    title: '3D Perspective Peek',
    badge: '3D Peek',
    desc: 'Main hero flanked by angled 3D next & previous preview slides.',
    preview: (
      <div className="grid h-11 grid-cols-[1fr_2.4fr_1fr] items-center gap-1 bg-slate-100 px-1">
        <div className="h-7 rounded bg-slate-400 opacity-75" />
        <div className="h-9 rounded bg-slate-900" />
        <div className="h-7 rounded bg-slate-400 opacity-75" />
      </div>
    ),
  },
];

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

export const PHOTO_COLLAGE_PRESETS: ThemePresetOption[] = [
  {
    id: 'uniform',
    title: 'Classic Grid',
    desc: 'Clean equal-sized thumbnail tiles.',
    preview: (
      <div className="grid h-11 grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1.5">
        <div className="rounded bg-slate-300" />
        <div className="rounded bg-slate-300" />
        <div className="rounded bg-slate-300" />
        <div className="rounded bg-slate-300" />
        <div className="rounded bg-slate-300" />
        <div className="rounded bg-slate-300" />
        <div className="rounded bg-slate-300" />
        <div className="rounded bg-slate-300" />
      </div>
    ),
  },
  {
    id: 'magazine-collage',
    title: 'Editorial Magazine Collage',
    badge: 'Collage',
    desc: 'Gap-free repeating hero + side tiles + wide panorama collage.',
    preview: (
      <div className="grid h-11 grid-cols-4 grid-rows-2 gap-1 rounded-lg bg-orange-50/70 p-1">
        <div className="col-span-2 row-span-2 rounded bg-orange-400" />
        <div className="rounded bg-slate-700" />
        <div className="rounded bg-slate-600" />
        <div className="col-span-2 rounded bg-slate-800" />
      </div>
    ),
  },
  {
    id: 'mosaic-story',
    title: 'Story Mosaic',
    badge: 'Mosaic',
    desc: 'Tall left feature column paired with rhythmic story tiles.',
    preview: (
      <div className="grid h-11 grid-cols-4 grid-rows-2 gap-1 rounded-lg bg-slate-100 p-1">
        <div className="row-span-2 rounded bg-slate-800" />
        <div className="rounded bg-orange-300" />
        <div className="rounded bg-slate-400" />
        <div className="rounded bg-orange-400" />
        <div className="col-span-2 rounded bg-slate-600" />
        <div className="rounded bg-slate-300" />
      </div>
    ),
  },
  {
    id: 'polaroid-scatter',
    title: 'Polaroid Scrapbook',
    badge: 'Polaroid',
    desc: 'Tactile white photo prints with caption strip & gentle tilt.',
    preview: (
      <div className="flex h-11 items-center justify-center gap-1.5 rounded-lg bg-amber-50/70 px-1.5">
        <div className="h-8 w-7 -rotate-3 rounded bg-white p-0.5 pb-1.5 shadow ring-1 ring-slate-200"><div className="h-full bg-slate-700" /></div>
        <div className="h-8 w-7 rotate-2 rounded bg-white p-0.5 pb-1.5 shadow ring-1 ring-slate-200"><div className="h-full bg-orange-400" /></div>
        <div className="h-8 w-7 -rotate-2 rounded bg-white p-0.5 pb-1.5 shadow ring-1 ring-slate-200"><div className="h-full bg-slate-600" /></div>
      </div>
    ),
  },
  {
    id: 'overlapping-showcase',
    title: '3D Layered Frame',
    badge: '3D Shadow',
    desc: 'Offset shadow plates behind staggered gallery cards.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1.5 rounded-lg bg-slate-50 p-1.5">
        <div className="relative"><div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded bg-orange-300" /><div className="relative h-full rounded bg-slate-800 ring-1 ring-white" /></div>
        <div className="relative translate-y-1"><div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded bg-orange-300" /><div className="relative h-full rounded bg-slate-700 ring-1 ring-white" /></div>
        <div className="relative"><div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded bg-orange-300" /><div className="relative h-full rounded bg-slate-800 ring-1 ring-white" /></div>
      </div>
    ),
  },
  {
    id: 'arch-editorial',
    title: 'Sculpted Arch Gallery',
    badge: 'Arch',
    desc: 'Alternating arched-top & rounded editorial portrait frames.',
    preview: (
      <div className="flex h-11 items-end justify-center gap-1.5 rounded-lg bg-slate-100 px-2 pb-1">
        <div className="h-9 w-6 rounded-t-full rounded-b bg-slate-800 ring-1 ring-white" />
        <div className="h-9 w-6 rounded-lg bg-orange-500 ring-1 ring-white" />
        <div className="h-9 w-6 rounded-t-full rounded-b bg-slate-700 ring-1 ring-white" />
      </div>
    ),
  },
];

export const GRID_GALLERY_PRESETS: ThemePresetOption[] = [
  {
    id: 'bento',
    title: 'Smart Bento Collage',
    desc: 'Dense repeating bento grid with zero gaps.',
    preview: PHOTO_COLLAGE_PRESETS[1].preview,
  },
  {
    id: 'masonry',
    title: 'Waterfall Masonry',
    desc: 'Multi-column natural photo height flow.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
        <div className="space-y-1"><div className="h-5 rounded bg-slate-700" /><div className="h-3 rounded bg-orange-300" /></div>
        <div className="space-y-1"><div className="h-3 rounded bg-slate-500" /><div className="h-5 rounded bg-slate-800" /></div>
        <div className="space-y-1"><div className="h-6 rounded bg-orange-400" /><div className="h-2 rounded bg-slate-600" /></div>
      </div>
    ),
  },
  ...PHOTO_COLLAGE_PRESETS,
];

export const VIDEO_GALLERY_PRESETS: ThemePresetOption[] = [
  {
    id: 'modern-playlist',
    title: 'Modern Playlist',
    desc: 'Hero player + featured playlist sidebar.',
    preview: (
      <div className="grid h-11 grid-cols-[2fr_1fr] gap-1 rounded-lg bg-slate-900 p-1.5">
        <div className="flex items-center justify-center rounded bg-slate-800"><span className="h-3 w-3 rounded-full bg-orange-500" /></div>
        <div className="space-y-1"><div className="h-2 rounded bg-white/30" /><div className="h-2 rounded bg-white/20" /><div className="h-2 rounded bg-white/20" /></div>
      </div>
    ),
  },
  {
    id: 'cinematic-grid',
    title: 'Cinematic Video Grid',
    desc: 'Clean multi-column video cards with theater popup.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1.5">
        <div className="flex items-center justify-center rounded bg-slate-800"><span className="h-2 w-2 rounded-full bg-orange-400" /></div>
        <div className="flex items-center justify-center rounded bg-slate-800"><span className="h-2 w-2 rounded-full bg-orange-400" /></div>
        <div className="flex items-center justify-center rounded bg-slate-800"><span className="h-2 w-2 rounded-full bg-orange-400" /></div>
      </div>
    ),
  },
  {
    id: 'horizontal-reel',
    title: 'Horizontal Video Reel',
    desc: 'Scrollable wide reel strip with snap cards.',
    preview: (
      <div className="flex h-11 items-center gap-1 overflow-hidden rounded-lg bg-slate-100 px-1.5">
        <div className="h-7 w-10 shrink-0 rounded bg-slate-800" />
        <div className="h-7 w-10 shrink-0 rounded bg-orange-500" />
        <div className="h-7 w-8 shrink-0 rounded bg-slate-700 opacity-70" />
      </div>
    ),
  },
  {
    id: 'bento-showcase',
    title: 'Bento Video Showcase',
    desc: 'Large featured lead clip + supporting grid tiles.',
    preview: PHOTO_COLLAGE_PRESETS[1].preview,
  },
  {
    id: '3d-cinema-stage',
    title: '3D Cinema Theater Stage',
    badge: '3D Stage',
    desc: 'Dark ambient glowing main stage + floating glass video dock.',
    preview: (
      <div className="flex h-11 flex-col gap-1 rounded-lg bg-gradient-to-b from-slate-900 to-black p-1.5 shadow-[0_4px_12px_rgba(234,88,12,0.45)]">
        <div className="flex flex-1 items-center justify-center rounded bg-slate-800 ring-1 ring-orange-400/50"><span className="h-2.5 w-2.5 rounded-full bg-orange-500" /></div>
        <div className="grid grid-cols-4 gap-0.5"><div className="h-1.5 rounded bg-orange-400" /><div className="h-1.5 rounded bg-white/25" /><div className="h-1.5 rounded bg-white/25" /><div className="h-1.5 rounded bg-white/25" /></div>
      </div>
    ),
  },
  {
    id: 'video-collage-mosaic',
    title: 'Featured Video Collage',
    badge: 'Collage',
    desc: '1 playable hero showcase paired with 2×2 glass play-badge collage.',
    preview: (
      <div className="grid h-11 grid-cols-2 gap-1 rounded-lg bg-slate-900 p-1">
        <div className="flex items-center justify-center rounded bg-orange-500/85"><span className="h-2.5 w-2.5 rounded-full bg-white" /></div>
        <div className="grid grid-cols-2 grid-rows-2 gap-0.5">
          <div className="rounded bg-slate-700" />
          <div className="rounded bg-slate-600" />
          <div className="rounded bg-slate-600" />
          <div className="rounded bg-slate-700" />
        </div>
      </div>
    ),
  },
];

export const SOCIAL_MAGIC_PRESETS: ThemePresetOption[] = [
  {
    id: 'social-followers',
    title: 'Social Follower Cards',
    badge: 'Community',
    desc: 'Platform-branded covers, avatar badges, & Follow/Subscribe buttons.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
        <div className="flex flex-col justify-between rounded bg-white p-0.5 shadow-sm"><div className="h-3 rounded-sm bg-blue-600" /><div className="h-1.5 w-full rounded bg-blue-500" /></div>
        <div className="flex flex-col justify-between rounded bg-white p-0.5 shadow-sm"><div className="h-3 rounded-sm bg-red-600" /><div className="h-1.5 w-full rounded bg-red-500" /></div>
        <div className="flex flex-col justify-between rounded bg-white p-0.5 shadow-sm"><div className="h-3 rounded-sm bg-orange-500" /><div className="h-1.5 w-full rounded bg-slate-800" /></div>
      </div>
    ),
  },
  {
    id: 'video-reels',
    title: 'Video Reels Cards',
    badge: 'Vertical 2:3',
    desc: 'Tall 2:3 dark-framed reel cards with centered platform play pill.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1.5 rounded-lg bg-slate-50 px-2 py-1">
        <div className="flex items-center justify-center rounded bg-slate-900"><span className="h-2 w-2 rounded-full bg-orange-500" /></div>
        <div className="flex items-center justify-center rounded bg-slate-900"><span className="h-2 w-2 rounded-full bg-red-500" /></div>
        <div className="flex items-center justify-center rounded bg-slate-900"><span className="h-2 w-2 rounded-full bg-blue-500" /></div>
      </div>
    ),
  },
  {
    id: '3d-social-stack',
    title: '3D Glass Social Showcase',
    badge: '3D Glass',
    desc: 'Offset 3D tinted shadow plates + frosted glass frames & ambient glow.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1.5 rounded-lg bg-gradient-to-r from-orange-50 via-white to-blue-50 px-1.5 py-1">
        <div className="relative"><div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded bg-blue-300" /><div className="relative h-full rounded border border-white bg-slate-900/90" /></div>
        <div className="relative"><div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded bg-rose-300" /><div className="relative h-full rounded border border-white bg-slate-900/90" /></div>
        <div className="relative"><div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded bg-orange-300" /><div className="relative h-full rounded border border-white bg-slate-900/90" /></div>
      </div>
    ),
  },
];

export const PROJECT_STYLE_PRESETS: ThemePresetOption[] = [
  {
    id: 'overlap-gallery',
    title: 'Overlap Gallery Cards',
    badge: 'Wide / Classic',
    desc: 'Polished white overlap sheet, soft gallery blur, glossy pink pill button.',
    preview: (
      <div className="flex h-11 flex-col overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
        <div className="h-5 bg-gradient-to-r from-slate-200 via-orange-100 to-slate-200" />
        <div className="-mt-1 flex flex-1 flex-col items-center justify-center rounded-t-lg bg-white px-2">
          <span className="h-1 w-8 rounded-full bg-slate-300" />
          <span className="mt-1 h-2 w-10 rounded-full bg-gradient-to-r from-[#FF007A] to-[#FF1F8B]" />
        </div>
      </div>
    ),
  },
  {
    id: 'flyer-poster-3d',
    title: '3D Flyer & Poster Stage',
    badge: 'Best for Flyers',
    desc: 'Uniform 3:4 zero-crop poster box, 3D offset back-plate, dark split CTA.',
    preview: (
      <div className="relative h-11 pr-1 pb-1">
        <div className="absolute inset-x-1 bottom-0 top-1 rounded-lg bg-orange-200/80" />
        <div className="relative flex h-full flex-col justify-between rounded-lg border border-slate-200 bg-white p-1">
          <div className="mx-auto h-4 w-5 rounded bg-gradient-to-b from-orange-100 to-slate-200" />
          <div className="h-1.5 w-full rounded bg-slate-950" />
        </div>
      </div>
    ),
  },
  {
    id: 'editorial-spotlight',
    title: '3D Glass Editorial Deck',
    badge: 'Dark Luxury',
    desc: 'Sculpted dark-glass card, luminous accent rim, dots & morphing CTA.',
    preview: (
      <div className="flex h-11 flex-col justify-between rounded-lg border border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950 p-1.5">
        <div className="flex items-center justify-between">
          <span className="rounded bg-orange-500 px-1 text-[6px] font-black text-white">01</span>
          <div className="h-3.5 w-8 rounded bg-slate-800" />
        </div>
        <div className="h-1.5 w-full rounded-full bg-white/20" />
      </div>
    ),
  },
];

export const POST_DESIGN_PRESETS: ThemePresetOption[] = [
  {
    id: 'newsroom',
    title: 'Newsroom',
    badge: 'Balanced',
    desc: 'Balanced left, lead and right columns.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
        <div className="space-y-1"><div className="h-4 rounded bg-white" /><div className="h-4 rounded bg-white" /></div>
        <div className="rounded bg-slate-900/85" />
        <div className="space-y-1"><div className="h-4 rounded bg-white" /><div className="h-4 rounded bg-white" /></div>
      </div>
    ),
  },
  {
    id: 'magazine',
    title: 'Magazine',
    badge: 'Editorial',
    desc: 'Large editorial lead with story rails.',
    preview: (
      <div className="grid h-11 grid-cols-[1.5fr_1fr] gap-1 rounded-lg bg-amber-50 p-1">
        <div className="rounded bg-white shadow-sm" />
        <div className="space-y-1"><div className="h-4 rounded bg-white" /><div className="h-4 rounded bg-white" /></div>
      </div>
    ),
  },
  {
    id: 'bento',
    title: 'Bento',
    badge: 'Modular',
    desc: 'Dense modular cards for mixed coverage.',
    preview: (
      <div className="grid h-11 grid-cols-2 grid-rows-2 gap-1 rounded-lg bg-slate-100 p-1">
        <div className="rounded bg-white" /><div className="rounded bg-orange-200" />
        <div className="rounded bg-slate-300" /><div className="rounded bg-white" />
      </div>
    ),
  },
  {
    id: 'portal',
    title: 'Portal',
    badge: 'High Density',
    desc: 'Compact high-volume news portal layout.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-slate-900 p-1">
        <div className="rounded bg-white/85" /><div className="rounded bg-white/85" /><div className="rounded bg-orange-400" />
      </div>
    ),
  },
];

export const CONTENT_THEME_PRESETS: ThemePresetOption[] = [
  {
    id: 'white',
    title: 'Clean White',
    desc: 'Crisp white surface for editorial copy & cards.',
    preview: <div className="h-11 rounded-lg border border-slate-200 bg-white p-1.5"><div className="h-2 w-8 rounded bg-slate-800" /><div className="mt-1 h-1.5 w-12 rounded bg-slate-300" /></div>,
  },
  {
    id: 'light',
    title: 'Soft Light',
    desc: 'Subtle warm slate canvas with crisp borders.',
    preview: <div className="h-11 rounded-lg border border-slate-200 bg-slate-100 p-1.5"><div className="h-2 w-8 rounded bg-slate-700" /><div className="mt-1 h-1.5 w-12 rounded bg-slate-400/60" /></div>,
  },
  {
    id: 'dark',
    title: 'Dark Slate',
    badge: 'Contrast',
    desc: 'Bold dark slate stage for high-contrast highlights.',
    preview: <div className="h-11 rounded-lg bg-slate-900 p-1.5"><div className="h-2 w-8 rounded bg-white" /><div className="mt-1 h-1.5 w-12 rounded bg-orange-400/80" /></div>,
  },
  {
    id: 'brand',
    title: 'Brand Gradient',
    badge: 'Accent',
    desc: 'Warm signature orange/rose brand gradient surface.',
    preview: <div className="h-11 rounded-lg bg-gradient-to-r from-orange-500 to-rose-500 p-1.5"><div className="h-2 w-8 rounded bg-white" /><div className="mt-1 h-1.5 w-12 rounded bg-white/75" /></div>,
  },
];

export const TEAM_CARD_PRESETS: ThemePresetOption[] = [
  {
    id: 'design1',
    title: 'Design 1 (Classic)',
    desc: 'Clean framed portrait card with role subtitle.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
        <div className="rounded bg-white shadow-sm" /><div className="rounded bg-white shadow-sm" /><div className="rounded bg-white shadow-sm" />
      </div>
    ),
  },
  {
    id: 'design2',
    title: 'Design 2 (Modern Premium)',
    badge: 'Elevated',
    desc: 'Elevated gradient portrait card with refined badge styling.',
    preview: (
      <div className="grid h-11 grid-cols-3 gap-1 rounded-lg bg-gradient-to-r from-orange-50 to-slate-100 p-1">
        <div className="rounded border border-orange-200 bg-white shadow-sm" /><div className="rounded border border-orange-200 bg-white shadow-sm" /><div className="rounded border border-orange-200 bg-white shadow-sm" />
      </div>
    ),
  },
];

