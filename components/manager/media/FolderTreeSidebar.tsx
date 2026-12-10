import React, { useEffect, useState } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { ChevronDown, ChevronRight, Folder, FolderOpen, FolderPlus, HardDrive, Layers, Pencil, Trash2 } from 'lucide-react';
import type { MediaLibraryStats } from '../../../domain/media';
import { mediaUploadLimitMb } from '../../../domain/media';
import type { MediaFolder } from '../../../services/mediaService';
import { formatBytes } from './formatBytes';

interface SidebarProps {
  folders: MediaFolder[];
  currentFolder: string | null;
  allFiles: boolean;
  trash: boolean;
  busy?: boolean;
  stats?: MediaLibraryStats;
  onSelectAll: () => void;
  onSelectRoot: () => void;
  onSelectFolder: (id: string) => void;
  onSelectTrash: () => void;
  onCreateSubfolder: (parentId: string) => void;
  onRenameFolder: (folder: MediaFolder) => void;
  onDeleteFolder: (folder: MediaFolder) => void;
}

function DroppableRow({
  id,
  active,
  depth = 0,
  onClick,
  actions,
  children,
}: {
  id: string;
  active: boolean;
  depth?: number;
  onClick: () => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div ref={setNodeRef} style={{ paddingLeft: `${depth * 12}px` }} className="group/row relative flex items-center gap-0.5">
      <button
        type="button"
        onClick={onClick}
        className={`flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold transition ${
          isOver
            ? 'bg-orange-100 text-orange-900 ring-2 ring-orange-400'
            : active
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        {children}
      </button>
      {actions}
    </div>
  );
}

export const FolderTreeSidebar: React.FC<SidebarProps> = ({
  folders,
  currentFolder,
  allFiles,
  trash,
  busy = false,
  stats,
  onSelectAll,
  onSelectRoot,
  onSelectFolder,
  onSelectTrash,
  onCreateSubfolder,
  onRenameFolder,
  onDeleteFolder,
}) => {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!currentFolder) return;
    const byId = new Map(folders.map(f => [f.id, f]));
    const ancestors: string[] = [];
    let cursor = byId.get(currentFolder)?.parentId ?? null;
    while (cursor) {
      ancestors.push(cursor);
      cursor = byId.get(cursor)?.parentId ?? null;
    }
    if (ancestors.length > 0) {
      setExpanded(prev => {
        const next = { ...prev };
        for (const id of ancestors) next[id] = true;
        return next;
      });
    }
  }, [currentFolder, folders]);

  const byParent = new Map<string | null, MediaFolder[]>();
  for (const folder of folders) {
    const key = folder.parentId ?? null;
    const list = byParent.get(key) ?? [];
    list.push(folder);
    byParent.set(key, list);
  }

  const toggle = (id: string, event: React.MouseEvent) => {
    event.stopPropagation();
    setExpanded(current => ({ ...current, [id]: !current[id] }));
  };

  const renderTree = (parentId: string | null, depth: number): React.ReactNode => {
    const children = byParent.get(parentId) ?? [];
    return children.map(folder => {
      const hasChildren = (byParent.get(folder.id)?.length ?? 0) > 0;
      const isOpen = Boolean(expanded[folder.id]);
      const isActive = !trash && !allFiles && currentFolder === folder.id;
      return (
        <div key={folder.id} className="space-y-0.5">
          <DroppableRow
            id={`folder:${folder.id}`}
            active={isActive}
            depth={depth}
            onClick={() => onSelectFolder(folder.id)}
            actions={
              <div
                className={`flex shrink-0 items-center gap-0.5 pr-1 transition ${
                  isActive ? 'opacity-100' : 'opacity-0 group-hover/row:opacity-100 focus-within:opacity-100'
                }`}
              >
                <button
                  type="button"
                  disabled={busy}
                  title={`New subfolder in ${folder.name}`}
                  aria-label={`New subfolder in ${folder.name}`}
                  onClick={event => {
                    event.stopPropagation();
                    setExpanded(current => ({ ...current, [folder.id]: true }));
                    onCreateSubfolder(folder.id);
                  }}
                  className="grid h-6 w-6 place-items-center rounded-lg text-slate-400 hover:bg-orange-100 hover:text-orange-700"
                >
                  <FolderPlus size={12} />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  title={`Rename ${folder.name}`}
                  aria-label={`Rename ${folder.name}`}
                  onClick={event => {
                    event.stopPropagation();
                    onRenameFolder(folder);
                  }}
                  className="grid h-6 w-6 place-items-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-900"
                >
                  <Pencil size={12} />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  title={`Delete ${folder.name}`}
                  aria-label={`Delete ${folder.name}`}
                  onClick={event => {
                    event.stopPropagation();
                    onDeleteFolder(folder);
                  }}
                  className="grid h-6 w-6 place-items-center rounded-lg text-slate-400 hover:bg-rose-100 hover:text-rose-700"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            }
          >
            {hasChildren ? (
              <span
                role="button"
                tabIndex={-1}
                onClick={e => toggle(folder.id, e)}
                className="grid h-4 w-4 shrink-0 place-items-center rounded hover:bg-white/20"
              >
                {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </span>
            ) : (
              <span className="w-4 shrink-0" />
            )}
            <Folder size={15} className={`shrink-0 ${isActive ? 'text-orange-400' : 'text-orange-600'}`} />
            <span className="min-w-0 flex-1 truncate">{folder.name}</span>
            {(folder.totalFileCount ?? folder.fileCount ?? 0) > 0 && (
              <span
                title={`${folder.fileCount ?? 0} direct files · ${folder.totalFileCount ?? folder.fileCount ?? 0} total`}
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-200/80 text-slate-600'
                }`}
              >
                {folder.totalFileCount ?? folder.fileCount}
              </span>
            )}
          </DroppableRow>
          {hasChildren && isOpen && renderTree(folder.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <aside className="flex flex-col justify-between gap-4 border-b border-slate-200 bg-slate-50/70 p-3 lg:border-b-0 lg:border-r">
      <div className="space-y-4">
        <div className="space-y-1">
          <p className="px-2 text-[10px] font-black uppercase tracking-wider text-slate-400">Workspace</p>
          <button
            type="button"
            onClick={onSelectAll}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
              !trash && allFiles ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Layers size={15} className={!trash && allFiles ? 'text-orange-400' : 'text-slate-500'} />
            <span>All files</span>
          </button>
          <DroppableRow id="folder:root" active={!trash && !allFiles && currentFolder === null} onClick={onSelectRoot}>
            <FolderOpen size={15} className={!trash && !allFiles && currentFolder === null ? 'text-orange-400' : 'text-slate-500'} />
            <span>Root folder</span>
          </DroppableRow>
          <button
            type="button"
            onClick={onSelectTrash}
            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-bold transition ${
              trash ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Trash2 size={15} className={trash ? 'text-white' : 'text-slate-500'} />
              <span>Trash</span>
            </span>
            {stats && stats.trashFiles > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${trash ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                {stats.trashFiles}
              </span>
            )}
          </button>
        </div>

        <div className="space-y-1">
          <p className="px-2 text-[10px] font-black uppercase tracking-wider text-slate-400">Folders</p>
          <div className="max-h-72 space-y-0.5 overflow-y-auto pr-0.5">
            {folders.length ? renderTree(null, 0) : <p className="px-2 py-2 text-xs text-slate-400">No folders yet</p>}
          </div>
        </div>
      </div>

      {stats && (
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-black text-slate-800">
            <HardDrive size={15} className="text-orange-600" />
            <span>Storage Summary</span>
          </div>
          <p className="mt-2 text-lg font-black text-slate-900">{formatBytes(stats.totalBytes + stats.trashBytes)}</p>
          <p className="text-[11px] text-slate-600">Active {formatBytes(stats.totalBytes)} · Trash {formatBytes(stats.trashBytes)}</p>
          <p className="text-[11px] text-slate-500">
            {stats.totalFiles} files · {stats.photos} photos · {stats.videos} videos
          </p>
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px]">
            <span className="font-semibold text-slate-500">Upload limits</span>
            <span className="text-right font-semibold text-slate-700">
              {stats.policy.maxFileSizeMb} MB per file<br />{mediaUploadLimitMb} MB per batch
            </span>
          </div>
        </div>
      )}
    </aside>
  );
};
