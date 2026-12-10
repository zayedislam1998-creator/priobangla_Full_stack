import type { Dispatch, SetStateAction } from 'react';
import { ArrowUp, Grid2X2, List, Search } from 'lucide-react';
import { mediaService, type MediaFolder } from '../../../services/mediaService';
import { compactControl, type Destination } from './fileManagerUtils';

interface MediaManagerToolbarProps {
  trash: boolean;
  allFiles: boolean;
  current: MediaFolder | null;
  breadcrumbs: MediaFolder[];
  navigate: (id: Destination) => void;
  busy: boolean;
  folderOptions: Array<{ id: string; label: string }>;
  action: (operation: () => Promise<unknown>, success?: string) => Promise<void>;
  search: string;
  setSearch: Dispatch<SetStateAction<string>>;
  type: string;
  setType: Dispatch<SetStateAction<string>>;
  sort: string;
  setSort: Dispatch<SetStateAction<string>>;
  layout: 'grid' | 'list';
  setLayout: Dispatch<SetStateAction<'grid' | 'list'>>;
}

export function MediaManagerToolbar({
  trash, allFiles, current, breadcrumbs, navigate, busy, folderOptions, action,
  search, setSearch, type, setType, sort, setSort, layout, setLayout,
}: MediaManagerToolbarProps) {
  return (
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
  );
}
