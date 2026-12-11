import React, { useEffect, useRef, useState } from 'react';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { FlipHorizontal, FlipVertical, RotateCcw, RotateCw, Save, Sliders, X } from 'lucide-react';
import type { ResizeFitMode } from '../../../domain/media';
import { mediaService, type MediaFile } from '../../../services/mediaService';

interface Props {
  file: MediaFile;
  onClose: () => void;
  onSaved: (updated: MediaFile, mode: 'copy' | 'replace') => void;
}

const ratios: Array<{ label: string; value: number }> = [
  { label: 'Free', value: Number.NaN },
  { label: '1:1', value: 1 },
  { label: '16:9', value: 16 / 9 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: '4:5', value: 4 / 5 },
];

const quickPresets: Array<{ label: string; w: number; h: number; fit: ResizeFitMode }> = [
  { label: 'Banner 1792×500', w: 1792, h: 500, fit: 'cover' },
  { label: 'Hero 1920×1080', w: 1920, h: 1080, fit: 'cover' },
  { label: 'OG 1200×630', w: 1200, h: 630, fit: 'cover' },
  { label: 'Square 1080×1080', w: 1080, h: 1080, fit: 'cover' },
];

export const PhotoEditorModal: React.FC<Props> = ({ file, onClose, onSaved }) => {
  const imageRef = useRef<HTMLImageElement>(null);
  const cropperRef = useRef<Cropper | null>(null);
  const [ratio, setRatio] = useState<number>(Number.NaN);
  const [flipX, setFlipX] = useState(false);
  const [flipY, setFlipY] = useState(false);
  const [resizeWidth, setResizeWidth] = useState<string>('');
  const [resizeHeight, setResizeHeight] = useState<string>('');
  const [resizeFit, setResizeFit] = useState<ResizeFitMode>('inside');
  const [lockAspect, setLockAspect] = useState(true);
  const [cropSize, setCropSize] = useState<{ w: number; h: number }>({ w: file.width ?? 0, h: file.height ?? 0 });
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [quality, setQuality] = useState(90);
  const [format, setFormat] = useState<'keep' | 'jpeg' | 'png' | 'webp' | 'avif'>('keep');
  const [stripMetadata, setStripMetadata] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = imageRef.current;
    if (!element) return;
    const cropper = new Cropper(element, {
      viewMode: 1,
      autoCropArea: 0.95,
      responsive: true,
      background: false,
      checkCrossOrigin: false,
      crop(event) {
        const w = Math.max(1, Math.round(event.detail.width));
        const h = Math.max(1, Math.round(event.detail.height));
        setCropSize({ w, h });
      },
    });
    cropperRef.current = cropper;
    return () => {
      cropper.destroy();
      cropperRef.current = null;
    };
  }, [file.id, file.url]);

  const applyAspectRatio = (next: number) => {
    setRatio(next);
    cropperRef.current?.setAspectRatio(next);
  };

  const rotateBy = (deg: number) => {
    cropperRef.current?.rotate(deg);
  };

  const toggleFlipX = () => {
    const next = !flipX;
    setFlipX(next);
    cropperRef.current?.scaleX(next ? -1 : 1);
  };

  const toggleFlipY = () => {
    const next = !flipY;
    setFlipY(next);
    cropperRef.current?.scaleY(next ? -1 : 1);
  };

  const resetAll = () => {
    cropperRef.current?.reset();
    setRatio(Number.NaN);
    cropperRef.current?.setAspectRatio(Number.NaN);
    setFlipX(false);
    setFlipY(false);
    setResizeWidth('');
    setResizeHeight('');
    setResizeFit('inside');
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setQuality(90);
    setFormat('keep');
    setStripMetadata(true);
  };

  const handleWidthChange = (value: string) => {
    setResizeWidth(value);
    const num = Number(value);
    if (lockAspect && num > 0 && cropSize.w > 0 && cropSize.h > 0) {
      setResizeHeight(String(Math.max(1, Math.round((num * cropSize.h) / cropSize.w))));
    }
  };

  const handleHeightChange = (value: string) => {
    setResizeHeight(value);
    const num = Number(value);
    if (lockAspect && num > 0 && cropSize.w > 0 && cropSize.h > 0) {
      setResizeWidth(String(Math.max(1, Math.round((num * cropSize.w) / cropSize.h))));
    }
  };

  const saveEdit = async (mode: 'copy' | 'replace') => {
    const cropper = cropperRef.current;
    if (!cropper) return;
    setSaving(true);
    setError('');
    try {
      const data = cropper.getData(true);
      const imageData = cropper.getImageData();
      const totalRotate = ((data.rotate % 360) + 360) % 360;
      const rw = resizeWidth ? Number(resizeWidth) : undefined;
      const rh = resizeHeight ? Number(resizeHeight) : undefined;
      const isFullUnrotated = totalRotate === 0 && !flipX && !flipY
        && data.x <= 1 && data.y <= 1
        && Math.abs(data.width - imageData.naturalWidth) <= 2
        && Math.abs(data.height - imageData.naturalHeight) <= 2;

      const updated = await mediaService.editImageAdvanced(file.id, {
        ...(!isFullUnrotated && {
          crop: {
            x: Math.max(0, data.x),
            y: Math.max(0, data.y),
            width: Math.max(1, data.width),
            height: Math.max(1, data.height),
          },
        }),
        ...(totalRotate !== 0 && { rotate: totalRotate }),
        ...(flipX && { flipX: true }),
        ...(flipY && { flipY: true }),
        ...((rw || rh) && { resize: { ...(rw ? { width: rw } : {}), ...(rh ? { height: rh } : {}), fit: resizeFit } }),
        brightness: brightness / 100,
        contrast: contrast / 100,
        saturation: saturation / 100,
        quality,
        format,
        stripMetadata,
        mode,
      });
      onSaved(updated, mode);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const filterCss = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;

  return (
    <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/70 p-4 backdrop-blur-sm">
      <section className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-950 text-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-base font-black">Pro Photo Studio · {file.name}</h2>
            <p className="text-xs text-slate-400">Selection: {cropSize.w} × {cropSize.h} px</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close photo editor" className="rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white">
            <X size={18} />
          </button>
        </header>

        <div className="grid flex-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_310px]">
          <div className="relative flex min-h-[340px] items-center justify-center overflow-hidden bg-slate-900 p-4">
            <div className="max-h-[62vh] w-full overflow-hidden" style={{ filter: filterCss }}>
              <img ref={imageRef} src={file.url} alt={file.name} className="block max-h-[60vh] max-w-full" />
            </div>
          </div>

          <aside className="space-y-4 overflow-y-auto border-t border-slate-800 bg-slate-950 p-5 text-xs lg:border-l lg:border-t-0">
            <div>
              <p className="font-black uppercase tracking-wider text-slate-400">Aspect Ratio</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {ratios.map(item => {
                  const active = (Number.isNaN(item.value) && Number.isNaN(ratio)) || item.value === ratio;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => applyAspectRatio(item.value)}
                      className={`rounded-lg px-2.5 py-1.5 font-bold transition ${
                        active ? 'bg-orange-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="font-black uppercase tracking-wider text-slate-400">Transform</p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                <button type="button" onClick={() => rotateBy(-90)} className="flex items-center justify-center gap-1 rounded-lg bg-slate-800 p-2 font-bold hover:bg-slate-700" title="Rotate Left">
                  <RotateCcw size={14} /> -90°
                </button>
                <button type="button" onClick={() => rotateBy(90)} className="flex items-center justify-center gap-1 rounded-lg bg-slate-800 p-2 font-bold hover:bg-slate-700" title="Rotate Right">
                  <RotateCw size={14} /> +90°
                </button>
                <button type="button" onClick={toggleFlipX} className={`flex items-center justify-center rounded-lg p-2 font-bold ${flipX ? 'bg-orange-600' : 'bg-slate-800 hover:bg-slate-700'}`} title="Flip Horizontal">
                  <FlipHorizontal size={15} />
                </button>
                <button type="button" onClick={toggleFlipY} className={`flex items-center justify-center rounded-lg p-2 font-bold ${flipY ? 'bg-orange-600' : 'bg-slate-800 hover:bg-slate-700'}`} title="Flip Vertical">
                  <FlipVertical size={15} />
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-800 pt-3">
              <div className="flex items-center justify-between">
                <p className="font-black uppercase tracking-wider text-slate-400">Resize Output (px)</p>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
                  <input type="checkbox" checked={lockAspect} onChange={e => setLockAspect(e.target.checked)} /> Lock ratio
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  max={12000}
                  placeholder={`Width (${cropSize.w})`}
                  value={resizeWidth}
                  onChange={e => handleWidthChange(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={12000}
                  placeholder={`Height (${cropSize.h})`}
                  value={resizeHeight}
                  onChange={e => handleHeightChange(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
                />
              </div>
              <select
                aria-label="Resize fit mode"
                value={resizeFit}
                onChange={e => setResizeFit(e.target.value as ResizeFitMode)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="inside">Fit inside (Preserve ratio)</option>
                <option value="cover">Smart crop (Cover · Attention)</option>
                <option value="contain">Contain (Full frame)</option>
              </select>
              <div className="flex flex-wrap gap-1">
                {quickPresets.map(preset => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setLockAspect(false);
                      setResizeWidth(String(preset.w));
                      setResizeHeight(String(preset.h));
                      setResizeFit(preset.fit);
                    }}
                    className="rounded-md bg-slate-800 px-2 py-1 text-[10px] font-bold text-slate-300 hover:bg-slate-700"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-slate-800 pt-3">
              <p className="flex items-center gap-1.5 font-black uppercase tracking-wider text-slate-400">
                <Sliders size={13} /> Adjustments
              </p>
              <label className="block">
                <div className="flex justify-between text-slate-300"><span>Brightness</span><span>{brightness}%</span></div>
                <input type="range" min={50} max={180} value={brightness} onChange={e => setBrightness(Number(e.target.value))} className="mt-1 w-full accent-orange-500" />
              </label>
              <label className="block">
                <div className="flex justify-between text-slate-300"><span>Contrast</span><span>{contrast}%</span></div>
                <input type="range" min={50} max={180} value={contrast} onChange={e => setContrast(Number(e.target.value))} className="mt-1 w-full accent-orange-500" />
              </label>
              <label className="block">
                <div className="flex justify-between text-slate-300"><span>Saturation</span><span>{saturation}%</span></div>
                <input type="range" min={0} max={180} value={saturation} onChange={e => setSaturation(Number(e.target.value))} className="mt-1 w-full accent-orange-500" />
              </label>
            </div>

            <div className="space-y-2 border-t border-slate-800 pt-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="text-slate-300">
                  Format
                  <select value={format} onChange={e => setFormat(e.target.value as 'keep' | 'jpeg' | 'png' | 'webp' | 'avif')} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white">
                    <option value="keep">Keep original</option>
                    <option value="jpeg">JPEG (MozJPEG)</option>
                    <option value="png">PNG</option>
                    <option value="webp">WebP</option>
                    <option value="avif">AVIF</option>
                  </select>
                </label>
                <label className="text-slate-300">
                  Quality ({quality}%)
                  <input type="range" min={10} max={100} value={quality} onChange={e => setQuality(Number(e.target.value))} className="mt-3 w-full accent-orange-500" />
                </label>
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-300">
                <input type="checkbox" checked={stripMetadata} onChange={e => setStripMetadata(e.target.checked)} />
                Strip camera EXIF metadata
              </label>
              <button type="button" onClick={resetAll} className="w-full rounded-lg border border-slate-700 py-1.5 font-bold text-slate-300 hover:bg-slate-800">
                Reset all edits
              </button>
            </div>

            {error && <p role="alert" className="rounded-lg bg-rose-950/70 p-2.5 text-rose-200">{error}</p>}
          </aside>
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-800 bg-slate-950 px-6 py-4">
          <button type="button" onClick={onClose} className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-bold text-slate-300 hover:bg-slate-800">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveEdit('replace')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-orange-500/60 bg-orange-950/40 px-4 py-2 text-xs font-black text-orange-300 hover:bg-orange-950 disabled:opacity-50"
          >
            <Save size={14} />
            Overwrite original
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void saveEdit('copy')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-5 py-2 text-xs font-black text-white hover:opacity-95 disabled:opacity-50"
          >
            <Save size={14} />
            Save as copy
          </button>
        </footer>
      </section>
    </div>
  );
};
