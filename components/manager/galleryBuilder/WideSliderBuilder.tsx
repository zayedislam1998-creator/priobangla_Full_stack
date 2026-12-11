import type { Dispatch, SetStateAction } from 'react';
import type { DisplayLoadStrategy, DisplayPlacement } from '../../../domain/media';
import { WIDE_BANNER_RATIOS } from '../../gallery/aspectRatios';
import { CompactThemeDropdown } from '../ui/CompactThemeDropdown';
import { placementLabels } from './displayBuilderConstants';
import { WIDE_SLIDER_PRESETS } from './ThemePresetPicker';

interface WideSliderBuilderProps {
  displayName: string;
  setDisplayName: Dispatch<SetStateAction<string>>;
  displayPlacement: DisplayPlacement;
  setDisplayPlacement: Dispatch<SetStateAction<DisplayPlacement>>;
  wideDesignStyle: string;
  setWideDesignStyle: Dispatch<SetStateAction<string>>;
  wideTransition: string;
  setWideTransition: Dispatch<SetStateAction<string>>;
  displayAutoplay: boolean;
  setDisplayAutoplay: Dispatch<SetStateAction<boolean>>;
  wideSpeed: number;
  setWideSpeed: Dispatch<SetStateAction<number>>;
  wideFocalPoint: string;
  setWideFocalPoint: Dispatch<SetStateAction<string>>;
  displayLoadStrategy: DisplayLoadStrategy;
  setDisplayLoadStrategy: Dispatch<SetStateAction<DisplayLoadStrategy>>;
  wideWidthMode: 'full' | 'custom';
  setWideWidthMode: Dispatch<SetStateAction<'full' | 'custom'>>;
  wideWidth: number;
  setWideWidth: Dispatch<SetStateAction<number>>;
  wideRatioPreset: string;
  setWideRatioPreset: Dispatch<SetStateAction<string>>;
  wideHeight: number;
  setWideHeight: Dispatch<SetStateAction<number>>;
  wideMobileMode: 'boost' | 'match' | 'tall-2-1';
  setWideMobileMode: Dispatch<SetStateAction<'boost' | 'match' | 'tall-2-1'>>;
  showAdvanced: boolean;
}

const fieldLabel = 'mb-1 block text-[11.5px] font-semibold text-slate-700';
const fieldControl =
  'h-9 w-full min-w-0 rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-200';

export function WideSliderBuilder(p: WideSliderBuilderProps) {
  const {
    displayName, setDisplayName, displayPlacement, setDisplayPlacement,
    wideDesignStyle, setWideDesignStyle, wideTransition, setWideTransition,
    displayAutoplay, setDisplayAutoplay, wideSpeed, setWideSpeed, wideFocalPoint,
    setWideFocalPoint, displayLoadStrategy, setDisplayLoadStrategy, wideWidthMode,
    setWideWidthMode, wideWidth, setWideWidth, wideRatioPreset, setWideRatioPreset,
    wideHeight, setWideHeight, wideMobileMode, setWideMobileMode, showAdvanced,
  } = p;

  const activeSpec = WIDE_BANNER_RATIOS.find(opt => opt.id === wideRatioPreset) ?? WIDE_BANNER_RATIOS[2];
  const referenceW = wideWidthMode === 'full' ? 1792 : Math.max(320, wideWidth);
  const naturalHeightForWidth = Math.max(120, Math.round(referenceW / activeSpec.value));

  const handleRatioSelect = (presetId: string) => {
    const found = WIDE_BANNER_RATIOS.find(opt => opt.id === presetId);
    if (!found) return;
    setWideRatioPreset(found.id);
    if (wideWidthMode === 'custom') {
      setWideHeight(Math.max(120, Math.round(referenceW / found.value)));
    } else {
      setWideHeight(found.defaultHeight);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Row 1: Core Identity, Slot, Active Design Theme Dropdown & Transition */}
      <section className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block min-w-0">
            <span className={fieldLabel}>Slider Title</span>
            <input
              name="gallery-display-title"
              autoComplete="off"
              value={displayName}
              onChange={e => setDisplayName(e.target.value)}
              placeholder="e.g. Slider-1, Eid Hero Banner"
              className={fieldControl}
            />
          </label>

          <label className="block min-w-0">
            <span className={fieldLabel}>Homepage Slot</span>
            <select
              value={displayPlacement}
              onChange={e => setDisplayPlacement(e.target.value as DisplayPlacement)}
              className={fieldControl}
            >
              {(['home_hero', 'unassigned', 'home_showcase', 'home_banner'] as DisplayPlacement[]).map(slot => (
                <option key={slot} value={slot}>
                  {slot === 'unassigned' ? 'Unassigned (Page Sections CMS)' : placementLabels[slot]}
                </option>
              ))}
            </select>
          </label>

          <CompactThemeDropdown
            label="Active Design"
            value={wideDesignStyle}
            options={WIDE_SLIDER_PRESETS}
            onChange={setWideDesignStyle}
            ariaLabel="Active Design Theme"
          />

          <label className="block min-w-0">
            <span className={fieldLabel}>Transition</span>
            <select
              value={wideTransition}
              onChange={e => setWideTransition(e.target.value)}
              className={fieldControl}
            >
              <option value="slide">Smooth slide</option>
              <option value="fade">Elegant fade</option>
              <option value="cards">3D Card stack</option>
              <option value="ken-burns">Ken Burns zoom</option>
              <option value="curtain">Curtain reveal</option>
            </select>
          </label>
        </div>

        {/* Row 2: Compact Autoplay, Speed, Banner Ratio, Manual Canvas Height, Mobile View & Crop */}
        <div className="mt-2.5 grid grid-cols-2 gap-2.5 border-t border-slate-200/75 pt-2.5 sm:grid-cols-3 lg:grid-cols-[auto_86px_minmax(155px,1fr)_minmax(150px,auto)_minmax(145px,1fr)_minmax(135px,1fr)] lg:items-end">
          <div>
            <span className={fieldLabel}>Autoplay</span>
            <div
              role="group"
              aria-label="Gallery automatic movement"
              className="inline-flex h-9 items-center rounded-lg border border-slate-200/90 bg-white p-0.5"
            >
              <button
                type="button"
                aria-pressed={!displayAutoplay}
                onClick={() => setDisplayAutoplay(false)}
                className={`h-full rounded-md px-2 text-[11px] font-bold transition ${
                  !displayAutoplay ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Off
              </button>
              <button
                type="button"
                aria-pressed={displayAutoplay}
                onClick={() => setDisplayAutoplay(true)}
                className={`h-full rounded-md px-2 text-[11px] font-bold transition ${
                  displayAutoplay ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                On
              </button>
            </div>
          </div>

          <label className="block min-w-0">
            <span className={fieldLabel}>Speed (ms)</span>
            <input
              type="number"
              min="1500"
              step="500"
              value={wideSpeed}
              onChange={e => setWideSpeed(Number(e.target.value))}
              className={fieldControl}
            />
          </label>

          <label className="block min-w-0">
            <span className={fieldLabel}>Banner Ratio</span>
            <select
              aria-label="Banner Ratio"
              value={activeSpec.id}
              onChange={e => handleRatioSelect(e.target.value)}
              className={fieldControl}
            >
              {WIDE_BANNER_RATIOS.map(opt => (
                <option key={opt.id} value={opt.id}>{opt.label}</option>
              ))}
            </select>
          </label>

          <div className="min-w-0">
            <div className="mb-1 flex items-center justify-between gap-1 text-[11.5px] font-semibold text-slate-700">
              <span>Canvas height</span>
              <span className="font-mono text-[10px] font-bold text-slate-500">
                {wideHeight < naturalHeightForWidth ? `Max ${wideHeight}px` : 'Ratio auto'}
              </span>
            </div>
            <div className="flex h-9 items-center rounded-lg border border-slate-200/90 bg-white">
              <button
                type="button"
                aria-label="Decrease canvas height"
                onClick={() => setWideHeight(h => Math.max(160, h - 20))}
                className="flex h-full w-8 shrink-0 items-center justify-center border-r border-slate-200 text-sm font-black text-slate-700 hover:bg-slate-100"
              >
                −
              </button>
              <input
                type="number"
                aria-label="Canvas height px"
                min="160"
                max="1600"
                step="10"
                value={wideHeight}
                onChange={e => setWideHeight(Math.max(160, Number(e.target.value) || 160))}
                className="h-full w-full min-w-[48px] bg-transparent px-1.5 text-center text-xs font-bold text-slate-900 outline-none"
              />
              <button
                type="button"
                aria-label="Increase canvas height"
                onClick={() => setWideHeight(h => Math.min(1600, h + 20))}
                className="flex h-full w-8 shrink-0 items-center justify-center border-l border-slate-200 text-sm font-black text-slate-700 hover:bg-slate-100"
              >
                +
              </button>
            </div>
          </div>

          <label className="block min-w-0">
            <span className={fieldLabel}>Mobile View</span>
            <select
              aria-label="Mobile View Mode"
              value={wideMobileMode}
              onChange={e => setWideMobileMode(e.target.value as 'boost' | 'match' | 'tall-2-1')}
              className={fieldControl}
            >
              <option value="boost">Mobile Extended (+22%)</option>
              <option value="match">Exact PC Ratio</option>
              <option value="tall-2-1">Mobile Tall (2:1)</option>
            </select>
          </label>

          <label className="block min-w-0">
            <span className={fieldLabel}>Smart crop focus</span>
            <select
              value={wideFocalPoint}
              onChange={e => setWideFocalPoint(e.target.value)}
              className={fieldControl}
            >
              <option value="center">Smart Auto (Heads Safe)</option>
              <option value="top">Top</option>
              <option value="bottom">Bottom</option>
              <option value="fit-contain">Fit full poster (No crop)</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
          </label>
        </div>

        {/* Optional Collapsible Drawer: Width Mode, Boxed Width & Loading Strategy */}
        {(showAdvanced || wideWidthMode === 'custom') && (
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 border-t border-slate-200/75 pt-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <span className={fieldLabel}>Width Mode</span>
              <div className="inline-flex h-9 items-center rounded-lg border border-slate-200/90 bg-white p-0.5">
                <button
                  type="button"
                  aria-pressed={wideWidthMode === 'full'}
                  onClick={() => setWideWidthMode('full')}
                  className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${
                    wideWidthMode === 'full' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Full
                </button>
                <button
                  type="button"
                  aria-pressed={wideWidthMode === 'custom'}
                  onClick={() => setWideWidthMode('custom')}
                  className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${
                    wideWidthMode === 'custom' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Boxed
                </button>
              </div>
            </div>
            {wideWidthMode === 'custom' && (
              <label className="block min-w-0">
                <span className={fieldLabel}>Canvas width (px)</span>
                <input
                  type="number"
                  min="320"
                  value={wideWidth}
                  onChange={e => setWideWidth(Number(e.target.value))}
                  className={fieldControl}
                />
              </label>
            )}
            {showAdvanced && (
              <label className="block min-w-0">
                <span className={fieldLabel}>Page Loading Strategy</span>
                <select
                  value={displayLoadStrategy}
                  onChange={e => setDisplayLoadStrategy(e.target.value as DisplayLoadStrategy)}
                  className={fieldControl}
                >
                  <option value="eager">Immediately (Recommended for Hero)</option>
                  <option value="viewport">Smart near screen</option>
                  <option value="interaction">Only on visitor click</option>
                </select>
              </label>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
