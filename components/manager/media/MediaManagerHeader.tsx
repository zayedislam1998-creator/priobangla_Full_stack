import type { Dispatch, SetStateAction } from 'react';
import { CloudDownload, FolderPlus, HardDrive, Sparkles, Upload, X } from 'lucide-react';
import type { MediaFile, MediaFolder } from '../../../services/mediaService';
import { libraryButton, libraryInput, libraryPrimary } from '../../ui/MediaPicker';
import { compactControl } from './fileManagerUtils';

interface MediaManagerHeaderProps {
  busy: boolean;
  files: MediaFile[];
  folders: MediaFolder[];
  cursor: boolean;
  analyzePhotos: () => void;
  visiblePhotos: MediaFile[];
  selectedPhotos: MediaFile[];
  isFolderView: boolean;
  onUploadClick: () => void;
  newFolderOpen: boolean;
  setNewFolderOpen: Dispatch<SetStateAction<boolean>>;
  openNewFolder: (parentId?: string | null) => void;
  newFolderParentId: string;
  setNewFolderParentId: Dispatch<SetStateAction<string>>;
  folderOptions: Array<{ id: string; label: string }>;
  folderName: string;
  setFolderName: Dispatch<SetStateAction<string>>;
  createFolder: () => void;
  trash: boolean;
  importOpen: boolean;
  setImportOpen: Dispatch<SetStateAction<boolean>>;
  links: string;
  setLinks: Dispatch<SetStateAction<string>>;
  importLinks: () => void;
  current: MediaFolder | null;
}

export function MediaManagerHeader({
  busy, files, folders, cursor,
  analyzePhotos, visiblePhotos, selectedPhotos, isFolderView, onUploadClick,
  newFolderOpen, setNewFolderOpen, openNewFolder, newFolderParentId,
  setNewFolderParentId, folderOptions, folderName, setFolderName, createFolder,
  trash, importOpen, setImportOpen, links, setLinks, importLinks, current,
}: MediaManagerHeaderProps) {
  return (
    <>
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
                {`${files.length}${cursor ? '+' : ''} loaded · ${folders.length} folders · Storage: PostgreSQL`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              onClick={onUploadClick}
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
    </>
  );
}
