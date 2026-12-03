import React from 'react';
import { CheckCircle2, Loader2, X, XCircle } from 'lucide-react';
import { formatBytes } from './formatBytes';

export type QueueTransfer = {
  id: string;
  label: string;
  size?: number;
  progress?: number;
  status: 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';
  result?: string;
};

interface QueueProps {
  transfers: QueueTransfer[];
  busy: boolean;
  onCancelBatch: () => void;
  onClear: () => void;
}

export const SmartUploadQueue: React.FC<QueueProps> = ({ transfers, busy, onCancelBatch, onClear }) => {
  if (!transfers.length) return null;
  const completed = transfers.filter(item => item.status === 'done' || item.status === 'error' || item.status === 'cancelled').length;

  return (
    <section className="border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-black">
          {busy ? <Loader2 size={15} className="animate-spin text-orange-400" /> : <CheckCircle2 size={15} className="text-emerald-400" />}
          <span>Sequential Transfer Queue ({completed}/{transfers.length})</span>
        </div>
        <div className="flex items-center gap-2">
          {busy ? (
            <button
              type="button"
              onClick={onCancelBatch}
              className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white hover:bg-rose-500"
            >
              Cancel batch
            </button>
          ) : (
            <button
              type="button"
              onClick={onClear}
              className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-white/20"
            >
              <X size={13} /> Clear
            </button>
          )}
        </div>
      </div>

      <ul className="mt-2.5 grid max-h-44 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
        {transfers.map(item => (
          <li key={item.id} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 flex-1 truncate font-semibold text-slate-100" title={item.label}>{item.label}</span>
              {item.status === 'done' && <CheckCircle2 size={14} className="shrink-0 text-emerald-400" />}
              {(item.status === 'error' || item.status === 'cancelled') && <XCircle size={14} className="shrink-0 text-rose-400" />}
              {item.status === 'uploading' && <Loader2 size={14} className="shrink-0 animate-spin text-orange-400" />}
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>{item.size ? formatBytes(item.size) : 'Remote'}</span>
              <span className={item.status === 'error' ? 'text-rose-300' : item.status === 'done' ? 'text-emerald-300' : 'text-orange-300'}>
                {item.status === 'uploading' && item.progress !== undefined
                  ? (item.progress >= 100 ? 'Processing…' : `${item.progress}%`)
                  : item.result || 'Queued'}
              </span>
            </div>
            {item.status === 'uploading' && (
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all" style={{ width: `${item.progress ?? 5}%` }} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
};
