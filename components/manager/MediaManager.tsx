import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  CheckSquare,
  CloudDownload,
  Copy,
  Download,
  Eye,
  FileArchive,
  FilePenLine,
  Folder,
  FolderOpen,
  FolderPlus,
  Grid2X2,
  HardDrive,
  List,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { useMediaLibrary } from '../../hooks/useMediaLibrary';
import { mediaService, type MediaFile, type MediaFolder } from '../../services/mediaService';
import { mediaUploadLimitMb } from '../../domain/media';
import { FilePreview, libraryButton, libraryInput, libraryPrimary } from '../ui/MediaPicker';
import { FolderTreeSidebar } from './media/FolderTreeSidebar';
import { formatBytes } from './media/formatBytes';
import { ImageOptimizerModal } from './media/ImageOptimizerModal';
import { PhotoEditorModal } from './media/PhotoEditorModal';
import { SmartUploadQueue, type QueueTransfer } from './media/SmartUploadQueue';

type Props = { canSync?: boolean; notify?: (message: string, type?: 'success' | 'error' | 'info') => void };
type Destination = string | null;

const compactControl =
  'rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-orange-500 focus:outline-none';

function buildFolderOptions(folders: MediaFolder[]): Array<{ id: string; label: string }> {
  const byParent = new Map<string | null, MediaFolder[]>();
  for (const folder of folders) {
    const key = folder.parentId ?? null;
    const list = byParent.get(key) ?? [];
    list.push(folder);
    byParent.set(key, list);
  }
  const result: Array<{ id: string; label: string }> = [];
  const walk = (parentId: string | null, prefix: string) => {
    for (const item of byParent.get(parentId) ?? []) {
      const label = prefix ? `${prefix} / ${item.name}` : item.name;
      result.push({ id: item.id, label });
      walk(item.id, label);
    }
  };
  walk(null, '');
  return result;
}

function parseImageLinks(value: string) {
  const links = value.match(/https?:\/\/[^\s"'<>]+/gi) ?? [];
  return [...new Set(links.map(link => link.replace(/&amp;/g, '&').replace(/[),;]+$/, '')))];
}

function DroppableFolderCard({
  folder,
  onOpen,
}: {
  folder: MediaFolder;
  onOpen: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `folder:${folder.id}` });
  return (
    <button
      ref={setNodeRef}
      type="button"
      title={folder.name}
      onClick={onOpen}
      className={`group flex items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition ${
        isOver
          ? 'border-orange-500 bg-orange-100 ring-2 ring-orange-300'
          : 'border-slate-200 bg-white hover:border-orange-300 hover:bg-orange-50/40'
      }`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-600 group-hover:bg-orange-100">
        <Folder size={17} />
      </span>
      <span className="min-w-0 flex-1 truncate text-xs font-bold text-slate-800">{folder.name}</span>
    </button>
  );
}

function DraggableFileCard({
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
  onToggleCheck: (event: React.MouseEvent) => void;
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

export const MediaManager = ({ notify, canSync }: Props) => {
  const [folder, setFolder] = useState<Destination>(null);
  const [allFiles, setAllFiles] = useState(true);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('newest');
  const [trash, setTrash] = useState(false);
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [syncReport, setSyncReport] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderParentId, setNewFolderParentId] = useState('');
  const [folderName, setFolderName] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [links, setLinks] = useState('');
  const [transfers, setTransfers] = useState<QueueTransfer[]>([]);
  const [transferFolder, setTransferFolder] = useState<Destination>(null);
  const [optimizerFiles, setOptimizerFiles] = useState<MediaFile[] | null>(null);
  const [editorFile, setEditorFile] = useState<MediaFile | null>(null);
  const [previewFile, setPreviewFile] = useState<MediaFile | null>(null);
  const [draggingFile, setDraggingFile] = useState<MediaFile | null>(null);
  const [isDraggingUpload, setIsDraggingUpload] = useState(false);

  const uploadInput = useRef<HTMLInputElement>(null);
  const currentTransfer = useRef<AbortController | null>(null);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  const { folders, files, cursor, folderMissing, loading, refreshing, loadError, refresh, loadMore } =
    useMediaLibrary(trash || search.trim() || allFiles ? 'all' : folder, search, type, trash, true, sort);

  const statsQuery = useQuery({
    queryKey: ['library', 'files', 'stats'],
    queryFn: ({ signal }) => mediaService.getStats(signal),
  });

  useEffect(() => {
    if (folderMissing) {
      setFolder(null);
      setAllFiles(true);
      setSelectedId(null);
    }
  }, [folderMissing]);

  useEffect(() => {
    setSelectedIds(current => current.filter(id => files.some(file => file.id === id)));
  }, [files]);

  useEffect(() => () => currentTransfer.current?.abort(), []);

  const selected = files.find(file => file.id === selectedId) ?? null;
  const current = folders.find(item => item.id === folder) ?? null;
  const children = folders.filter(item => item.parentId === folder);
  const breadcrumbs: MediaFolder[] = [];
  for (let entry = current; entry; entry = folders.find(item => item.id === entry?.parentId)) breadcrumbs.unshift(entry);

  const visiblePhotos = useMemo(() => files.filter(file => file.type === 'photo'), [files]);
  const isFolderView = !allFiles && !search.trim() && (!type || type === 'photo');
  const selectedFiles = useMemo(() => files.filter(file => selectedIds.includes(file.id)), [files, selectedIds]);
  const selectedPhotos = useMemo(() => selectedFiles.filter(file => file.type === 'photo'), [selectedFiles]);
  const folderOptions = useMemo(() => buildFolderOptions(folders), [folders]);
  const showTransferProgress =
    busy &&
    !trash &&
    !allFiles &&
    transferFolder === folder &&
    transfers.some(item => item.status === 'queued' || item.status === 'uploading');

  function navigate(id: Destination) {
    setError('');
    setAllFiles(false);
    setFolder(id);
    setTrash(false);
    setSearch('');
    setSelectedId(null);
    setSelectedIds([]);
  }

  async function action(operation: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setError('');
    try {
      await operation();
      if (success) notify?.(success, 'success');
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function runTransfers<T>(
    destination: Destination,
    values: T[],
    meta: (value: T) => { label: string; size?: number },
    transfer: (value: T, signal: AbortSignal, progress: (value: number) => void) => Promise<string>,
  ) {
    if (!values.length || currentTransfer.current) return;
    const abort = new AbortController();
    currentTransfer.current = abort;
    setBusy(true);
    setError('');
    setTransferFolder(destination);
    const batch: QueueTransfer[] = values.map(value => ({
      id: crypto.randomUUID(),
      ...meta(value),
      status: 'queued',
    }));
    setTransfers(batch);
    const update = (id: string, fields: Partial<QueueTransfer>) =>
      setTransfers(current => current.map(item => (item.id === id ? { ...item, ...fields } : item)));

    let successCount = 0;
    const failures: string[] = [];
    try {
      for (const [index, value] of values.entries()) {
        const { id } = batch[index];
        if (abort.signal.aborted) {
          update(id, { status: 'cancelled', result: 'Cancelled' });
          continue;
        }
        update(id, { status: 'uploading', progress: 0, result: 'Uploading…' });
        try {
          const result = await transfer(value, abort.signal, progress => update(id, { progress }));
          successCount++;
          update(id, { status: 'done', progress: 100, result });
        } catch (cause) {
          if (!abort.signal.aborted) failures.push(`${batch[index].label}: ${(cause as Error).message}`);
          update(id, {
            status: abort.signal.aborted ? 'cancelled' : 'error',
            progress: undefined,
            result: abort.signal.aborted ? 'Cancelled' : (cause as Error).message,
          });
        }
      }
      if (successCount > 0) notify?.(`${successCount} file(s) added to library.`, 'success');
      if (failures.length) {
        const details = failures.slice(0, 2).join('; ');
        setError(`${failures.length} file(s) failed to upload. ${details}${failures.length > 2 ? '; …' : ''}`);
      }
    } finally {
      currentTransfer.current = null;
      setTransfers([]);
      setTransferFolder(null);
      setBusy(false);
    }
  }

  function upload(input: FileList | null) {
    if (!input?.length || trash || busy) return;
    const chosen = Array.from(input);
    if (chosen.reduce((bytes, file) => bytes + file.size, 0) > mediaUploadLimitMb * 1024 * 1024) {
      setError(`This upload batch exceeds ${mediaUploadLimitMb} MB. Select fewer files and try again.`);
      return;
    }
    setSearch('');
    setType('');
    setAllFiles(false);
    const destination = folder ?? '';
    void runTransfers(
      folder,
      chosen,
      file => ({ label: file.name, size: file.size }),
      async (file, signal, progress) => {
        await mediaService.uploadFile(file, destination, progress, signal);
        return 'Uploaded';
      },
    );
  }

  function analyzePhotos() {
    if (selectedPhotos.length || !isFolderView) {
      setOptimizerFiles(selectedPhotos.length ? selectedPhotos : visiblePhotos);
      return;
    }
    void action(async () => {
      const photos = new Map<string, MediaFile>();
      let nextCursor: string | undefined;
      do {
        const page = await mediaService.browse({ folder, type: 'photo', limit: 100, cursor: nextCursor });
        for (const photo of page.items) photos.set(photo.id, photo);
        nextCursor = page.cursor ?? undefined;
      } while (nextCursor);
      setOptimizerFiles([...photos.values()]);
    });
  }

  function importLinks() {
    const urls = parseImageLinks(links);
    if (!urls.length) {
      setError('Paste at least one HTTP or HTTPS image URL.');
      return;
    }
    setSearch('');
    setType('');
    const destination = folder;
    setAllFiles(false);
    setLinks('');
    setImportOpen(false);
    void runTransfers(
      destination,
      urls,
      value => ({ label: value }),
      async (url, signal) => {
        const result = await mediaService.importImage(url, destination, signal);
        return result.duplicate ? 'Already in folder' : 'Imported';
      },
    );
  }

  const syncStorage = () => {
    if (!window.confirm('Organize existing originals into library folders, remove their generated previews and register new files from library/ as private? Missing records will be kept.')) return;
    setSyncReport('');
    void action(async () => {
      const report = await mediaService.syncStorage();
      setSyncReport([
        report.organized + ' organized', report.imported + ' imported', report.folders + ' new folders',
        report.skipped + ' skipped', report.missing + ' missing',
      ].join(' · '));
      refresh();
    });
  };

  const createFolder = () => {
    const name = folderName.trim();
    const targetParent = newFolderParentId || null;
    if (name) {
      void action(async () => {
        await mediaService.addFolder(name, targetParent);
        setNewFolderOpen(false);
        setFolderName('');
      }, 'Folder created.');
    }
  };

  const openNewFolder = (parentId?: string | null) => {
    setNewFolderParentId(parentId ?? folder ?? '');
    setNewFolderOpen(true);
    setImportOpen(false);
  };

  const renameFolderPrompt = (target: MediaFolder) => {
    const name = window.prompt('Rename folder', target.name)?.trim();
    if (name && name !== target.name) {
      void action(() => mediaService.renameFolder(target.id, name), 'Folder renamed.');
    }
  };

  const deleteFolderPrompt = (target: MediaFolder) => {
    if (!window.confirm(`Delete empty folder "${target.name}"?`)) return;
    void action(async () => {
      await mediaService.deleteFolder(target.id);
      if (folder === target.id) navigate(target.parentId);
    }, 'Folder deleted.');
  };

  const toggleCheck = (id: string, event?: React.MouseEvent) => {
    event?.stopPropagation();
    setSelectedIds(current => (current.includes(id) ? current.filter(item => item !== id) : [...current, id]));
  };

  const handleDragStart = (event: DragStartEvent) => {
    const id = String(event.active.id).replace(/^file:/, '');
    setDraggingFile(files.find(item => item.id === id) ?? null);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setDraggingFile(null);
    const overId = event.over?.id ? String(event.over.id) : '';
    if (!overId.startsWith('folder:')) return;
    const targetFolderId = overId === 'folder:root' ? null : overId.slice('folder:'.length);
    const draggedId = String(event.active.id).replace(/^file:/, '');
    const idsToMove = selectedIds.includes(draggedId) ? selectedIds : [draggedId];
    void action(async () => {
      const response = await mediaService.bulkAction(idsToMove, 'move', targetFolderId);
      setSelectedIds([]);
      if (response.failed.length) throw new Error(response.failed[0].error);
    }, `Moved ${idsToMove.length} file(s).`);
  };

  const runBulk = (bulkType: 'move' | 'trash' | 'restore' | 'delete', targetFolderId?: string | null) => {
    if (!selectedIds.length) return;
    if (bulkType === 'delete' && !window.confirm(`Permanently delete ${selectedIds.length} file(s) from disk?`)) return;
    void action(async () => {
      const result = await mediaService.bulkAction(selectedIds, bulkType, targetFolderId);
      setSelectedIds([]);
      if (selectedId && selectedIds.includes(selectedId)) setSelectedId(null);
      if (result.failed.length) {
        throw new Error(`${result.succeeded} updated, ${result.failed.length} skipped (${result.failed[0].error})`);
      }
    }, `${selectedIds.length} file(s) updated.`);
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div
        className={`overflow-hidden rounded-3xl border bg-white shadow-sm transition ${
          isDraggingUpload ? 'border-orange-500 ring-4 ring-orange-200' : 'border-slate-200'
        }`}
        onDragOver={event => {
          if (event.dataTransfer.types.includes('Files')) {
            event.preventDefault();
            setIsDraggingUpload(true);
          }
        }}
        onDragLeave={() => setIsDraggingUpload(false)}
        onDrop={event => {
          setIsDraggingUpload(false);
          if (event.dataTransfer.files?.length) {
            event.preventDefault();
            upload(event.dataTransfer.files);
          }
        }}
      >
        <input
          ref={uploadInput}
          type="file"
          multiple
          hidden
          onChange={event => {
            upload(event.currentTarget.files);
            event.currentTarget.value = '';
          }}
        />

        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-slate-50 via-white to-orange-50/40 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-600 text-white shadow-md shadow-orange-500/20">
              <HardDrive size={21} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-slate-900">Smart File Manager</h2>
              </div>
              <p className="text-xs text-slate-500">
                {refreshing ? 'Syncing library…' : `${files.length}${cursor ? '+' : ''} loaded · ${folders.length} folders · Storage: library/`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canSync && (
              <button type="button" className={libraryButton} disabled={busy} onClick={syncStorage}>
                <RefreshCw size={15} /> Sync storage
              </button>
            )}
            <button type="button" className={libraryButton} onClick={refresh} aria-label="Refresh files">
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button type="button" className={libraryButton} disabled={trash || busy} onClick={() => (newFolderOpen ? setNewFolderOpen(false) : openNewFolder())}>
              <FolderPlus size={15} /> New folder
            </button>
            <button type="button" className={libraryButton} disabled={trash || busy} onClick={() => setImportOpen(value => !value)}>
              <CloudDownload size={15} /> Remote Import
            </button>
            {!trash && (visiblePhotos.length > 0 || (isFolderView && cursor)) && (
              <button
                type="button"
                disabled={busy}
                onClick={analyzePhotos}
                className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-black text-orange-800 hover:bg-orange-100 disabled:opacity-50"
              >
                <Sparkles size={15} /> {selectedPhotos.length ? `Analyze selected (${selectedPhotos.length})` : isFolderView ? 'Analyze folder photos' : 'Analyze loaded photos'}
              </button>
            )}
            <button
              type="button"
              className={libraryPrimary}
              disabled={trash || busy}
              onClick={() => uploadInput.current?.click()}
            >
              <Upload size={15} /> Upload files
            </button>
          </div>
        </header>

        {newFolderOpen && !trash && (
          <form
            className="flex flex-wrap items-end gap-2.5 border-b border-slate-200 bg-slate-50 px-5 py-3"
            onSubmit={event => {
              event.preventDefault();
              createFolder();
            }}
          >
            <label className="min-w-48 text-xs font-bold text-slate-700">
              Create inside
              <select
                aria-label="Create inside folder"
                value={newFolderParentId}
                onChange={event => setNewFolderParentId(event.target.value)}
                className={compactControl + ' mt-1 block w-full py-2'}
              >
                <option value="">Root (Top level)</option>
                {folderOptions.map(option => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </label>
            <label className="min-w-52 flex-1 text-xs font-bold text-slate-700">
              Folder name
              <input
                autoFocus
                className={compactControl + ' mt-1 block w-full py-2'}
                maxLength={120}
                value={folderName}
                onChange={event => setFolderName(event.target.value)}
                placeholder="e.g. IMLD 2026 Photos"
              />
            </label>
            <button type="button" className={libraryButton} onClick={() => setNewFolderOpen(false)}>Cancel</button>
            <button type="submit" className={libraryPrimary} disabled={busy || !folderName.trim()}>Create folder</button>
          </form>
        )}

        {importOpen && (
          <form
            className="space-y-2.5 border-b border-slate-200 bg-slate-50 px-5 py-4"
            onSubmit={event => {
              event.preventDefault();
              importLinks();
            }}
          >
            <div className="flex items-center justify-between">
              <label htmlFor="import-links" className="text-xs font-black uppercase tracking-wider text-slate-600">
                Paste HTTP/HTTPS Image URLs (1 per line)
              </label>
              <button type="button" aria-label="Close remote import" onClick={() => setImportOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X size={16} />
              </button>
            </div>
            <textarea
              id="import-links"
              className={libraryInput + ' min-h-28'}
              value={links}
              onChange={event => setLinks(event.target.value)}
              placeholder="https://example.com/photo-1.jpg"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">Destination: {current?.name ?? 'Root folder'} · Auto-deduplicated by SHA-256</p>
              <button className={libraryPrimary} type="submit" disabled={!links.trim()}>Import images</button>
            </div>
          </form>
        )}

        <div className="grid min-h-[560px] lg:grid-cols-[235px_minmax(0,1fr)]">
          <FolderTreeSidebar
            folders={folders}
            currentFolder={folder}
            allFiles={allFiles}
            trash={trash}
            busy={busy}
            stats={statsQuery.data}
            onSelectAll={() => {
              setError('');
              setAllFiles(true);
              setFolder(null);
              setTrash(false);
              setSelectedId(null);
              setSelectedIds([]);
            }}
            onSelectRoot={() => navigate(null)}
            onSelectFolder={id => navigate(id)}
            onSelectTrash={() => {
              setTrash(true);
              setSearch('');
              setSelectedId(null);
              setSelectedIds([]);
            }}
            onCreateSubfolder={parentId => openNewFolder(parentId)}
            onRenameFolder={renameFolderPrompt}
            onDeleteFolder={deleteFolderPrompt}
          />

          <div className="flex min-w-0 flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/40 px-4 py-2.5">
              <nav className="flex flex-wrap items-center gap-1 text-xs font-bold text-slate-600" aria-label="File location">
                {trash ? (
                  <span className="rounded-lg bg-rose-50 px-2.5 py-1 text-rose-700">Trash Bin</span>
                ) : allFiles ? (
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-900">All files</span>
                ) : (
                  <>
                    {current && (
                      <button
                        type="button"
                        onClick={() => navigate(current.parentId)}
                        title="Go up one level"
                        aria-label="Go up one level"
                        className="mr-1 grid h-7 w-7 place-items-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                      >
                        <ArrowUp size={13} />
                      </button>
                    )}
                    <button type="button" className="rounded-lg px-2 py-1 hover:bg-slate-100" onClick={() => navigate(null)}>Root</button>
                    {breadcrumbs.map(item => (
                      <span key={item.id} className="flex items-center gap-1">
                        <span className="text-slate-300">/</span>
                        <button
                          type="button"
                          className={`rounded-lg px-2 py-1 ${item.id === current?.id ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'}`}
                          onClick={() => navigate(item.id)}
                        >
                          {item.name}
                        </button>
                      </span>
                    ))}
                  </>
                )}
                {current && !trash && !allFiles && (
                  <select aria-label="Move current folder" className="max-w-44 rounded-lg border bg-white px-2 py-1 text-xs" value="" disabled={busy}
                    onChange={event => {
                      const parent = event.target.value;
                      if (parent) void action(() => mediaService.moveFolder(current.id, parent === 'root' ? null : parent), 'Folder moved.');
                    }}>
                    <option value="">Move folder to…</option>
                    {current.parentId && <option value="root">Root</option>}
                    {folderOptions.filter(item => item.id !== current.id && item.id !== current.parentId).map(item => (
                      <option key={item.id} value={item.id}>{item.label}</option>
                    ))}
                  </select>
                )}
              </nav>

              <div className="flex flex-wrap items-center gap-2">
                <label className="relative">
                  <Search size={13} className="pointer-events-none absolute left-2.5 top-2 text-slate-400" />
                  <input
                    className={compactControl + ' w-40 pl-7 sm:w-48'}
                    aria-label="Search library"
                    placeholder="Search library"
                    value={search}
                    onChange={event => setSearch(event.target.value)}
                  />
                </label>
                <select
                  aria-label="File type"
                  className={compactControl}
                  value={type}
                  onChange={event => setType(event.target.value)}
                >
                  <option value="">All types</option>
                  <option value="photo">Images</option>
                  <option value="video">Videos</option>
                  <option value="other">Audio / Docs / ZIP</option>
                </select>
                <select
                  aria-label="Sort files"
                  className={compactControl}
                  value={sort}
                  onChange={event => setSort(event.target.value)}
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="name">Name (A–Z)</option>
                  <option value="size">Largest first</option>
                </select>
                <div className="flex rounded-xl border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setLayout('grid')}
                    aria-label="Grid view"
                    aria-pressed={layout === 'grid'}
                    className={`rounded-lg p-1.5 ${layout === 'grid' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                  >
                    <Grid2X2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayout('list')}
                    aria-label="List view"
                    aria-pressed={layout === 'list'}
                    className={`rounded-lg p-1.5 ${layout === 'list' ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
                  >
                    <List size={14} />
                  </button>
                </div>
              </div>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-4 py-2.5 text-xs text-white">
                <div className="flex items-center gap-3">
                  <span className="font-black text-orange-400">{selectedIds.length} selected</span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(selectedIds.length === files.length ? [] : files.map(item => item.id))}
                    className="font-bold text-slate-300 hover:text-white"
                  >
                    {selectedIds.length === files.length ? 'Deselect all' : 'Select all loaded'}
                  </button>
                  <button type="button" onClick={() => setSelectedIds([])} className="text-slate-400 hover:text-white">
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!trash && (
                    <>
                      {selectedPhotos.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setOptimizerFiles(selectedPhotos)}
                          className="inline-flex items-center gap-1 rounded-lg bg-orange-600 px-3 py-1.5 font-black text-white hover:bg-orange-500"
                        >
                          <Sparkles size={13} /> Optimize ({selectedPhotos.length})
                        </button>
                      )}
                      <select
                        aria-label="Move selected files"
                        defaultValue=""
                        onChange={event => {
                          const dest = event.target.value;
                          if (!dest) return;
                          runBulk('move', dest === '__root__' ? null : dest);
                          event.target.value = '';
                        }}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 font-bold text-white"
                      >
                        <option value="">Move to folder…</option>
                        <option value="__root__">Root folder</option>
                        {folderOptions.map(item => (
                          <option key={item.id} value={item.id}>{item.label}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void action(() => mediaService.downloadZip(selectedIds))}
                        className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 font-bold hover:bg-white/20"
                      >
                        <FileArchive size={13} /> ZIP
                      </button>
                      <button
                        type="button"
                        onClick={() => runBulk('trash')}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-bold hover:bg-rose-500"
                      >
                        <Trash2 size={13} /> Move to trash
                      </button>
                    </>
                  )}
                  {trash && (
                    <>
                      <button
                        type="button"
                        onClick={() => runBulk('restore')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-bold hover:bg-emerald-500"
                      >
                        <RotateCcw size={13} /> Restore selected
                      </button>
                      <button
                        type="button"
                        onClick={() => runBulk('delete')}
                        className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 font-bold hover:bg-rose-500"
                      >
                        <Trash2 size={13} /> Delete permanently
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {loadError && (
              <div role="alert" className="flex items-center gap-3 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                <span>{loadError}</span>
                <button type="button" onClick={refresh} className={libraryButton}>Retry</button>
              </div>
            )}
            {statsQuery.data?.storageWarning && <p role="alert" className="mx-4 mt-3 rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-900">{statsQuery.data.storageWarning}</p>}
            {syncReport && <p role="status" className="mx-4 mt-3 text-xs font-semibold text-slate-700">{syncReport}</p>}
            {error && <p role="alert" className="mx-4 mt-3 rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-800">{error}</p>}

            <div className={`grid flex-1 ${selected ? 'xl:grid-cols-[minmax(0,1fr)_310px]' : ''}`}>
              <div className="min-w-0 space-y-4 p-4">
                {!trash && !search && children.length > 0 && (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(175px,1fr))] gap-2.5">
                    {children.map(item => (
                      <DroppableFolderCard key={item.id} folder={item} onOpen={() => navigate(item.id)} />
                    ))}
                  </div>
                )}

                {showTransferProgress && (
                  <SmartUploadQueue
                    transfers={transfers}
                    onCancelBatch={() => currentTransfer.current?.abort()}
                  />
                )}

                {loading && !files.length && <p className="text-sm text-slate-500">Loading files…</p>}

                {!showTransferProgress && !loading && !files.length && !loadError && !error && (trash || search || type || !children.length) && (
                  <div className="grid min-h-60 place-items-center rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center">
                    <div>
                      <FolderOpen size={36} className="mx-auto mb-3 text-slate-400" />
                      <p className="text-sm font-bold text-slate-700">
                        {trash ? 'Trash is empty' : search ? 'No matching files' : 'Drop files anywhere here to upload'}
                      </p>
                      {!trash && !search && (
                        <p className="mt-1 text-xs text-slate-500">
                          Add up to {mediaUploadLimitMb} MB of photos, videos, audio, PDFs, or ZIP archives per batch.
                        </p>
                      )}
                    </div>
                  </div>
                )}

                <div
                  className={
                    layout === 'grid'
                      ? 'grid grid-cols-[repeat(auto-fill,minmax(155px,1fr))] gap-3'
                      : 'space-y-2'
                  }
                >
                  {files.map(file => (
                    <DraggableFileCard
                      key={file.id}
                      file={file}
                      layout={layout}
                      active={selectedId === file.id}
                      checked={selectedIds.includes(file.id)}
                      trash={trash}
                      onSelect={() => setSelectedId(file.id)}
                      onToggleCheck={event => toggleCheck(file.id, event)}
                      onPreview={() => setPreviewFile(file)}
                      onEdit={() => setEditorFile(file)}
                      onOptimize={() => setOptimizerFiles([file])}
                    />
                  ))}
                </div>

                {cursor && (
                  <div className="flex justify-center pt-2">
                    <button type="button" className={libraryButton} disabled={refreshing} onClick={loadMore}>
                      Load more
                    </button>
                  </div>
                )}
              </div>

              {selected && (
                <FileInspector
                  key={selected.id}
                  file={selected}
                  folders={folders}
                  trash={trash}
                  busy={busy}
                  close={() => setSelectedId(null)}
                  action={action}
                  onPreview={() => setPreviewFile(selected)}
                  onOpenEditor={() => setEditorFile(selected)}
                  onOpenOptimizer={() => setOptimizerFiles([selected])}
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <DragOverlay>
        {draggingFile ? (
          <div className="rounded-xl border border-orange-500 bg-slate-900 px-3 py-2 text-xs font-bold text-white shadow-xl">
            Moving {selectedIds.includes(draggingFile.id) && selectedIds.length > 1 ? `${selectedIds.length} files` : draggingFile.name}
          </div>
        ) : null}
      </DragOverlay>

      {optimizerFiles && (
        <ImageOptimizerModal
          files={optimizerFiles}
          defaultQuality={statsQuery.data?.policy.defaultOptimizeQuality ?? 82}
          onClose={() => setOptimizerFiles(null)}
          onComplete={message => {
            notify?.(message, 'success');
            refresh();
          }}
        />
      )}

      {editorFile && (
        <PhotoEditorModal
          file={editorFile}
          onClose={() => setEditorFile(null)}
          onSaved={(updated, mode) => {
            setEditorFile(null);
            setSelectedId(updated.id);
            notify?.(mode === 'replace' ? 'Original image updated.' : 'Edited copy saved to library.', 'success');
            refresh();
          }}
        />
      )}

      {previewFile && (
        <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/85 p-4 backdrop-blur-sm" onClick={() => setPreviewFile(null)}>
          <div className="relative max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-3xl bg-slate-900 p-4 text-white shadow-2xl" onClick={e => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="truncate text-sm font-bold">{previewFile.name} · {formatBytes(previewFile.size)}</p>
              <button type="button" onClick={() => setPreviewFile(null)} className="rounded-xl p-1.5 hover:bg-white/10" aria-label="Close preview">
                <X size={18} />
              </button>
            </div>
            <div className="grid max-h-[75vh] place-items-center overflow-auto rounded-2xl bg-black/40 p-2">
              {previewFile.type === 'photo' ? (
                <img src={previewFile.url} alt={previewFile.alt || previewFile.name} className="max-h-[72vh] w-auto object-contain" />
              ) : previewFile.type === 'video' ? (
                <video src={previewFile.url} controls autoPlay className="max-h-[72vh] w-full" />
              ) : previewFile.mime?.startsWith('audio/') ? (
                <audio src={previewFile.url} controls className="w-full max-w-md" />
              ) : (
                <div className="py-12 text-center">
                  <p className="text-sm text-slate-300">Preview opens via download for {previewFile.mime || 'this file type'}.</p>
                  <a href={previewFile.url + '?download=1'} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-xs font-black text-white">
                    <Download size={14} /> Download File
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DndContext>
  );
};

function FileInspector({
  file,
  folders,
  trash,
  busy,
  close,
  action,
  onPreview,
  onOpenEditor,
  onOpenOptimizer,
}: {
  file: MediaFile;
  folders: MediaFolder[];
  trash: boolean;
  busy: boolean;
  close: () => void;
  action: (operation: () => Promise<unknown>, success?: string) => Promise<void>;
  onPreview: () => void;
  onOpenEditor: () => void;
  onOpenOptimizer: () => void;
}) {
  const [alt, setAlt] = useState(file.alt ?? '');
  const [publicFile, setPublicFile] = useState(Boolean(file.isPublic));
  const [usage, setUsage] = useState<number>();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void mediaService.getDeleteImpact(file.id).then(result => setUsage(result.total)).catch(() => {});
  }, [file.id]);

  const copyLink = async () => {
    const fullUrl = window.location.origin + file.url;
    await navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <aside className="space-y-3 border-t border-slate-200 bg-slate-50 p-4 xl:border-l xl:border-t-0">
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-black text-slate-900" title={file.name}>{file.name}</h3>
        <button type="button" aria-label="Close file details" onClick={close} className="rounded-lg p-1 hover:bg-slate-200">
          <X size={16} />
        </button>
      </div>

      {!trash && (
        <>
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {file.type === 'video' ? (
              <video src={file.url} controls preload="metadata" className="aspect-video w-full bg-slate-950" />
            ) : (
              <button type="button" onClick={onPreview} className="group relative grid aspect-[4/3] w-full place-items-center bg-slate-100">
                <FilePreview file={file} />
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-lg bg-slate-950/75 px-2 py-1 text-[10px] font-bold text-white opacity-0 transition group-hover:opacity-100">
                  <Eye size={12} /> Full preview
                </span>
              </button>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-2.5 text-[11px] text-slate-600">
            <div className="flex justify-between"><span>Size</span><strong className="text-slate-900">{formatBytes(file.size)}</strong></div>
            {file.width && file.height ? (
              <div className="mt-1 flex justify-between"><span>Dimensions</span><strong className="text-slate-900">{file.width} × {file.height} px</strong></div>
            ) : null}
            <div className="mt-1 flex justify-between"><span>Type</span><strong className="text-slate-900">{file.mime || file.type}</strong></div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <a className={libraryButton + ' justify-center text-xs'} href={file.url + '?download=1'}>
              <Download size={14} /> Download
            </a>
            <button type="button" className={libraryButton + ' justify-center text-xs'} onClick={() => void copyLink()}>
              {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy URL'}
            </button>
            <button type="button" className={libraryButton + ' justify-center text-xs'} disabled={busy}
              onClick={() => void action(() => mediaService.copyFile(file.id, file.folderId), 'Copy saved in the same folder.')}>
              <Copy size={14} /> Duplicate
            </button>
            <button
              type="button"
              className={libraryButton + ' justify-center text-xs'}
              disabled={busy}
              onClick={() => {
                const name = window.prompt('File name', file.name)?.trim();
                if (name) void action(() => mediaService.renameFile(file.id, name), 'Renamed.');
              }}
            >
              <FilePenLine size={14} /> Rename
            </button>
            {file.type === 'photo' && (
              <button type="button" className={libraryButton + ' justify-center text-xs'} disabled={busy} onClick={onOpenEditor}>
                <Wand2 size={14} /> Edit image
              </button>
            )}
          </div>

          {file.type === 'photo' && (
            <button
              type="button"
              disabled={busy}
              onClick={onOpenOptimizer}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-600 to-rose-600 px-3 py-2 text-xs font-black text-white shadow-sm hover:opacity-95"
            >
              <Sparkles size={14} /> Smart Optimize Size
            </button>
          )}

          <label className="block space-y-1 text-xs font-bold text-slate-700">
            Move to folder
            <select
              className={libraryInput + ' text-xs'}
              value={file.folderId}
              disabled={busy}
              onChange={event => {
                const target = event.target.value;
                void action(() => mediaService.moveFile(file.id, target), 'File moved.');
              }}
            >
              <option value="">Root</option>
              {buildFolderOptions(folders).map(item => (
                <option value={item.id} key={item.id}>{item.label}</option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs font-bold text-slate-700">
            Alt text
            <input className={libraryInput + ' text-xs'} value={alt} maxLength={1000} onChange={event => setAlt(event.target.value)} />
          </label>

          <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
            <input type="checkbox" checked={publicFile} onChange={event => setPublicFile(event.target.checked)} />
            Public outside albums
          </label>

          <button
            type="button"
            className={libraryButton + ' w-full justify-center text-xs'}
            disabled={busy}
            onClick={() => void action(() => mediaService.updateDetails(file.id, alt, publicFile), 'File details saved.')}
          >
            Save details
          </button>

          {usage !== undefined && (
            <p className="text-[11px] font-semibold text-slate-500">
              {usage ? `Used in ${usage} content reference(s)` : 'No saved content references'}
            </p>
          )}

          <button
            type="button"
            className={libraryButton + ' w-full justify-center text-xs text-rose-700'}
            disabled={busy || Boolean(usage)}
            onClick={() => void action(async () => { await mediaService.deleteFile(file.id); close(); }, 'Moved to trash.')}
          >
            <Trash2 size={14} /> Move to trash
          </button>
        </>
      )}

      {trash && (
        <div className="space-y-2">
          <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
            This file is in Trash. Restore it to use in content, or delete it permanently from disk.
          </p>
          <button
            type="button"
            className={libraryPrimary + ' w-full justify-center'}
            disabled={busy}
            onClick={() => void action(async () => { await mediaService.restore(file.id); close(); }, 'File restored.')}
          >
            Restore
          </button>
          <button
            type="button"
            className={libraryButton + ' w-full justify-center text-rose-700'}
            disabled={busy}
            onClick={() => {
              if (window.confirm('Permanently delete this file from disk?')) {
                void action(async () => { await mediaService.deleteFile(file.id, true); close(); }, 'File deleted.');
              }
            }}
          >
            Delete permanently
          </button>
        </div>
      )}
    </aside>
  );
}
