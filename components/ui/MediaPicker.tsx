import { useMediaLibrary } from '../../hooks/useMediaLibrary';
import { useEffect, useRef, useState } from 'react';
import { File, Film, Folder, Image as ImageIcon, Search, RefreshCw, Upload, X } from 'lucide-react';
import type { MediaFile } from '../../services/mediaService';
import { mediaService } from '../../services/mediaService';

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
  const [folder, setFolder] = useState('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<MediaFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { files, folders, folderMissing, cursor, loadMore, loading, refreshing, loadError, refresh } =
    useMediaLibrary(folder, search, kind);
  useEffect(() => { if (folderMissing) setFolder('all'); }, [folderMissing]);
  const uploadInputRef = useRef<HTMLInputElement>(null);

  const acceptTypes = kind === 'photo' ? 'image/*' : kind === 'video' ? 'video/*' : undefined;

  const handleUploadFiles = async (fileList: FileList | null) => {
    const incoming = fileList ? Array.from(fileList) : [];
    if (!incoming.length) return;
    setUploading(true);
    setError('');
    const targetFolder = folder === 'all' ? '' : folder;
    const uploaded: MediaFile[] = [];
    try {
      for (let i = 0; i < incoming.length; i++) {
        const item = incoming[i];
        setUploadStatus(`Uploading ${i + 1}/${incoming.length}: ${item.name}…`);
        const saved = await mediaService.uploadFile(item, targetFolder, pct => {
          setUploadStatus(`Uploading ${i + 1}/${incoming.length} (${pct}%)…`);
        });
        uploaded.push(saved);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed.');
    } finally {
      if (uploaded.length) {
        setSearch('');
        setSelected(current => multiple ? [...current.filter(existing => !uploaded.some(u => u.id === existing.id)), ...uploaded] : [uploaded[0]]);
      }
      setUploading(false);
      setUploadStatus('');
      if (uploadInputRef.current) uploadInputRef.current.value = '';
    }
  };

  const submit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const latest = await mediaService.getFilesByIds(selected.map(file => file.id));
      const byId = new Map(latest.map(file => [file.id, file]));
      const available = selected.map(file => byId.get(file.id)).filter((file): file is MediaFile => file !== undefined && (!kind || file.type === kind));
      if (available.length !== selected.length) {
        setSelected(available);
        refresh();
        throw new Error('A selected file is no longer available. Review your selection.');
      }
      await onPick(available);
    }
    catch (cause) { setError((cause as Error).message); }
    finally { setSubmitting(false); }
  };

  return <div className="fixed inset-0 z-[1000] grid place-items-center bg-slate-950/55 p-4" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <section role="dialog" aria-modal="true" aria-label="Choose from file library" className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl">
      <header className="flex items-center justify-between border-b p-4">
        <h2 className="font-bold text-slate-900">Choose from file library</h2>
        <button type="button" className={libraryButton + ' ml-auto mr-2'} onClick={refresh} aria-label="Refresh library"><RefreshCw size={15} className={refreshing?'animate-spin':''}/></button>
        <button className={libraryButton} type="button" aria-label="Close file picker" onClick={onClose}><X size={16}/></button>
      </header>
      <div className="grid gap-2 border-b p-4 sm:grid-cols-[1fr_200px_auto]">
        <label className="relative"><Search size={16} className="absolute left-3 top-2.5 text-slate-400"/><input autoFocus className={libraryInput + ' pl-9'} placeholder="Search files" aria-label="Search files" value={search} onChange={event => setSearch(event.target.value)}/></label>
        <select className={libraryInput} aria-label="Folder" value={folder} onChange={event => setFolder(event.target.value)}>
          <option value="all">All folders</option><option value="">Root folder</option>
          {folders.map(item => {
            const count = item.totalFileCount ?? item.fileCount;
            const sub = item.subfolderCount ?? 0;
            const suffix = count !== undefined ? ` (${count}${sub > 0 ? ` · +${sub} sub` : ''})` : '';
            return <option key={item.id} value={item.id}>{item.name}{suffix}</option>;
          })}
        </select>
        <div>
          <input ref={uploadInputRef} type="file" accept={acceptTypes} multiple={multiple} className="hidden" onChange={event => void handleUploadFiles(event.target.files)} />
          <button type="button" disabled={uploading || submitting} className={libraryPrimary + ' w-full whitespace-nowrap'} onClick={() => uploadInputRef.current?.click()}>
            <Upload size={16}/> {uploading ? 'Uploading…' : 'Upload from PC'}
          </button>
        </div>
      </div>
      {uploadStatus && <div className="border-b bg-orange-50 px-4 py-2 text-xs font-semibold text-orange-800">{uploadStatus}</div>}
      <div className="min-h-52 flex-1 overflow-auto p-4">
        {loadError && <div role="alert" className="mb-3 flex items-center gap-2 text-sm text-rose-800">{loadError}<button type="button" className={libraryButton} onClick={refresh}>Retry</button></div>}
        {error && <p role="alert" className="mb-3 text-sm text-rose-700">{error}</p>}
        {loading && !files.length && <p className="text-sm text-slate-500">Loading files…</p>}
        {!loading && !files.length && !error && !loadError && <div className="grid min-h-48 place-items-center text-center text-sm text-slate-500"><span><Folder className="mx-auto mb-3"/>No matching files here yet. Click <strong>Upload from PC</strong> above to upload directly.</span></div>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2">
          {files.map(file => {
            const picked = selected.some(item => item.id === file.id);
            return <button key={file.id} disabled={submitting || uploading} type="button" aria-pressed={picked} title={file.name} className={'min-w-0 rounded-xl border p-2 text-left ' + (picked ? 'border-orange-600 bg-orange-50' : 'border-slate-200 hover:border-slate-400')}
              onClick={() => setSelected(current => picked ? current.filter(item => item.id !== file.id) : multiple ? [...current, file] : [file])}>
              <div className="grid h-24 place-items-center overflow-hidden rounded-lg bg-slate-100"><FilePreview file={file}/></div>
              <p className="mt-2 truncate text-xs font-semibold">{file.name}</p>
            </button>;
          })}
        </div>
        {cursor && <button type="button" className={libraryButton + ' mt-4'} disabled={refreshing} onClick={loadMore}>Load more</button>}
      </div>
      <footer className="flex items-center justify-end gap-2 border-t p-4">
        <button type="button" className={libraryButton} onClick={onClose}>Cancel</button>
        <button type="button" className={libraryPrimary} disabled={loading || submitting || uploading || !selected.length} onClick={() => void submit()}><ImageIcon size={16}/> {multiple ? 'Add selected (' + selected.length + ')' : 'Choose file'}</button>
      </footer>
    </section>
  </div>;
}
