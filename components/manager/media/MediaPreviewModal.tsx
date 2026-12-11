import { useEffect } from 'react';
import { Download, X } from 'lucide-react';
import type { MediaFile } from '../../../services/mediaService';
import { formatBytes } from './formatBytes';

export function MediaPreviewModal({ file, onClose }: { file: MediaFile; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/85 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="relative max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-3xl bg-slate-900 p-4 text-white shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="truncate text-sm font-bold">{file.name} · {formatBytes(file.size)}</p>
          <button type="button" onClick={onClose} className="rounded-xl p-1.5 hover:bg-white/10" aria-label="Close preview">
            <X size={18} />
          </button>
        </div>
        <div className="grid max-h-[75vh] place-items-center overflow-auto rounded-2xl bg-black/40 p-2">
          {file.type === 'photo' ? (
            <img src={file.url} alt={file.alt || file.name} className="max-h-[72vh] w-auto object-contain" />
          ) : file.type === 'video' ? (
            <video src={file.url} controls autoPlay className="max-h-[72vh] w-full" />
          ) : file.mime?.startsWith('audio/') ? (
            <audio src={file.url} controls className="w-full max-w-md" />
          ) : (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-300">Preview opens via download for {file.mime || 'this file type'}.</p>
              <a href={file.url + '?download=1'} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-xs font-black text-white">
                <Download size={14} /> Download File
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
