import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Sparkles, Trash2, X } from 'lucide-react';
import type { OptimizeApplyResult, OptimizeFormat, OptimizeMode, OptimizeOptions, OptimizePreviewItem } from '../../../domain/media';
import { mediaService, type MediaFile } from '../../../services/mediaService';
import { formatBytes } from './formatBytes';

interface Props {
  files: MediaFile[];
  defaultQuality?: number;
  onClose: () => void;
  onComplete: (message: string) => void;
}

type PresetId = 'light' | 'balanced' | 'compact' | 'custom';
const analysisBatchSize = 4;

const presets: Array<{ id: PresetId; label: string; detail: string; options: OptimizeOptions }> = [
  {
    id: 'light',
    label: 'Light',
    detail: '92% quality · Original dimensions · Minimal loss',
    options: { quality: 92, maxWidth: 0, format: 'keep', stripMetadata: true },
  },
  {
    id: 'balanced',
    label: 'Balanced (Recommended)',
    detail: '82% MozJPEG/PNG · Max 2048px · Great savings',
    options: { quality: 82, maxWidth: 2048, format: 'keep', stripMetadata: true },
  },
  {
    id: 'compact',
    label: 'Web Compact',
    detail: '68% quality · Max 1440px · Fastest page load',
    options: { quality: 68, maxWidth: 1440, format: 'keep', stripMetadata: true },
  },
];

export const ImageOptimizerModal: React.FC<Props> = ({ files, defaultQuality = 82, onClose, onComplete }) => {
  const photos = useMemo(() => files.filter(file => file.type === 'photo'), [files]);
  const [preset, setPreset] = useState<PresetId>('balanced');
  const [options, setOptions] = useState<OptimizeOptions>({
    quality: defaultQuality,
    maxWidth: 2048,
    format: 'keep',
    stripMetadata: true,
  });
  const [mode, setMode] = useState<OptimizeMode>('replace');
  const [deleteOriginals, setDeleteOriginals] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [previews, setPreviews] = useState<OptimizePreviewItem[]>([]);
  const [results, setResults] = useState<OptimizeApplyResult[] | null>(null);
  const [error, setError] = useState('');
  const previewRequest = useRef<AbortController | null>(null);

  const ids = useMemo(() => photos.map(photo => photo.id), [photos]);
  const candidates = previews.filter(item => !item.error && item.savedBytes > 0).map(item => item.id);

  const runPreview = async (nextOptions = options) => {
    if (!ids.length) return;
    previewRequest.current?.abort();
    const request = new AbortController();
    previewRequest.current = request;
    setPreviewing(true);
    setPreviews([]);
    setResults(null);
    setError('');
    try {
      const items: OptimizePreviewItem[] = [];
      for (let offset = 0; offset < ids.length; offset += analysisBatchSize) {
        const response = await mediaService.previewOptimize(ids.slice(offset, offset + analysisBatchSize), nextOptions, request.signal);
        if (request.signal.aborted) return;
        items.push(...response.items);
        setPreviews([...items]);
      }
    } catch (cause) {
      if (!request.signal.aborted) setError((cause as Error).message);
    } finally {
      if (previewRequest.current === request) {
        previewRequest.current = null;
        setPreviewing(false);
      }
    }
  };

  useEffect(() => {
    void runPreview(options);
    return () => previewRequest.current?.abort();
  }, [ids.join(',')]);

  const changeOptions = (changes: Partial<OptimizeOptions>) => {
    previewRequest.current?.abort();
    setPreset('custom');
    setPreviews([]);
    setResults(null);
    setError('');
    setOptions(current => ({ ...current, ...changes }));
  };

  const choosePreset = (id: PresetId) => {
    setPreset(id);
    const found = presets.find(item => item.id === id);
    if (found) {
      setOptions(found.options);
      void runPreview(found.options);
    }
  };

  const totals = useMemo(() => {
    const before = previews.reduce((sum, item) => sum + item.currentBytes, 0);
    const after = previews.reduce((sum, item) => sum + Math.min(item.currentBytes, item.optimizedBytes), 0);
    const saved = Math.max(0, before - after);
    const percent = before > 0 ? Math.round((saved / before) * 100) : 0;
    return { before, after, saved, percent };
  }, [previews]);

  const applyOptimization = async () => {
    if (!candidates.length || previewing || applying) return;
    setApplying(true);
    setError('');
    const applied: OptimizeApplyResult[] = [];
    try {
      for (let offset = 0; offset < candidates.length; offset += analysisBatchSize) {
        const batch = candidates.slice(offset, offset + analysisBatchSize);
        const response = await mediaService.optimizeFiles(batch, options, mode, mode === 'copy' && deleteOriginals);
        applied.push(...response.results);
      }
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      if (applied.length) setResults(applied);
      const saved = applied.filter(item => !item.error);
      if (saved.length) onComplete(`Optimized ${saved.length} image(s), saved ${formatBytes(saved.reduce((sum, item) => sum + item.savedBytes, 0))}.`);
      setApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <section className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-600 text-white shadow-sm">
              <Sparkles size={20} />
            </span>
            <div>
              <h2 className="text-lg font-black text-slate-900">Smart Image Optimizer</h2>
              <p className="text-xs text-slate-500">
                {photos.length} image(s) · Review potential savings before saving changes.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={applying} aria-label="Close optimizer" className="rounded-xl p-2 text-slate-500 hover:bg-slate-200 disabled:opacity-50">
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {!photos.length && (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm font-semibold text-slate-500">
              Select one or more photos in this folder to optimize.
            </p>
          )}

          {photos.length > 0 && (
            <>
              <div className="grid gap-2.5 md:grid-cols-3">
                {presets.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={applying}
                    onClick={() => choosePreset(item.id)}
                    className={`rounded-2xl border p-3.5 text-left transition ${
                      preset === item.id ? 'border-orange-500 bg-orange-50 ring-2 ring-orange-200' : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <p className="text-sm font-black text-slate-900">{item.label}</p>
                    <p className="mt-1 text-xs text-slate-500">{item.detail}</p>
                  </button>
                ))}
              </div>

              <fieldset disabled={applying} className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
                <label className="text-xs font-bold text-slate-700">
                  Quality ({options.quality}%)
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={options.quality}
                    onChange={event => changeOptions({ quality: Number(event.target.value) })}
                    className="mt-2 w-full accent-orange-600"
                  />
                </label>

                <label className="text-xs font-bold text-slate-700">
                  Max Width
                  <select
                    value={options.maxWidth}
                    onChange={event => changeOptions({ maxWidth: Number(event.target.value) })}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                  >
                    <option value={0}>Keep original</option>
                    <option value={2560}>2560 px (2.5K)</option>
                    <option value={2048}>2048 px</option>
                    <option value={1920}>1920 px (Full HD)</option>
                    <option value={1440}>1440 px</option>
                    <option value={1280}>1280 px</option>
                  </select>
                </label>

                <label className="text-xs font-bold text-slate-700">
                  Output Format
                  <select
                    value={options.format}
                    onChange={event => changeOptions({ format: event.target.value as OptimizeFormat })}
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                  >
                    <option value="keep">Keep original (JPEG / PNG)</option>
                    <option value="jpeg">JPEG (MozJPEG)</option>
                    <option value="png">PNG (Palette)</option>
                    <option value="webp">WebP</option>
                    <option value="avif">AVIF</option>
                  </select>
                </label>

                <div className="flex flex-col justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                    <input
                      type="checkbox"
                      checked={options.stripMetadata !== false}
                      onChange={event => changeOptions({ stripMetadata: event.target.checked })}
                    />
                    Strip camera EXIF
                  </label>
                  <button
                    type="button"
                    disabled={previewing || applying}
                    onClick={() => void runPreview(options)}
                    className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-black text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {previewing ? 'Analyzing…' : 'Preview savings'}
                  </button>
                </div>
              </fieldset>

              <fieldset disabled={applying} className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-black uppercase tracking-wider text-slate-400">Save Mode</p>
                <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                  <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${mode === 'replace' ? 'border-orange-500 bg-orange-50/70' : 'border-slate-200'}`}>
                    <input type="radio" name="opt-mode" checked={mode === 'replace'} onChange={() => setMode('replace')} className="mt-1" />
                    <div>
                      <p className="text-xs font-black text-slate-900">Replace Original (Delete heavy original permanently)</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">Deletes the old heavy file and keeps only this optimized file in-place so URLs stay intact.</p>
                    </div>
                  </label>
                  <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${mode === 'copy' ? 'border-orange-500 bg-orange-50/70' : 'border-slate-200'}`}>
                    <input type="radio" name="opt-mode" checked={mode === 'copy'} onChange={() => setMode('copy')} className="mt-1" />
                    <div>
                      <p className="text-xs font-black text-slate-900">Save Optimized Copies</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">Creates new optimized files alongside originals (optional cleanup below).</p>
                    </div>
                  </label>
                </div>
                {mode === 'copy' && (
                  <label className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
                    <input type="checkbox" checked={deleteOriginals} onChange={event => setDeleteOriginals(event.target.checked)} />
                    <Trash2 size={14} /> Delete old unoptimized originals automatically (only if not referenced in posts/projects)
                  </label>
                )}
              </fieldset>

              {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-700">{error}</p>}

              {results ? (
                <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <div className="flex items-center gap-2 text-sm font-black text-emerald-900">
                    <CheckCircle2 size={18} /> Optimization complete
                  </div>
                  <div className="max-h-52 space-y-1.5 overflow-y-auto text-xs">
                    {results.map(item => (
                      <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2">
                        <span className="font-bold text-slate-800">{item.name}</span>
                        {item.error ? (
                          <span className="text-rose-700">{item.error}</span>
                        ) : (
                          <span className="font-semibold text-emerald-700">
                            {formatBytes(item.previousBytes)} → {formatBytes(item.optimizedBytes)}
                            {item.savedBytes > 0 ? ` (-${formatBytes(item.savedBytes)})` : ''}
                            {item.deletedOriginal ? ' · Original deleted' : ''}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-slate-200">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900 px-4 py-2.5 text-xs text-white">
                    <span className="font-bold">Estimated Savings Preview</span>
                    {previewing ? (
                      <span className="inline-flex items-center gap-1.5 text-orange-300"><Loader2 size={13} className="animate-spin" /> Analyzed {previews.length} of {photos.length}</span>
                    ) : (
                      <span className="font-black text-emerald-400">
                        {formatBytes(totals.before)} → {formatBytes(totals.after)} ({totals.percent}% smaller, saves {formatBytes(totals.saved)})
                      </span>
                    )}
                  </div>
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {previews.map(item => (
                      <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold text-slate-800">{item.name}</p>
                          <p className="text-[11px] text-slate-400">
                            {item.currentWidth}×{item.currentHeight} → {item.width}×{item.height} · {item.targetMime.replace('image/', '').toUpperCase()}
                          </p>
                        </div>
                        {item.error ? (
                          <span className="text-rose-600">{item.error}</span>
                        ) : (
                          <div className="text-right">
                            <span className="font-bold text-slate-700">{formatBytes(item.currentBytes)} → {formatBytes(item.optimizedBytes)}</span>
                            <span className={`ml-2 rounded-full px-2 py-0.5 text-[10px] font-black ${item.savedBytes > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                              {item.savedBytes > 0 ? `-${item.savedPercent}%` : 'No savings with these settings'}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button type="button" onClick={onClose} disabled={applying} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
            {results ? 'Done' : 'Cancel'}
          </button>
          {!results && photos.length > 0 && (
            <button
              type="button"
              disabled={applying || previewing || candidates.length === 0}
              onClick={() => void applyOptimization()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-5 py-2 text-xs font-black text-white shadow-sm hover:opacity-95 disabled:opacity-50"
            >
              {applying ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {applying ? 'Optimizing…' : mode === 'replace' ? `Optimize & replace (${candidates.length})` : `Save optimized copies (${candidates.length})`}
            </button>
          )}
        </footer>
      </section>
    </div>
  );
};
