import { useEffect, useState } from 'react';
import { Check, Copy, Download, Eye, FilePenLine, Sparkles, Trash2, Wand2, X } from 'lucide-react';
import { mediaService, type MediaFile, type MediaFolder } from '../../../services/mediaService';
import { FilePreview, libraryButton, libraryInput, libraryPrimary } from '../../ui/MediaPicker';
import { buildFolderOptions } from './fileManagerUtils';
import { formatBytes } from './formatBytes';

export function FileInspector({
  file,
  folders,
  trash,
  busy,
  close,
  action,
  onPreview,
  onOpenEditor,
  onOpenOptimizer,
  onRequestRename,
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
  onRequestRename: () => void;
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
              onClick={onRequestRename}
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
            This file is in Trash. Restore it to use in content, or delete it permanently from storage.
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
            onClick={() => void action(async () => { await mediaService.deleteFile(file.id, true); close(); }, 'File deleted.')}
          >
            Delete permanently
          </button>
        </div>
      )}
    </aside>
  );
}
