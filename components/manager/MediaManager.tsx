import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, FolderOpen, X } from 'lucide-react';
import { useMediaLibrary } from '../../hooks/useMediaLibrary';
import { libraryChanged } from '../../services/librarySync';
import { mediaService, type MediaFile, type MediaFolder } from '../../services/mediaService';
import { mediaUploadLimitMb } from '../../domain/media';
import { libraryButton } from '../ui/MediaPicker';
import { PromptModal, type PromptModalState } from '../ui/PromptModal';
import { FileInspector } from './media/FileInspector';
import { FolderTreeSidebar } from './media/FolderTreeSidebar';
import { buildFolderOptions, parseImageLinks, type Destination } from './media/fileManagerUtils';
import { DraggableFileCard, DroppableFolderCard } from './media/MediaCards';
import { MediaManagerHeader } from './media/MediaManagerHeader';
import { MediaManagerToolbar } from './media/MediaManagerToolbar';
import { MediaPreviewModal } from './media/MediaPreviewModal';
import { MediaSelectionBar } from './media/MediaSelectionBar';
import { ImageOptimizerModal } from './media/ImageOptimizerModal';
import { PhotoEditorModal } from './media/PhotoEditorModal';
import { SmartUploadQueue, type QueueTransfer } from './media/SmartUploadQueue';

export interface MediaManagerPickerProps {
  kind?: 'photo' | 'video' | 'other';
  multiple?: boolean;
  requireSelection?: boolean;
  selectedIds?: string[];
  title?: string;
  onApply: (files: MediaFile[]) => void | Promise<void>;
  onClose: () => void;
}

type Props = {
  notify?: (message: string, type?: 'success' | 'error' | 'info') => void;
  picker?: MediaManagerPickerProps;
};

export const MediaManager = ({ notify, picker }: Props) => {
  const [folder, setFolder] = useState<Destination>(null);
  const [allFiles, setAllFiles] = useState(true);
  const [search, setSearch] = useState('');
  const [type, setType] = useState(picker?.kind ?? '');
  const [sort, setSort] = useState('newest');
  const [trash, setTrash] = useState(false);
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => picker?.selectedIds ?? []);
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
  const [promptModal, setPromptModal] = useState<PromptModalState | null>(null);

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
    if (!picker) {
      setSelectedIds(current => current.filter(id => files.some(file => file.id === id)));
    }
  }, [files, picker]);

  useEffect(() => () => currentTransfer.current?.abort(), []);

  const selected = files.find(file => file.id === selectedId) ?? null;
  const current = folders.find(item => item.id === folder) ?? null;
  const children = folders.filter(item => item.parentId === folder);
  const breadcrumbs: MediaFolder[] = [];
  for (let entry = current; entry; entry = folders.find(item => item.id === entry?.parentId) ?? null) breadcrumbs.unshift(entry);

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
    concurrency = 1,
    syncOnceOnComplete = false,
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
    let nextIndex = 0;
    const workerCount = Math.max(1, Math.min(concurrency, values.length));

    try {
      await Promise.all(
        Array.from({ length: workerCount }, async () => {
          while (true) {
            const index = nextIndex++;
            if (index >= values.length) break;
            const value = values[index];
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
        }),
      );
      if (syncOnceOnComplete && successCount > 0) libraryChanged('import');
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
        const uploaded = await mediaService.uploadFile(file, destination, progress, signal);
        if (picker) {
          setSelectedIds(current => {
            if (picker.multiple === false) return [uploaded.id];
            return current.includes(uploaded.id) ? current : [...current, uploaded.id];
          });
        }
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
        const result = await mediaService.importImage(url, destination, signal, false);
        if (picker && result.file?.id) {
          setSelectedIds(current => {
            if (picker.multiple === false) return [result.file.id];
            return current.includes(result.file.id) ? current : [...current, result.file.id];
          });
        }
        return result.duplicate ? 'Already in folder' : 'Imported';
      },
      4,
      true,
    );
  }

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
    setPromptModal({
      title: 'Rename folder',
      label: 'Folder name',
      initialValue: target.name,
      submitLabel: 'Rename',
      onSubmit: name => {
        if (name !== target.name) {
          return action(() => mediaService.renameFolder(target.id, name), 'Folder renamed.');
        }
      },
    });
  };

  const deleteFolderPrompt = (target: MediaFolder) => {
    void action(async () => {
      await mediaService.deleteFolder(target.id);
      if (folder === target.id) navigate(target.parentId);
    }, 'Folder deleted.');
  };

  const toggleCheck = (id: string, event?: React.MouseEvent) => {
    event?.stopPropagation();
    setSelectedIds(current => {
      if (picker?.multiple === false) {
        return current.includes(id) ? [] : [id];
      }
      return current.includes(id) ? current.filter(item => item !== id) : [...current, id];
    });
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

        {picker && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-4 py-2.5 text-white">
            <div className="min-w-0">
              <p className="text-xs font-bold">{picker.title || 'Smart File Manager · Upload, Optimize & Select'}</p>
              <p className="text-[11px] text-slate-300">Choose or create a folder, upload &amp; optimize photos, then apply your selection.</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy || (Boolean(picker.requireSelection) && selectedIds.length === 0)}
                onClick={() => {
                  void action(async () => {
                    const resolved = selectedIds.length ? await mediaService.getFilesByIds(selectedIds) : [];
                    const byId = new Map(resolved.map(item => [item.id, item]));
                    const ordered = selectedIds.map(id => byId.get(id)).filter((item): item is MediaFile => Boolean(item));
                    await picker.onApply(ordered);
                    picker.onClose();
                  });
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-bold text-white transition hover:bg-orange-500 disabled:opacity-45"
              >
                <Check size={14} />
                {picker.multiple === false ? 'Choose File' : `Use Selected (${selectedIds.length})`}
              </button>
              <button
                type="button"
                onClick={picker.onClose}
                aria-label="Close file manager"
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <X size={14} />
                Close
              </button>
            </div>
          </div>
        )}

        <MediaManagerHeader
          busy={busy}
          files={files}
          folders={folders}
          cursor={cursor}
          analyzePhotos={analyzePhotos}
          visiblePhotos={visiblePhotos}
          selectedPhotos={selectedPhotos}
          isFolderView={isFolderView}
          onUploadClick={() => uploadInput.current?.click()}
          newFolderOpen={newFolderOpen}
          setNewFolderOpen={setNewFolderOpen}
          openNewFolder={openNewFolder}
          newFolderParentId={newFolderParentId}
          setNewFolderParentId={setNewFolderParentId}
          folderOptions={folderOptions}
          folderName={folderName}
          setFolderName={setFolderName}
          createFolder={createFolder}
          trash={trash}
          importOpen={importOpen}
          setImportOpen={setImportOpen}
          links={links}
          setLinks={setLinks}
          importLinks={importLinks}
          current={current}
        />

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
            <MediaManagerToolbar
              trash={trash}
              allFiles={allFiles}
              current={current}
              breadcrumbs={breadcrumbs}
              navigate={navigate}
              busy={busy}
              folderOptions={folderOptions}
              action={action}
              search={search}
              setSearch={setSearch}
              type={type}
              setType={setType}
              sort={sort}
              setSort={setSort}
              layout={layout}
              setLayout={setLayout}
            />

            <MediaSelectionBar
              trash={trash}
              selectedIds={selectedIds}
              files={files}
              setSelectedIds={setSelectedIds}
              selectedPhotos={selectedPhotos}
              setOptimizerFiles={setOptimizerFiles}
              folderOptions={folderOptions}
              runBulk={runBulk}
              action={action}
            />

            {loadError && (
              <div role="alert" className="flex items-center gap-3 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800">
                <span>{loadError}</span>
                <button type="button" onClick={refresh} className={libraryButton}>Retry</button>
              </div>
            )}
            {statsQuery.data?.storageWarning && <p role="alert" className="mx-4 mt-3 rounded-xl bg-amber-50 p-3 text-xs font-bold text-amber-900">{statsQuery.data.storageWarning}</p>}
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
                      onSelect={() => {
                        setSelectedId(file.id);
                        if (picker?.multiple === false) setSelectedIds([file.id]);
                      }}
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
                  onRequestRename={() => {
                    setPromptModal({
                      title: 'Rename file',
                      label: 'File name',
                      initialValue: selected.name,
                      submitLabel: 'Rename',
                      onSubmit: name => {
                        if (name !== selected.name) {
                          return action(() => mediaService.renameFile(selected.id, name), 'Renamed.');
                        }
                      },
                    });
                  }}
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

      {previewFile && <MediaPreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />}
      <PromptModal prompt={promptModal} onClose={() => setPromptModal(null)} />
    </DndContext>
  );
};

