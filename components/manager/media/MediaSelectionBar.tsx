import type { Dispatch, SetStateAction } from 'react';
import { FileArchive, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import type { MediaFile } from '../../../services/mediaService';
import { mediaService } from '../../../services/mediaService';

interface MediaSelectionBarProps {
  trash: boolean;
  selectedIds: string[];
  files: MediaFile[];
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  selectedPhotos: MediaFile[];
  setOptimizerFiles: Dispatch<SetStateAction<MediaFile[] | null>>;
  folderOptions: Array<{ id: string; label: string }>;
  runBulk: (bulkType: 'move' | 'trash' | 'restore' | 'delete', targetFolderId?: string | null) => void;
  action: (operation: () => Promise<unknown>, success?: string) => Promise<void>;
}

export function MediaSelectionBar({
  trash, selectedIds, files, setSelectedIds, selectedPhotos, setOptimizerFiles, folderOptions, runBulk, action,
}: MediaSelectionBarProps) {
  return (
    <>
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
    </>
  );
}
