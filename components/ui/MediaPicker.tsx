import { lazy, Suspense } from 'react';
import { File, Film } from 'lucide-react';
import type { MediaFile } from '../../services/mediaService';

const UnifiedFileManager = lazy(() => import('../manager/MediaManager').then(module => ({ default: module.MediaManager })));

const buttonBase = 'inline-flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold focus-visible:outline-orange-600 disabled:cursor-not-allowed disabled:opacity-45';
export const libraryButton = buttonBase + ' border-slate-200 bg-white text-slate-700 hover:bg-slate-50';
export const libraryPrimary = buttonBase + ' border-orange-700 bg-orange-700 text-white hover:bg-orange-800';
export const libraryInput = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-orange-500 focus:outline-none';

export function filePreview(file: MediaFile) {
  return file.variants?.w320?.url || file.url;
}

export function FilePreview({ file }: { file: MediaFile }) {
  if (file.type === 'photo') return <img src={filePreview(file)} alt={file.alt || ''} loading="lazy" className="h-full w-full object-contain"/>;
  const Icon = file.type === 'video' ? Film : File;
  return <Icon size={32} strokeWidth={1.5} className="text-slate-400" aria-hidden="true"/>;
}

export function MediaPicker({ kind, multiple = false, onPick, onClose }: {
  kind?: 'photo' | 'video' | 'other';
  multiple?: boolean;
  onPick: (files: MediaFile[]) => void | Promise<void>;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-4"
      onKeyDown={event => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Smart File Manager"
        className="max-h-[92vh] w-full max-w-6xl overflow-y-auto rounded-3xl shadow-2xl"
      >
        <Suspense fallback={<div className="rounded-3xl bg-white p-10 text-center text-sm font-semibold text-slate-600">Opening Smart File Manager…</div>}>
          <UnifiedFileManager
            picker={{
              kind,
              multiple,
              requireSelection: true,
              title: multiple ? 'Smart File Manager · Upload, Optimize & Select' : 'Smart File Manager · Choose File',
              onApply: async files => {
                if (!files.length) return;
                await onPick(files);
              },
              onClose,
            }}
          />
        </Suspense>
      </div>
    </div>
  );
}
