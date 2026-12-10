import { useDraggable, useDroppable } from '@dnd-kit/core';
import type { MouseEvent } from 'react';
import { CheckSquare, ChevronRight, Eye, Folder, Sparkles, Square, Trash2, Wand2 } from 'lucide-react';
import type { MediaFile, MediaFolder } from '../../../services/mediaService';
import { FilePreview } from '../../ui/MediaPicker';
import { formatBytes } from './formatBytes';

export function DroppableFolderCard({
  folder,
  onOpen,
}: {
  folder: MediaFolder;
  onOpen: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `folder:${folder.id}` });
  const directFiles = folder.fileCount ?? 0;
  const totalFiles = folder.totalFileCount ?? directFiles;
  const subfolders = folder.subfolderCount ?? 0;
  const metaParts: string[] = [];
  if (totalFiles > 0) {
    metaParts.push(
      subfolders > 0 && totalFiles !== directFiles
        ? `${directFiles} direct · ${totalFiles} total`
        : `${directFiles} ${directFiles === 1 ? 'file' : 'files'}`,
    );
  } else {
    metaParts.push('0 files');
  }
  if (subfolders > 0) {
    metaParts.push(`${subfolders} ${subfolders === 1 ? 'subfolder' : 'subfolders'}`);
  }

  return (
    <button
      ref={setNodeRef}
      type="button"
      title={`${folder.name} (${metaParts.join(' · ')})`}
      onClick={onOpen}
      className={`group flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
        isOver
          ? 'border-orange-500 bg-orange-100 ring-2 ring-orange-300'
          : 'border-slate-200 bg-white hover:border-orange-300 hover:bg-orange-50/40'
      }`}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600 group-hover:bg-orange-100">
        <Folder size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-bold text-slate-800">{folder.name}</span>
        <span className="mt-0.5 block truncate text-[10px] font-semibold text-slate-400">
          {metaParts.join(' · ')}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1">
        {totalFiles > 0 && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold text-slate-700 group-hover:bg-orange-100 group-hover:text-orange-700">
            {totalFiles}
          </span>
        )}
        {subfolders > 0 && <ChevronRight size={14} className="text-slate-300 group-hover:text-orange-500" />}
      </span>
    </button>
  );
}

export function DraggableFileCard({
  file,
  layout,
  active,
  checked,
  trash,
  onSelect,
  onToggleCheck,
  onPreview,
  onEdit,
  onOptimize,
}: {
  file: MediaFile;
  layout: 'grid' | 'list';
  active: boolean;
  checked: boolean;
  trash: boolean;
  onSelect: () => void;
  onToggleCheck: (event: MouseEvent) => void;
  onPreview: () => void;
  onEdit: () => void;
  onOptimize: () => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `file:${file.id}`,
    disabled: trash,
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      onClick={onSelect}
      className={`group relative cursor-pointer select-none rounded-2xl border transition ${
        layout === 'list' ? 'flex items-center gap-3 p-2.5' : 'flex flex-col p-2.5'
      } ${
        isDragging ? 'opacity-40' : ''
      } ${
        active
          ? 'border-orange-500 bg-orange-50/60 ring-2 ring-orange-200'
          : checked
            ? 'border-slate-900 bg-slate-50'
            : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm'
      }`}
    >
      <button
        type="button"
        aria-label={`Select ${file.name}`}
        onClick={onToggleCheck}
        onPointerDown={event => event.stopPropagation()}
        className={`z-10 grid h-6 w-6 shrink-0 place-items-center rounded-lg border transition ${
          layout === 'grid' ? 'absolute left-3.5 top-3.5' : ''
        } ${
          checked
            ? 'border-slate-900 bg-slate-900 text-white'
            : 'border-slate-300 bg-white/90 text-slate-400 opacity-90 group-hover:opacity-100'
        }`}
      >
        {checked ? <CheckSquare size={14} /> : <Square size={14} />}
      </button>

      <div
        className={`relative grid place-items-center overflow-hidden rounded-xl bg-slate-100 ${
          layout === 'grid' ? 'aspect-[4/3] w-full' : 'h-12 w-16 shrink-0'
        }`}
      >
        {trash ? <Trash2 className="text-slate-400" size={22} /> : <FilePreview file={file} />}
        {!trash && layout === 'grid' && (
          <div
            onPointerDown={event => event.stopPropagation()}
            className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-end gap-1 opacity-0 transition group-hover:opacity-100"
          >
            <button
              type="button"
              onClick={event => {
                event.stopPropagation();
                onPreview();
              }}
              aria-label={`Preview ${file.name}`}
              className="grid h-7 w-7 place-items-center rounded-lg bg-slate-950/80 text-white hover:bg-slate-950"
            >
              <Eye size={13} />
            </button>
            {file.type === 'photo' && (
              <>
                <button
                  type="button"
                  onClick={event => {
                    event.stopPropagation();
                    onOptimize();
                  }}
                  aria-label={`Optimize ${file.name}`}
                  className="grid h-7 w-7 place-items-center rounded-lg bg-orange-600/90 text-white hover:bg-orange-600"
                >
                  <Sparkles size={13} />
                </button>
                <button
                  type="button"
                  onClick={event => {
                    event.stopPropagation();
                    onEdit();
                  }}
                  aria-label={`Edit ${file.name}`}
                  className="grid h-7 w-7 place-items-center rounded-lg bg-slate-950/80 text-white hover:bg-slate-950"
                >
                  <Wand2 size={13} />
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className={`min-w-0 ${layout === 'grid' ? 'mt-2.5' : 'flex-1'}`}>
        <p className="truncate text-xs font-bold text-slate-900" title={file.name}>{file.name}</p>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
          <span>{formatBytes(file.size)}</span>
          {file.width && file.height ? <span>· {file.width}×{file.height}</span> : null}
          {file.isPublic && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black text-emerald-700">PUBLIC</span>}
        </div>
      </div>
    </div>
  );
}
