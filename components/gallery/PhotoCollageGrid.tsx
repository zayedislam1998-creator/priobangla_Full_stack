import React from 'react';
import { ZoomIn } from 'lucide-react';
import type { PublicAlbumItem } from '../../services/publicGalleryService';

export type PhotoCollagePreset =
  | 'uniform'
  | 'bento'
  | 'masonry'
  | 'magazine-collage'
  | 'mosaic-story'
  | 'polaroid-scatter'
  | 'overlapping-showcase'
  | 'arch-editorial';

export type PhotoCardFrameStyle =
  | 'clean'
  | 'elevated-3d-shadow'
  | 'glass-border'
  | 'polaroid-frame';

interface PhotoCollageGridProps {
  items: PublicAlbumItem[];
  layout: string;
  cardFrame?: string;
  columns: number;
  mobileColumns: number;
  aspect?: string;
  focalPoints?: Record<string, { x: number; y: number; scale?: number }>;
  focalPointsByUrl?: Record<string, string>;
  onSelect: (index: number) => void;
  /** Optional prefix so TabsDisplay keys remain distinct across album switches. */
  keyPrefix?: string;
}

const resolveFocalStyle = (
  item: PublicAlbumItem,
  focalPoints?: Record<string, { x: number; y: number; scale?: number }>,
  focalPointsByUrl?: Record<string, string>,
): React.CSSProperties => {
  const fp = focalPoints?.[item.fileId || ''];
  const fpUrl = focalPointsByUrl?.[item.url || ''];
  let scale = 1;
  if (fp?.scale) scale = fp.scale;
  else if (fpUrl) {
    const match = fpUrl.match(/\|scale=([0-9.]+)/);
    if (match) scale = parseFloat(match[1]);
  }
  const objectPosition = fp
    ? `${fp.x}% ${fp.y}%`
    : fpUrl
      ? fpUrl.replace(/\|scale=[0-9.]+/, '').replace('|smart', '')
      : 'center 35%';

  return {
    objectPosition,
    transform: scale !== 1 ? `scale(${scale})` : undefined,
  };
};

const frameWrapperClasses = (cardFrame: string): string => {
  switch (cardFrame) {
    case 'elevated-3d-shadow':
      return 'rounded-2xl bg-white p-1 ring-1 ring-slate-200/90 shadow-[0_16px_34px_-14px_rgba(15,23,42,0.28)] hover:-translate-y-1 hover:shadow-[0_24px_44px_-14px_rgba(234,88,12,0.26)] transition-all duration-300';
    case 'glass-border':
      return 'rounded-2xl bg-gradient-to-br from-orange-50/90 via-white to-sky-50/90 p-1.5 ring-1 ring-slate-200/80 shadow-[0_10px_26px_-14px_rgba(15,23,42,0.2)] hover:-translate-y-0.5 transition-all duration-300';
    case 'polaroid-frame':
      return 'rounded-xl bg-white p-1.5 pb-6 ring-1 ring-slate-200 shadow-[0_14px_28px_-14px_rgba(15,23,42,0.26)] hover:-translate-y-1 transition-all duration-300';
    default:
      return 'rounded-xl bg-slate-100';
  }
};

const desktopColsClass = (columns: number, mobileColumns: number): string => {
  const mob =
    mobileColumns <= 1 ? 'grid-cols-1' :
    mobileColumns === 3 ? 'grid-cols-3' :
    mobileColumns >= 4 ? 'grid-cols-4' :
    'grid-cols-2';
  if (columns <= 3) return `${mob} sm:grid-cols-3 lg:grid-cols-4`;
  if (columns === 5) return `${mob} sm:grid-cols-4 lg:grid-cols-5`;
  if (columns >= 6) return `${mob} sm:grid-cols-4 md:grid-cols-6`;
  return `${mob} sm:grid-cols-3 md:grid-cols-4`;
};

const aspectToClass = (aspect: string): string =>
  aspect === 'landscape' ? 'aspect-[4/3]' :
  aspect === 'portrait'  ? 'aspect-[3/4]' :
  aspect === 'wide'      ? 'aspect-[16/9]' :
                           'aspect-square';

/**
 * Reusable Photo Collage & Editorial Layout Engine shared by Tab Gallery (T-GALLERY)
 * and Grid Gallery (G-GALLERY). Adapts automatically from desktop collage compositions
 * to mobile-first 2-col app layouts without leaving empty grid gaps.
 */
export const PhotoCollageGrid: React.FC<PhotoCollageGridProps> = ({
  items,
  layout,
  cardFrame = 'clean',
  columns,
  mobileColumns,
  aspect = 'square',
  focalPoints,
  focalPointsByUrl,
  onSelect,
  keyPrefix = 'collage',
}) => {
  const normalizedLayout = (layout === 'columns' ? 'uniform' : layout) as PhotoCollagePreset;
  const aspectClass = aspectToClass(aspect);
  const frameClass = frameWrapperClasses(cardFrame);
  const colsClass = desktopColsClass(columns, mobileColumns);

  // Masonry multi-column flow
  if (normalizedLayout === 'masonry') {
    return (
      <div className="columns-2 sm:columns-3 lg:columns-4 gap-2 sm:gap-3 space-y-2 sm:space-y-3">
        {items.map((item, i) => (
          <div
            key={`${keyPrefix}-${item.id}-${i}`}
            className={`break-inside-avoid relative group cursor-pointer overflow-hidden ${frameClass}`}
            onClick={() => onSelect(i)}
          >
            <img
              src={item.thumbnailUrl || item.url}
              alt={item.altOverride || item.caption || ''}
              loading={i === 0 ? 'eager' : 'lazy'}
              className="w-full rounded-lg object-cover transition-transform duration-500 group-hover:scale-105"
              style={resolveFocalStyle(item, focalPoints, focalPointsByUrl)}
              onError={e => { (e.target as HTMLImageElement).style.opacity = '0'; }}
            />
            <div className="pointer-events-none absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors duration-250" />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <ZoomIn size={15} className="text-white drop-shadow-md" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Polaroid Scrapbook Collage
  if (normalizedLayout === 'polaroid-scatter') {
    return (
      <div className={`grid ${colsClass} gap-3 sm:gap-5 py-1`}>
        {items.map((item, i) => {
          const tilt = i % 3 === 0 ? '-rotate-1 sm:-rotate-2' : i % 3 === 1 ? 'rotate-1 sm:rotate-2' : '-rotate-[0.5deg]';
          return (
            <div
              key={`${keyPrefix}-${item.id}-${i}`}
              onClick={() => onSelect(i)}
              className={`group relative cursor-pointer rounded-xl bg-white p-1.5 pb-6 sm:p-2 sm:pb-7 border border-slate-200/90 shadow-[0_14px_30px_-14px_rgba(15,23,42,0.26)] transition-all duration-300 ${tilt} hover:rotate-0 hover:-translate-y-1.5 hover:shadow-[0_24px_42px_-14px_rgba(234,88,12,0.28)]`}
            >
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-slate-100">
                <img
                  src={item.thumbnailUrl || item.url}
                  alt={item.altOverride || item.caption || ''}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  style={resolveFocalStyle(item, focalPoints, focalPointsByUrl)}
                  onError={e => { (e.target as HTMLImageElement).style.opacity = '0'; }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between px-1">
                <span className="truncate text-[10px] sm:text-xs font-bold text-slate-700">
                  {item.caption || `Moment #${i + 1}`}
                </span>
                <span className="shrink-0 font-mono text-[9px] font-bold text-slate-400">
                  {String(i + 1).padStart(2, '0')}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // 3D Layered Frame Collage (Overlapping Showcase)
  if (normalizedLayout === 'overlapping-showcase') {
    return (
      <div className={`grid ${colsClass} gap-3 sm:gap-5 pb-3 pt-1`}>
        {items.map((item, i) => (
          <div
            key={`${keyPrefix}-${item.id}-${i}`}
            className={`group relative pb-1.5 pr-1.5 ${i % 2 === 1 ? 'sm:translate-y-2' : ''}`}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-1.5 bottom-0 top-1.5 rounded-2xl bg-gradient-to-br from-orange-200/80 via-amber-100/75 to-slate-200/80 ring-1 ring-orange-300/40 transition-transform duration-300 group-hover:translate-x-1 group-hover:translate-y-1"
            />
            <div
              onClick={() => onSelect(i)}
              className="relative aspect-[4/3] cursor-pointer overflow-hidden rounded-2xl border-2 border-white bg-slate-100 shadow-[0_14px_30px_-14px_rgba(15,23,42,0.28)] transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_22px_40px_-14px_rgba(234,88,12,0.3)]"
            >
              <img
                src={item.thumbnailUrl || item.url}
                alt={item.altOverride || item.caption || ''}
                loading={i === 0 ? 'eager' : 'lazy'}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                style={resolveFocalStyle(item, focalPoints, focalPointsByUrl)}
                onError={e => { (e.target as HTMLImageElement).style.opacity = '0'; }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-2.5">
                <span className="line-clamp-1 text-[11px] font-bold text-white">
                  {item.caption || `View Photo #${i + 1}`}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Sculpted Arch / Pill Editorial Gallery
  if (normalizedLayout === 'arch-editorial') {
    return (
      <div className={`grid ${colsClass} gap-2.5 sm:gap-4`}>
        {items.map((item, i) => {
          const isArch = i % 2 === 0;
          return (
            <div
              key={`${keyPrefix}-${item.id}-${i}`}
              onClick={() => onSelect(i)}
              className={`group relative aspect-[4/5] cursor-pointer overflow-hidden bg-slate-100 p-1 ring-1 ring-slate-200/90 shadow-[0_12px_26px_-14px_rgba(15,23,42,0.22)] transition-all duration-300 hover:-translate-y-1 hover:ring-orange-300 hover:shadow-[0_20px_38px_-14px_rgba(234,88,12,0.26)] ${
                isArch ? 'rounded-t-full rounded-b-2xl' : 'rounded-2xl sm:rounded-[28px]'
              }`}
            >
              <div className={`relative h-full w-full overflow-hidden ${isArch ? 'rounded-t-full rounded-b-xl' : 'rounded-xl sm:rounded-[24px]'}`}>
                <img
                  src={item.thumbnailUrl || item.url}
                  alt={item.altOverride || item.caption || ''}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  style={resolveFocalStyle(item, focalPoints, focalPointsByUrl)}
                  onError={e => { (e.target as HTMLImageElement).style.opacity = '0'; }}
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-center pb-3">
                  <ZoomIn size={16} className="text-white" />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Bento / Editorial Magazine Collage / Story Mosaic (dense repeating grid — zero awkward gaps)
  if (normalizedLayout === 'bento' || normalizedLayout === 'magazine-collage' || normalizedLayout === 'mosaic-story') {
    return (
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3 grid-flow-dense">
        {items.map((item, i) => {
          let spanClass = aspectClass;
          if (normalizedLayout === 'magazine-collage' || normalizedLayout === 'bento') {
            const slot = i % 6;
            if (slot === 0) spanClass = 'col-span-2 row-span-2 aspect-square md:aspect-auto md:min-h-[260px]';
            else if (slot === 3 && items.length >= 4) spanClass = 'col-span-2 aspect-[2/1]';
            else spanClass = 'aspect-square';
          } else {
            // mosaic-story: 5-item rhythmic pattern
            const slot = i % 5;
            if (slot === 0) spanClass = 'col-span-2 md:col-span-1 md:row-span-2 aspect-[4/3] md:aspect-auto md:min-h-[240px]';
            else if (slot === 4 && items.length >= 5) spanClass = 'col-span-2 aspect-[2/1]';
            else spanClass = 'aspect-[4/3]';
          }

          return (
            <div
              key={`${keyPrefix}-${item.id}-${i}`}
              onClick={() => onSelect(i)}
              className={`group relative overflow-hidden cursor-pointer ${spanClass} ${frameClass}`}
            >
              <img
                src={item.thumbnailUrl || item.url}
                alt={item.altOverride || item.caption || ''}
                loading={i === 0 ? 'eager' : 'lazy'}
                className="h-full w-full rounded-lg object-cover transition-transform duration-500 group-hover:scale-105"
                style={resolveFocalStyle(item, focalPoints, focalPointsByUrl)}
                onError={e => { (e.target as HTMLImageElement).style.opacity = '0'; }}
              />
              <div className="pointer-events-none absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors duration-250" />
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                <ZoomIn size={16} className="text-white drop-shadow-md" />
              </div>
              {(cardFrame === 'polaroid-frame' || item.caption) && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/70 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                  <p className="text-white text-[11px] font-semibold line-clamp-1">{item.caption}</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  // Uniform grid fallback (respects cardFrame & aspect)
  return (
    <div className={`grid ${colsClass} gap-2 sm:gap-2.5`}>
      {items.map((item, i) => (
        <div
          key={`${keyPrefix}-${item.id}-${i}`}
          onClick={() => onSelect(i)}
          className={`group relative overflow-hidden cursor-pointer ${aspectClass} ${frameClass}`}
        >
          <img
            src={item.thumbnailUrl || item.url}
            alt={item.altOverride || item.caption || ''}
            loading={i === 0 ? 'eager' : 'lazy'}
            className="h-full w-full rounded-lg object-cover transition-transform duration-500 group-hover:scale-105"
            style={resolveFocalStyle(item, focalPoints, focalPointsByUrl)}
            onError={e => { (e.target as HTMLImageElement).style.opacity = '0'; }}
          />
          <div className="pointer-events-none absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors duration-250" />
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
            <ZoomIn size={14} className="text-white drop-shadow-md" />
          </div>
          {item.caption && (
            <div className="pointer-events-none absolute inset-x-0 bottom-0 p-1.5 bg-gradient-to-t from-black/65 to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
              <p className="text-white text-[10px] font-semibold line-clamp-1">{item.caption}</p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
