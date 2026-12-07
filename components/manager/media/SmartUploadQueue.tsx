import React from 'react';
import { Loader2, X } from 'lucide-react';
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
  onCancelBatch: () => void;
}

export const SmartUploadQueue: React.FC<QueueProps> = ({ transfers, onCancelBatch }) => {
  const activeTransfers = transfers.filter(item => item.status === 'queued' || item.status === 'uploading');
  if (!activeTransfers.length) return null;

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(155px,1fr))] gap-3" role="status" aria-label="Uploading into this folder">
      {activeTransfers.map((item, index) => (
        <div key={item.id} className="flex min-h-40 flex-col justify-between rounded-2xl border border-dashed border-orange-300 bg-orange-50/60 p-3">
          <div className="flex items-start justify-between gap-2">
            <Loader2 size={20} className={`shrink-0 text-orange-500 ${item.status === 'uploading' ? 'animate-spin' : ''}`} />
            {index === 0 && (
              <button
                type="button"
                onClick={onCancelBatch}
                aria-label="Cancel batch"
                title="Cancel batch"
                className="grid h-6 w-6 place-items-center rounded-lg text-slate-400 hover:bg-white hover:text-rose-600"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-slate-800" title={item.label}>{item.label}</p>
            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>{item.size ? formatBytes(item.size) : 'Remote'}</span>
              <span className="shrink-0 text-orange-700">
                {item.status === 'queued'
                  ? 'Waiting'
                  : item.progress !== undefined && item.progress >= 100
                    ? 'Processing…'
                    : `${item.progress ?? 0}%`}
              </span>
            </div>
            {item.status === 'uploading' && (
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-orange-100">
                <div className="h-full bg-gradient-to-r from-orange-500 to-amber-400 transition-all" style={{ width: `${item.progress ?? 5}%` }} />
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
