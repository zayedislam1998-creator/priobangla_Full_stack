import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { MediaAlbumRecord } from '../../../domain/media';
import { galleryRepository } from '../../../services/galleryRepository';

// ─────────────────────────────────────────────
// Album Picker (lightweight — no folder nav)
// ─────────────────────────────────────────────

export const AlbumPicker: React.FC<{
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  filterType?: 'photo' | 'video';
}> = ({ selectedIds, onChange, filterType }) => {
  const [albums, setAlbums] = useState<MediaAlbumRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const type = filterType ?? 'photo';
    galleryRepository.listAlbums(type, 50).then(p => {
      setAlbums(p.items);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [filterType]);

  const toggle = (id: string) => {
    onChange(selectedIds.includes(id)
      ? selectedIds.filter(x => x !== id)
      : [...selectedIds, id]);
  };

  if (loading) return <div className="h-8 animate-pulse rounded-lg bg-slate-100" />;
  if (!albums.length) return <p className="text-xs text-slate-400">No {filterType ?? 'photo'} albums yet. Create them in Photo Gallery or Video Gallery.</p>;

  return (
    <div className="flex flex-wrap gap-2">
      {albums.map(a => {
        const sel = selectedIds.includes(a.id);
        return (
          <button
            key={a.id}
            type="button"
            onClick={() => toggle(a.id)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
              sel
                ? 'border-orange-400 bg-orange-50 text-orange-700 shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:border-orange-200 hover:bg-orange-50/50'
            }`}
          >
            {sel && <Check size={12} className="text-orange-500" />}
            {a.name}
            <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-500">{a.itemCount}</span>
          </button>
        );
      })}
    </div>
  );
};
