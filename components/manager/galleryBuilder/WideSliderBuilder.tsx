import type { Dispatch, SetStateAction } from 'react';
import type { DisplayLoadStrategy, DisplayPlacement } from '../../../domain/media';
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
  wideFitMode: 'smart' | 'cover' | 'contain';
  setWideFitMode: Dispatch<SetStateAction<'smart' | 'cover' | 'contain'>>;
  wideWidth: number;
  setWideWidth: Dispatch<SetStateAction<number>>;
  wideHeight: number;
  setWideHeight: Dispatch<SetStateAction<number>>;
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
    setWideWidthMode, wideFitMode, setWideFitMode, wideWidth, setWideWidth, wideHeight, setWideHeight, showAdvanced,
  } = p;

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

        {/* Row 2: Compact Inline Autoplay, Speed, Banner Fit, Width Mode & Adjustable Height */}
        <div className="mt-2.5 grid grid-cols-2 gap-2.5 border-t border-slate-200/75 pt-2.5 sm:grid-cols-3 lg:grid-cols-[auto_96px_auto_150px_auto_minmax(170px,1fr)] lg:items-end">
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
                className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${
                  !displayAutoplay ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Off
              </button>
              <button
                type="button"
                aria-pressed={displayAutoplay}
                onClick={() => setDisplayAutoplay(true)}
                className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${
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

          <div>
            <span className={fieldLabel}>Image Fit</span>
            <div
              className="inline-flex h-9 items-center rounded-lg border border-slate-200/90 bg-white p-0.5"
              title="Smart auto-crops landscape photos head-safely edge-to-edge and keeps portrait flyers whole."
            >
              <button
                type="button"
                aria-pressed={wideFitMode === 'smart'}
                onClick={() => setWideFitMode('smart')}
                className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${
                  wideFitMode === 'smart' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Smart
              </button>
              <button
                type="button"
                aria-pressed={wideFitMode === 'cover'}
                onClick={() => setWideFitMode('cover')}
                className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${
                  wideFitMode === 'cover' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Fill
              </button>
              <button
                type="button"
                aria-pressed={wideFitMode === 'contain'}
                onClick={() => setWideFitMode('contain')}
                className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${
                  wideFitMode === 'contain' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Full
              </button>
            </div>
          </div>

          <label className="block min-w-0">
            <span className={fieldLabel}>Smart crop focus</span>
            <select
              value={wideFocalPoint}
              onChange={e => setWideFocalPoint(e.target.value)}
              className={fieldControl}
            >
              <option value="center">Center</option>
              <option value="top">Top (Show heads)</option>
              <option value="bottom">Bottom</option>
              <option value="fit-contain">Full image (No crop)</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
            </select>
          </label>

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

          <div className="col-span-2 sm:col-span-2 lg:col-span-1">
            <div className="mb-1 flex items-center justify-between text-[11.5px] font-semibold text-slate-700">
              <span>Canvas height</span>
              <span className="font-mono text-[11px] font-bold text-slate-900">{wideHeight}px</span>
            </div>
            <div className="flex h-9 items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-2.5">
              <input
                type="range"
                aria-label="Canvas height"
                min="160"
                max="620"
                step="10"
                value={Math.max(160, Math.min(620, wideHeight))}
                onChange={e => setWideHeight(Number(e.target.value))}
                className="w-full accent-slate-900"
              />
              <input
                type="number"
                aria-label="Canvas height px"
                min="120"
                max="900"
                value={wideHeight}
                onChange={e => setWideHeight(Number(e.target.value))}
                className="w-14 shrink-0 border-l border-slate-200 pl-2 text-right text-xs font-bold text-slate-800 outline-none"
              />
            </div>
          </div>
        </div>

        {/* Optional Collapsible Drawer: Page Loading & Custom Canvas Width */}
        {(showAdvanced || wideWidthMode === 'custom') && (
          <div className="mt-2.5 grid grid-cols-1 gap-2.5 border-t border-slate-200/75 pt-2.5 sm:grid-cols-2 lg:grid-cols-3">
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
