import React, { useRef, useState } from 'react';
import { Expand, Maximize2, Move, Save, Target, X } from 'lucide-react';

export interface SavedFocalPoint {
  x: number;
  y: number;
  scale?: number;
  smartFit?: boolean;
}

// Interactive crop & full-frame visual adjuster persisted to CSS object-position, scale, and smartFit.
export const FocusPointPicker: React.FC<{
  src: string;
  displayTab: string;
  initialPoint: SavedFocalPoint | null;
  customAspect?: string;
  defaultSmartFit?: boolean;
  onSave: (point: SavedFocalPoint | null) => void;
  onClose: () => void;
}> = ({ src, displayTab, initialPoint, customAspect, defaultSmartFit = false, onSave, onClose }) => {
  const [point, setPoint] = useState<{ x: number; y: number }>({
    x: initialPoint?.x ?? 50,
    y: initialPoint?.y ?? (defaultSmartFit ? 50 : 25),
  });
  const [scale, setScale] = useState<number>(Math.max(1, initialPoint?.scale ?? 1));
  const [smartFit, setSmartFit] = useState<boolean>(initialPoint?.smartFit ?? defaultSmartFit);
  const [isDragging, setIsDragging] = useState(false);
  const [imgNaturalSize, setImgNaturalSize] = useState<{ w: number; h: number } | null>(null);

  const startingRatio =
    customAspect ||
    (displayTab === 'wide_slider' ? '1792/500' : displayTab === 'slider' ? '4/3' : '16/9');
  const [previewRatio, setPreviewRatio] = useState<string>(startingRatio);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; startPoint: { x: number; y: number } }>({
    mouseX: 0,
    mouseY: 0,
    startPoint: { x: 50, y: 25 },
  });

  const handleStart = (clientX: number, clientY: number) => {
    setIsDragging(true);
    dragStartRef.current = {
      mouseX: clientX,
      mouseY: clientY,
      startPoint: { ...point },
    };
  };

  const handleMove = (clientX: number, clientY: number) => {
    if (!isDragging || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const deltaX = clientX - dragStartRef.current.mouseX;
    const deltaY = clientY - dragStartRef.current.mouseY;

    if (smartFit) {
      const pctX = (deltaX / rect.width) * 100;
      const pctY = (deltaY / rect.height) * 100;
      setPoint({
        x: Math.max(0, Math.min(100, Math.round(dragStartRef.current.startPoint.x + pctX))),
        y: Math.max(0, Math.min(100, Math.round(dragStartRef.current.startPoint.y + pctY))),
      });
      return;
    }

    if (!imgNaturalSize) return;
    const W_box = rect.width;
    const H_box = rect.height;
    const W_img = imgNaturalSize.w;
    const H_img = imgNaturalSize.h;
    const imgScale = Math.max(W_box / W_img, H_box / H_img);
    const w = W_img * imgScale;
    const h = H_img * imgScale;
    const O_x = Math.max(40, w - W_box);
    const O_y = Math.max(40, h - H_box);
    const deltaXPercent = (deltaX / (O_x * Math.max(1, scale))) * 100;
    const deltaYPercent = (deltaY / (O_y * Math.max(1, scale))) * 100;

    setPoint({
      x: Math.max(0, Math.min(100, Math.round(dragStartRef.current.startPoint.x - deltaXPercent))),
      y: Math.max(0, Math.min(100, Math.round(dragStartRef.current.startPoint.y - deltaYPercent))),
    });
  };

  const handleEnd = () => setIsDragging(false);

  // Never scale below 1.0 in crop/fit mode so zero black border gaps ever appear
  const handleZoomOut = () => setScale(s => Math.max(1, Number((s - 0.1).toFixed(2))));
  const handleZoomIn = () => setScale(s => Math.min(2.5, Number((s + 0.1).toFixed(2))));

  const customRatioStyle =
    previewRatio === customAspect && customAspect?.includes('/')
      ? { aspectRatio: customAspect }
      : undefined;

  const aspectClass = customRatioStyle
    ? ''
    : previewRatio === '870/260'
      ? 'aspect-[870/260]'
      : previewRatio === '16/9'
        ? 'aspect-video'
        : previewRatio === '4/3'
          ? 'aspect-[4/3]'
          : previewRatio === '1/1'
            ? 'aspect-square'
            : previewRatio === '21/9'
              ? 'aspect-[21/9]'
              : 'aspect-video';

  const offsetX = smartFit ? (point.x - 50) : 0;
  const offsetY = smartFit ? (point.y - 50) : 0;
  const imgStyle: React.CSSProperties = smartFit
    ? {
        objectPosition: 'center',
        transform: `translate(${offsetX}%, ${offsetY}%) scale(${scale})`,
      }
    : {
        objectPosition: `${point.x}% ${point.y}%`,
        transform: scale !== 1 ? `scale(${scale})` : undefined,
      };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/95 backdrop-blur-sm p-3 md:p-6">
      <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Header — crisp single row on desktop */}
        <div className="flex items-start justify-between gap-3 border-b bg-white px-5 py-3.5 shrink-0">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Target className="shrink-0 text-slate-900" size={18} />
              <span className="truncate">Adjust Visible Area &amp; Framing</span>
            </h3>
            <p className="mt-0.5 text-[11px] font-medium text-slate-500">
              {smartFit
                ? 'Full Photo Mode: Keeps 100% of tall posters/flyers uncropped inside the box.'
                : 'Fill & Crop Mode: Image fills edge-to-edge cleanly. Drag up/down or zoom to frame people perfectly.'}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => { setSmartFit(true); setPoint({ x: 50, y: 50 }); setScale(1); }}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ${
                  smartFit ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Maximize2 size={12} /> Full Photo
              </button>
              <button
                type="button"
                onClick={() => { setSmartFit(false); setPoint(prev => ({ x: prev.x, y: prev.y === 50 ? 25 : prev.y })); setScale(1); }}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-bold transition ${
                  !smartFit ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Expand size={12} /> Fill &amp; Crop
              </button>
            </div>

            <select
              aria-label="Preview ratio"
              value={previewRatio}
              onChange={e => setPreviewRatio(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none"
            >
              {customAspect && <option value={customAspect}>Current Slider Box</option>}
              <option value="870/260">Wide Slider (3.3:1)</option>
              <option value="21/9">Cinematic (21:9)</option>
              <option value="16/9">Banner / Hero (16:9)</option>
              <option value="4/3">Standard Slider (4:3)</option>
              <option value="1/1">Square Grid (1:1)</option>
            </select>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Repositioning Canvas — mirrors exact live slider output */}
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto bg-slate-950 p-4 sm:p-8">
          <div
            ref={containerRef}
            className={`relative w-full cursor-move select-none overflow-hidden rounded-xl bg-slate-900 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.6)] ring-2 ring-white/20 ${aspectClass}`}
            style={{ maxHeight: '58vh', maxWidth: '100%', ...customRatioStyle }}
            onMouseDown={e => handleStart(e.clientX, e.clientY)}
            onMouseMove={e => handleMove(e.clientX, e.clientY)}
            onMouseUp={handleEnd}
            onMouseLeave={handleEnd}
            onTouchStart={e => handleStart(e.touches[0].clientX, e.touches[0].clientY)}
            onTouchMove={e => { e.preventDefault(); handleMove(e.touches[0].clientX, e.touches[0].clientY); }}
            onTouchEnd={handleEnd}
          >
            {smartFit && (
              <img
                src={src}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
              />
            )}

            <img
              src={src}
              alt="Reposition preview"
              onLoad={e => {
                setImgNaturalSize({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight,
                });
              }}
              className={`pointer-events-none relative z-[1] h-full w-full select-none transition-transform duration-75 ${
                smartFit ? 'object-contain drop-shadow-2xl' : 'object-cover'
              }`}
              style={imgStyle}
              draggable={false}
            />

            {/* Subtle alignment guides */}
            <div className="pointer-events-none absolute inset-x-0 top-1/3 z-[2] h-px bg-white/15" />
            <div className="pointer-events-none absolute inset-x-0 top-2/3 z-[2] h-px bg-white/15" />
            <div className="pointer-events-none absolute inset-y-0 left-1/3 z-[2] w-px bg-white/15" />
            <div className="pointer-events-none absolute inset-y-0 left-2/3 z-[2] w-px bg-white/15" />

            <div className="pointer-events-none absolute bottom-3 right-3 z-[3] flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/70 px-2 py-1 text-[10px] font-semibold text-white backdrop-blur-sm">
                <Move size={11} /> {smartFit ? 'Full Fit' : 'Crop'} · {point.x}%, {point.y}%
              </span>
              {scale !== 1 && (
                <span className="rounded-md bg-orange-600/90 px-2 py-1 font-mono text-[10px] font-bold text-white">
                  {Math.round(scale * 100)}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Footer Zoom & Save */}
        <div className="flex flex-col items-center justify-between gap-3 border-t bg-slate-50 px-5 py-3.5 sm:flex-row shrink-0">
          <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => {
                onSave(null);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <X size={12} /> Reset to Auto
            </button>

            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1">
              <span className="text-[11px] font-semibold text-slate-600">Zoom</span>
              <button
                type="button"
                onClick={handleZoomOut}
                className="flex h-6 w-6 items-center justify-center rounded bg-slate-100 text-sm font-bold text-slate-700 hover:bg-slate-200"
                aria-label="Zoom out"
              >
                -
              </button>
              <input
                type="range"
                aria-label="Zoom percentage"
                min="1"
                max="2.5"
                step="0.05"
                value={scale}
                onChange={e => setScale(Number(e.target.value))}
                className="w-24 sm:w-32 accent-slate-900"
              />
              <button
                type="button"
                onClick={handleZoomIn}
                className="flex h-6 w-6 items-center justify-center rounded bg-slate-100 text-sm font-bold text-slate-700 hover:bg-slate-200"
                aria-label="Zoom in"
              >
                +
              </button>
              <span className="w-10 text-right font-mono text-[11px] font-bold text-slate-800">
                {Math.round(scale * 100)}%
              </span>
            </div>
          </div>

          <div className="flex w-full gap-2 sm:w-auto">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 sm:flex-none"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave({ x: point.x, y: point.y, scale, smartFit });
                onClose();
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-orange-600 px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-orange-700 sm:flex-none"
            >
              <Save size={14} />
              Save Focus
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
