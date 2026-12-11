import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { DisplayKind, GalleryDisplayRecord, ResolvedDisplaySource } from '../../domain/media';
import { galleryRepository } from '../../services/galleryRepository';
import { publicGalleryService, type PublicAlbumItem } from '../../services/publicGalleryService';
import { mediaRepository } from '../../services/mediaRepository';
import { displayMediaUrls } from '../../services/mediaVariants';
import { syncClient } from '../../services/syncClient';
import { ChevronLeft, ChevronRight, X, Maximize2, ZoomIn, Images, Film, Play, Facebook, ExternalLink } from 'lucide-react';
import { useDisplayAutoplay } from './DisplayRuntime';
import { getInnerMediaMotionProps, getSliderContainerVariants, normalizeSliderMotionEffect } from './sliderMotion';
import { mobileGridColsClass, mobileItemBudget, normalizeMobileLayout, type MobileLayoutConfig } from '../../domain/mobileLayout';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { MobileSwipeCarousel } from '../ui/MobileSwipeCarousel';
import { ScrollableTabStrip } from '../ui/ScrollableTabStrip';
import { PhotoCollageGrid } from './PhotoCollageGrid';
import { bannerSizeClass, bannerTargetRatio, cardAspectClass, videoAspectClass } from './aspectRatios';

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────
interface Source {
  albumId: string;
  label: string;
  items: PublicAlbumItem[];
}

// ─────────────────────────────────────────────
// LocalStorage Cache helpers
// ─────────────────────────────────────────────
const CACHE_PREFIX = 'prio-display-src:v2:';

const readSourceCache = (displayId: string): Source[] => {
  try {
    return JSON.parse(localStorage.getItem(`${CACHE_PREFIX}${displayId}`) || '[]');
  } catch {
    return [];
  }
};

const writeSourceCache = (displayId: string, sources: Source[]) => {
  try {
    const slim = sources.map(s => ({
      albumId: s.albumId,
      label: s.label,
      items: s.items.map(item => ({
        id: item.id, url: item.url, thumbnailUrl: item.thumbnailUrl, displayUrl: item.displayUrl, caption: item.caption,
        fileId: item.fileId, altOverride: item.altOverride,
        externalUrl: item.externalUrl, position: item.position, file: null,
      })),
    }));
    localStorage.setItem(`${CACHE_PREFIX}${displayId}`, JSON.stringify(slim));
  } catch { /* quota full */ }
};

// ─────────────────────────────────────────────
// Lightbox
// ─────────────────────────────────────────────
const Lightbox: React.FC<{ items: PublicAlbumItem[]; index: number; onClose: () => void }> = ({ items, index: startIndex, onClose }) => {
  const [current, setCurrent] = useState(startIndex);
  const item = items[current];

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setCurrent(p => (p + 1) % items.length);
      if (e.key === 'ArrowLeft') setCurrent(p => (p - 1 + items.length) % items.length);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [items.length, onClose]);

  if (!item) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/95 backdrop-blur-xl p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.93, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.93, opacity: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="relative max-w-5xl max-h-[92vh] flex flex-col items-center"
        onClick={e => e.stopPropagation()}
      >
        <AnimatePresence mode="wait">
          <motion.img
            key={current}
            src={item.displayUrl || item.url}
            alt={item.altOverride || item.caption || 'Gallery'}
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.02 }}
            transition={{ duration: 0.3 }}
            className="max-w-full max-h-[80vh] object-contain rounded-2xl shadow-2xl ring-1 ring-white/10 select-none"
            draggable={false}
          />
        </AnimatePresence>

        {item.caption && (
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-4 text-center text-sm text-white/70 max-w-lg"
          >
            {item.caption}
          </motion.p>
        )}

        <button
          onClick={onClose}
          className="absolute -top-4 -right-4 w-10 h-10 rounded-full bg-slate-900 border border-white/15 text-white flex items-center justify-center hover:bg-white hover:text-slate-900 transition-all duration-200 shadow-xl"
        >
          <X size={18} />
        </button>

        {items.length > 1 && (
          <>
            <button
              onClick={() => setCurrent(p => (p - 1 + items.length) % items.length)}
              className="absolute left-0 top-1/2 -translate-y-1/2 -translate-x-14 w-11 h-11 rounded-full bg-white/10 border border-white/20 text-white flex items-center justify-center hover:bg-white hover:text-slate-900 transition-all duration-200 backdrop-blur-sm"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              onClick={() => setCurrent(p => (p + 1) % items.length)}
              className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-14 w-11 h-11 rounded-full bg-white/10 border border-white/20 text-white flex items-center justify-center hover:bg-white hover:text-slate-900 transition-all duration-200 backdrop-blur-sm"
            >
              <ChevronRight size={20} />
            </button>
          </>
        )}

        <div className="mt-3 text-[11px] font-bold uppercase tracking-widest text-white/40">
          {current + 1} / {items.length}
        </div>
      </motion.div>
    </motion.div>
  );
};

// ─────────────────────────────────────────────
// BANNER DISPLAY — compact, fixed-height hero strip
// ─────────────────────────────────────────────
const BannerDisplay: React.FC<{ display: GalleryDisplayRecord; sources: Source[] }> = ({ display, sources }) => {
  const items = useMemo(() => sources.flatMap(s => s.items).filter(i => i.url), [sources]);
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [paused, setPaused] = useState(false);
  const [naturalRatios, setNaturalRatios] = useState<Record<string, number>>({});
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const speed = Math.max(2500, Number(display.behavior?.speed) || 5000);
  const style = String(display.behavior?.style || 'classic');
  const bannerTheme = String(display.behavior?.bannerTheme || 'clean-banner');
  const bannerSize = String(display.behavior?.height || 'cinematic');
  const bannerFitMode = display.behavior?.fitMode === 'contain' ? 'contain' : 'smart';

  const sectionRef = useRef<HTMLElement>(null);
  const touchStartX = useRef<number | null>(null);
  const autoplayActive = useDisplayAutoplay(display, sectionRef);

  useEffect(() => {
    if (items.length < 2 || paused || lightboxIdx !== null || !autoplayActive) return;
    const t = setInterval(() => {
      setDirection(1);
      setCurrent(p => (p + 1) % items.length);
    }, speed);
    return () => clearInterval(t);
  }, [items.length, paused, speed, lightboxIdx, autoplayActive]);

  useEffect(() => {
    if (items.length < 2 || typeof window === 'undefined') return;
    [items[(current + 1) % items.length], items[(current - 1 + items.length) % items.length]].forEach(entry => {
      const url = entry?.displayUrl || entry?.url;
      if (url) {
        const img = new window.Image();
        img.src = url;
      }
    });
  }, [items, current]);

  const go = (dir: 1 | -1) => {
    setDirection(dir);
    setCurrent(p => (p + dir + items.length) % items.length);
  };

  if (!items.length) return null;
  const item = items[current];

  // Height / Aspect ratio based on behavior.height
  const heightClass = bannerSizeClass(bannerSize);
  const boxRatio = bannerTargetRatio(bannerSize);

  const effect = normalizeSliderMotionEffect(style);
  const isCards = effect === 'cards';
  const isCurtain = effect === 'curtain';
  const activeVariants = getSliderContainerVariants(effect);
  const isElevated3D = bannerTheme === '3d-elevated-card';
  const isLayeredRibbon = bannerTheme === 'layered-ribbon';
  const isGlassStage = bannerTheme === 'glass-stage';
  const isSplitCollage = bannerTheme === 'split-collage-banner' && items.length > 1;

  const wrapperClass = isGlassStage
    ? 'rounded-[22px] sm:rounded-[28px] border border-orange-200/70 bg-gradient-to-br from-orange-50/90 via-white/95 to-cyan-50/85 p-1.5 sm:p-2.5 shadow-[0_22px_50px_-18px_rgba(15,23,42,0.24)] backdrop-blur-md'
    : isLayeredRibbon
      ? 'relative pb-2.5 pr-2 sm:pb-3.5 sm:pr-3'
      : isElevated3D
        ? 'stage-3d relative'
        : '';

  const stageSurfaceClass = isElevated3D
    ? 'rounded-[22px] bg-slate-900 shadow-[0_26px_58px_-16px_rgba(234,88,12,0.34),0_16px_36px_-14px_rgba(15,23,42,0.45)] ring-2 ring-orange-200/70'
    : isLayeredRibbon
      ? 'rounded-[20px] bg-slate-900 shadow-[0_20px_42px_-16px_rgba(15,23,42,0.38)] ring-2 ring-white'
      : isGlassStage
        ? 'rounded-[18px] sm:rounded-[22px] bg-slate-900 ring-1 ring-slate-900/10'
        : 'rounded-[20px] bg-slate-900 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.3)] ring-1 ring-slate-900/5';

  const sideIdx1 = items.length > 1 ? (current + 1) % items.length : -1;
  const sideIdx2 = items.length > 2 ? (current + 2) % items.length : sideIdx1;

  return (
    <>
      <div className={wrapperClass}>
        {isLayeredRibbon && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-3 bottom-0 top-2.5 rounded-[22px] bg-gradient-to-r from-orange-300/70 via-amber-200/70 to-slate-300/75" />
        )}

        <div className={isSplitCollage ? 'grid gap-2.5 md:grid-cols-[minmax(0,70%)_minmax(0,30%)] md:gap-4 items-stretch' : undefined}>
          <section
            ref={sectionRef}
            className={`relative ${heightClass} w-full overflow-hidden ${stageSurfaceClass} group`}
            style={{ perspective: isCards ? 1200 : undefined }}
            aria-label={display.name}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onTouchStart={event => {
              touchStartX.current = event.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={event => {
              if (touchStartX.current === null || items.length < 2) return;
              const deltaX = (event.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(deltaX) < 40) return;
              go(deltaX < 0 ? 1 : -1);
            }}
          >
            <AnimatePresence initial={false} custom={direction} mode="sync">
              {(() => {
                const fp = (display.behavior?.focalPoints as Record<string, { x: number; y: number; scale?: number; smartFit?: boolean }> | undefined)?.[item.fileId || ''];
                const fpByUrlMap = display.behavior?.focalPointsByUrl as Record<string, string> | undefined;
                const fpUrl = fpByUrlMap?.[item.url || ''] ?? fpByUrlMap?.[(item.url || '').replace(/\?.*$/, '')];
                const imageUrl = item.displayUrl || item.url;
                
                let scale = 1;
                let isSmartFit = false;
                let objectPosition = 'center 35%';
                let panX = 50;
                let panY = 50;
                if (fp) {
                  scale = fp.scale || 1;
                  isSmartFit = !!fp.smartFit;
                  panX = fp.x;
                  panY = fp.y;
                  objectPosition = `${fp.x}% ${fp.y}%`;
                } else if (fpUrl) {
                  const match = fpUrl.match(/\|scale=([0-9.]+)/);
                  if (match) scale = parseFloat(match[1]);
                  isSmartFit = fpUrl.includes('|smart');
                  objectPosition = fpUrl.replace(/\|scale=[0-9.]+/, '').replace('|smart', '').replace('|cover', '').trim();
                  const pctMatch = objectPosition.match(/^([0-9.]+)%\s+([0-9.]+)%$/);
                  if (pctMatch) {
                    panX = parseFloat(pctMatch[1]);
                    panY = parseFloat(pctMatch[2]);
                  }
                }
                const naturalRatio = naturalRatios[imageUrl];
                const ratioMismatch = naturalRatio && boxRatio > 0
                  ? Math.max(naturalRatio / boxRatio, boxRatio / naturalRatio)
                  : 1;
                const autoContain = bannerFitMode === 'contain' || (bannerFitMode === 'smart' && ratioMismatch > 1.08);
                const effectiveContain = isSmartFit || (!fp && !fpUrl && autoContain);

                const cropStyle: React.CSSProperties = effectiveContain
                  ? {
                      objectPosition: 'center',
                      transform: panX !== 50 || panY !== 50 || scale !== 1
                        ? `translate(${panX - 50}%, ${panY - 50}%) scale(${scale})`
                        : undefined,
                    }
                  : { objectPosition, transform: scale !== 1 ? `scale(${scale})` : undefined };

                const innerMotion = getInnerMediaMotionProps(effect, current, speed, effectiveContain);
                const mediaNode = (
                  <>
                    {effectiveContain && (
                      <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
                        <img src={item.thumbnailUrl || item.url} className="w-full h-full object-cover blur-3xl opacity-60 scale-110" alt="" />
                        <div className="absolute inset-0 bg-slate-900/20"></div>
                      </div>
                    )}
                    <img
                      src={imageUrl}
                      alt={item.altOverride || item.caption || display.name}
                      className={`h-full w-full select-none transition-all ${effectiveContain ? 'object-contain drop-shadow-2xl z-10 relative' : 'object-cover'}`}
                      style={cropStyle}
                      loading="eager"
                      decoding="async"
                      onLoad={event => {
                        const w = event.currentTarget.naturalWidth;
                        const h = event.currentTarget.naturalHeight;
                        if (w > 0 && h > 0) {
                          const r = Number((w / h).toFixed(3));
                          setNaturalRatios(prev => (prev[imageUrl] === r ? prev : { ...prev, [imageUrl]: r }));
                        }
                      }}
                      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                    />
                  </>
                );

                return (
                  <motion.div
                    key={`${effect}:${current}`}
                    custom={direction}
                    variants={activeVariants}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    style={{ willChange: 'transform, opacity' }}
                    className="absolute inset-0 cursor-pointer overflow-hidden"
                    onClick={() => setLightboxIdx(current)}
                  >
                    {innerMotion ? (
                      <motion.div
                        initial={innerMotion.initial}
                        animate={innerMotion.animate}
                        transition={innerMotion.transition}
                        style={{ willChange: 'transform' }}
                        className="h-full w-full"
                      >
                        {mediaNode}
                      </motion.div>
                    ) : (
                      mediaNode
                    )}
                    {isCurtain && (
                      <motion.div
                        key={`banner-seam-${current}`}
                        initial={{ opacity: 0.65, x: direction >= 0 ? '96%' : '-96%' }}
                        animate={{ opacity: 0, x: direction >= 0 ? '-12%' : '12%' }}
                        transition={{ duration: 0.92, ease: [0.77, 0, 0.175, 1] }}
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-0 z-[3] w-10 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                      />
                    )}
                  </motion.div>
                );
              })()}
            </AnimatePresence>

            {/* Theme Overlays: Floating Ribbon / Counter / Glass Progress Bar */}
            {(isLayeredRibbon || isElevated3D) && (
              <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-slate-950/55 via-slate-950/15 to-transparent p-3 sm:p-4">
                <span className="inline-flex max-w-[75%] items-center gap-1.5 truncate rounded-full border border-white/25 bg-slate-950/55 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                  <span className="truncate">{item.caption || display.name}</span>
                </span>
                {items.length > 1 && (
                  <span className="rounded-full bg-black/50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white/90 backdrop-blur-md">
                    {String(current + 1).padStart(2, '0')}/{String(items.length).padStart(2, '0')}
                  </span>
                )}
              </div>
            )}

            {(isLayeredRibbon || isGlassStage) && items.length > 1 && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1 bg-white/15 overflow-hidden" aria-hidden="true">
                {autoplayActive && !paused ? (
                  <motion.div
                    key={`banner-progress-${current}-${speed}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: Math.max(1.5, speed / 1000), ease: 'linear' }}
                    style={{ transformOrigin: '0% 50%' }}
                    className="h-full w-full bg-gradient-to-r from-orange-500 via-amber-400 to-orange-500"
                  />
                ) : (
                  <div
                    className="h-full bg-orange-500/80 transition-all duration-300"
                    style={{ width: `${((current + 1) / items.length) * 100}%` }}
                  />
                )}
              </div>
            )}

            {/* Expand */}
            <div className={`absolute ${isLayeredRibbon || isElevated3D ? 'bottom-3 right-3' : 'top-4 right-5'} z-20 opacity-0 group-hover:opacity-100 transition-opacity duration-300`}>
              <div
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg transition-all hover:scale-105 hover:text-orange-600"
                onClick={() => setLightboxIdx(current)}
              >
                <Maximize2 size={14} className="text-current" />
              </div>
            </div>

            {/* Prev/Next */}
            {items.length > 1 && (
              <>
                <button
                  onClick={(e) => { e.stopPropagation(); go(-1); }}
                  className="absolute left-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 opacity-0 shadow-lg transition-all group-hover:opacity-100 hover:scale-105 hover:text-orange-600"
                  aria-label="Previous slide"
                >
                  <ChevronLeft size={20} />
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); go(1); }}
                  className="absolute right-3 top-1/2 z-20 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 opacity-0 shadow-lg transition-all group-hover:opacity-100 hover:scale-105 hover:text-orange-600"
                  aria-label="Next"
                >
                  <ChevronRight size={20} />
                </button>
              </>
            )}
          </section>

          {/* Desktop 3D Split Collage Stack (Next 2 Slides) */}
          {isSplitCollage && (
            <div className={`hidden md:grid grid-rows-2 gap-3 ${heightClass}`}>
              {[sideIdx1, sideIdx2].filter(idx => idx >= 0).map((targetIdx, slotIdx) => {
                const sideItem = items[targetIdx];
                return (
                  <button
                    key={`${targetIdx}-${slotIdx}`}
                    type="button"
                    onClick={() => { setDirection(1); setCurrent(targetIdx); }}
                    className="group/side relative overflow-hidden rounded-[18px] bg-slate-900 shadow-[0_14px_30px_-14px_rgba(15,23,42,0.4)] ring-1 ring-slate-200/80 transition-all duration-300 hover:-translate-y-0.5 hover:ring-orange-400"
                    aria-label={`Jump to banner slide ${targetIdx + 1}`}
                  >
                    <img
                      src={sideItem.displayUrl || sideItem.url}
                      alt={sideItem.caption || `Preview ${targetIdx + 1}`}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover/side:scale-105"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                    <span className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-left text-[10px] font-black text-white">
                      <span className="truncate">{sideItem.caption || `Up Next #${targetIdx + 1}`}</span>
                      <span className="shrink-0 rounded-full bg-orange-500 px-1.5 py-0.5 font-mono text-[9px]">
                        {String(targetIdx + 1).padStart(2, '0')}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Mobile Compact Live Thumb Strip for Split Collage Banner */}
          {isSplitCollage && (
            <div className="flex gap-2 overflow-x-auto no-scrollbar py-0.5 md:hidden">
              {items.slice(0, 8).map((thumbItem, idx) => (
                <button
                  key={thumbItem.id || idx}
                  type="button"
                  onClick={() => { setDirection(idx > current ? 1 : -1); setCurrent(idx); }}
                  className={`relative h-12 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    idx === current ? 'border-orange-500 shadow-md scale-[1.03]' : 'border-transparent opacity-65'
                  }`}
                  aria-label={`Show slide ${idx + 1}`}
                >
                  <img src={thumbItem.thumbnailUrl || thumbItem.displayUrl || thumbItem.url} alt="" className="h-full w-full object-cover" loading="lazy" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {items.length > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2" aria-label="Banner navigation">
          {items.map((_, i) => (
            <button
              key={i}
              onClick={() => { setDirection(i > current ? 1 : -1); setCurrent(i); }}
              className={`h-2 rounded-full transition-all duration-300 ${i === current ? 'w-7 bg-orange-500' : 'w-2 bg-slate-300 hover:bg-slate-400'}`}
              aria-label={`Slide ${i + 1}`}
            />
          ))}
        </div>
      )}

      <AnimatePresence>
        {lightboxIdx !== null && (
          <Lightbox items={items} index={lightboxIdx} onClose={() => setLightboxIdx(null)} />
        )}
      </AnimatePresence>
    </>
  );
};

// ─────────────────────────────────────────────
// TABS DISPLAY — compact uniform thumbnail grid
// Each album = one tab. photosPerRow controls columns.
// ─────────────────────────────────────────────
const TabsDisplay: React.FC<{ display: GalleryDisplayRecord; sources: Source[] }> = ({ display, sources }) => {
  const isMobile = useIsMobileViewport();
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const autoplay = Boolean(display.behavior?.autoTabCycle);
  const interval = Math.max(3000, Number(display.behavior?.autoplayInterval) * 1000 || 6000);
  const tabStyle = String(display.behavior?.tabStyle || 'glass-pills');
  const photoLayout = String(display.behavior?.photoLayout || 'uniform');
  const cardFrame = String(display.behavior?.cardFrame || 'clean');
  // photosPerRow: how many photos appear per row (3, 4, 5, 6)
  const photosPerRow = Math.max(3, Math.min(6, Number(display.behavior?.columns) || 4));
  const maxItems = Math.min(40, Math.max(4, Number(display.behavior?.maxItems) || 16));
  const tabsAspect = String(display.behavior?.aspect || 'square');
  const tabsFitMode = display.behavior?.fitMode === 'contain' || tabsAspect === 'auto' ? 'contain' : 'cover';
  const tabsAspectClass = cardAspectClass(tabsAspect, 'aspect-square');
  const mobileConfig = normalizeMobileLayout(
    (display.behavior?.mobile as Record<string, unknown> | undefined) ?? display.behavior,
    { mode: 'grid', columns: 3, rows: 3 },
    [2, 3, 4],
  );
  const initialItemBudget = Math.min(maxItems, 12);
  const effectiveItemBudget = isMobile
    ? mobileItemBudget(mobileConfig.columns, mobileConfig.rows, maxItems)
    : initialItemBudget;
  const [visibleCount, setVisibleCount] = useState(effectiveItemBudget);

  // Each selected album = one tab. Multiple albums → add an 'All' tab too.
  const tabs = useMemo<{ label: string; items: PublicAlbumItem[] }[]>(() => {
    const validSources = sources.filter(s => s.items.some(i => i.url));
    if (!validSources.length) return [];
    const all = validSources.flatMap(s => s.items).filter(i => i.url);
    if (validSources.length === 1) {
      return [{ label: validSources[0].label, items: all }];
    }
    return [
      { label: 'All', items: all },
      ...validSources.map(s => ({ label: s.label, items: s.items.filter(i => i.url) })),
    ];
  }, [sources]);

  const tabItems = useMemo(
    () => (tabs[activeIdx]?.items || []).slice(0, maxItems),
    [tabs, activeIdx, maxItems],
  );
  const currentItems = useMemo(() => tabItems.slice(0, visibleCount), [tabItems, visibleCount]);
  const hasMoreItems = tabItems.length > visibleCount;

  useEffect(() => {
    setVisibleCount(effectiveItemBudget);
  }, [activeIdx, effectiveItemBudget]);

  const sectionRef = useRef<HTMLElement>(null);
  const touchStartX = useRef<number | null>(null);
  const autoplayActive = useDisplayAutoplay(display, sectionRef);

  useEffect(() => {
    if (!autoplay || tabs.length < 2 || !autoplayActive) return;
    const t = setInterval(() => setActiveIdx(p => (p + 1) % tabs.length), interval);
    return () => clearInterval(t);
  }, [autoplay, tabs.length, interval, autoplayActive]);

  if (!tabs.length) return null;

  // ─── Tab button styles ───
  const renderTab = (label: string, idx: number) => {
    const isActive = idx === activeIdx;
    if (tabStyle === 'modern-underline') {
      return (
        <button key={idx} role="tab" aria-selected={isActive} data-tab-active={isActive ? 'true' : undefined} onClick={() => setActiveIdx(idx)}
          className={`relative shrink-0 px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-bold transition-all whitespace-nowrap
            ${isActive ? 'text-orange-600' : 'text-slate-500 hover:text-slate-800'}`}>
          {label}
          {isActive && <motion.div layoutId={`tuActive-${display.id}`}
            className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-orange-500 to-red-500 rounded-full"
            transition={{ type: 'spring', bounce: 0.2, duration: 0.45 }} />}
        </button>
      );
    }
    if (tabStyle === 'segmented') {
      return (
        <button key={idx} role="tab" aria-selected={isActive} data-tab-active={isActive ? 'true' : undefined} onClick={() => setActiveIdx(idx)}
          className={`relative shrink-0 px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-bold transition-all z-10 rounded-lg whitespace-nowrap
            ${isActive ? 'text-slate-900' : 'text-slate-500 hover:text-slate-700'}`}>
          {isActive && <motion.div layoutId={`tsActive-${display.id}`}
            className="absolute inset-0 bg-white rounded-lg shadow-sm ring-1 ring-black/5 -z-10"
            transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }} />}
          {label}
        </button>
      );
    }
    if (tabStyle === 'neon-glow') {
      return (
        <button key={idx} role="tab" aria-selected={isActive} data-tab-active={isActive ? 'true' : undefined} onClick={() => setActiveIdx(idx)}
          className={`shrink-0 px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-bold rounded-full transition-all whitespace-nowrap border
            ${isActive
              ? 'text-white border-orange-400 bg-gradient-to-r from-orange-500 to-amber-500 shadow-[0_0_16px_rgba(249,115,22,0.55)]'
              : 'text-slate-300 border-white/10 bg-white/[0.04] hover:border-white/30 hover:text-white'}`}>
          {label}
        </button>
      );
    }
    // glass-pills (default)
    return (
      <button key={idx} role="tab" aria-selected={isActive} data-tab-active={isActive ? 'true' : undefined} onClick={() => setActiveIdx(idx)}
        className={`relative shrink-0 px-3.5 py-1.5 sm:px-4 sm:py-2 text-xs sm:text-sm font-bold rounded-full transition-all z-10 whitespace-nowrap
          ${isActive ? 'text-white' : 'text-slate-600 hover:text-slate-900'}`}>
        {isActive && <motion.div layoutId={`tgpActive-${display.id}`}
          className="absolute inset-0 bg-gradient-to-r from-orange-500 to-red-500 rounded-full shadow-[0_3px_12px_rgba(249,115,22,0.4)] -z-10"
          transition={{ type: 'spring', bounce: 0.25, duration: 0.4 }} />}
        {label}
      </button>
    );
  };

  const tabStripSurface =
    tabStyle === 'modern-underline' ? 'border-b border-slate-200' :
    tabStyle === 'segmented'        ? 'p-1 bg-slate-100 rounded-xl sm:w-fit' :
    tabStyle === 'neon-glow'        ? 'p-1 bg-slate-900 rounded-full border border-slate-800 shadow-md sm:w-fit' :
                                      'p-1 bg-slate-50/90 rounded-full border border-slate-200/70 sm:w-fit';
  const tabStripTrack =
    tabStyle === 'modern-underline' ? 'gap-0.5' :
    tabStyle === 'segmented'        ? 'gap-0.5' :
                                      'gap-1 sm:gap-1.5';
  const tabFadeTone =
    tabStyle === 'neon-glow' ? 'dark' :
    tabStyle === 'segmented' ? 'slate' : 'white';

  const useMobileSlider = isMobile && mobileConfig.mode === 'slider' && tabItems.length > 1;

  return (
    <>
      <section ref={sectionRef} className="w-full" aria-label={display.name}>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div className="w-1 h-5 rounded-full bg-gradient-to-b from-orange-500 to-red-600" />
            <h2 className="text-base font-black text-slate-900 tracking-tight">{display.name}</h2>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            {currentItems.length} / {tabItems.length} photos
          </span>
        </div>

        {/* Tabs bar — single-line horizontal scroll with edge swipe indicators */}
        <ScrollableTabStrip
          activeKey={activeIdx}
          ariaLabel={`${display.name} albums`}
          desktopAlign="start"
          fadeTone={tabFadeTone}
          className="mb-3 sm:mb-4"
          surfaceClassName={tabStripSurface}
          trackClassName={tabStripTrack}
        >
          {tabs.map((tab, idx) => renderTab(tab.label, idx))}
        </ScrollableTabStrip>

        {/* Compact uniform photo grid or mobile swipe carousel */}
        <AnimatePresence mode="wait">
          {useMobileSlider ? (
            <motion.div
              key={`slider-${activeIdx}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            >
              <MobileSwipeCarousel columns={mobileConfig.columns} gapClass="gap-1.5" ariaLabel={display.name}>
                {tabItems.map((item, i) => (
                  <div
                    key={`${activeIdx}-${item.id}-${i}`}
                    className={`relative ${tabsAspectClass} overflow-hidden rounded-lg bg-slate-100 group cursor-pointer`}
                    onClick={() => setLightboxIdx(i)}
                  >
                    <img
                      src={item.thumbnailUrl || item.url}
                      alt={item.altOverride || item.caption || ''}
                      loading={i < 4 ? 'eager' : 'lazy'}
                      className={`w-full h-full ${tabsFitMode === 'contain' ? 'object-contain p-0.5' : 'object-cover'}`}
                      onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0'; }}
                    />
                  </div>
                ))}
              </MobileSwipeCarousel>
            </motion.div>
          ) : (
          <motion.div
            key={activeIdx}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          >
            <PhotoCollageGrid
              items={currentItems}
              layout={photoLayout}
              cardFrame={cardFrame}
              columns={photosPerRow}
              mobileColumns={mobileConfig.columns}
              aspect={tabsAspect}
              fitMode={tabsFitMode}
              focalPoints={display.behavior?.focalPoints as Record<string, { x: number; y: number; scale?: number }> | undefined}
              focalPointsByUrl={display.behavior?.focalPointsByUrl as Record<string, string> | undefined}
              onSelect={idx => setLightboxIdx(idx)}
              keyPrefix={`tab-${activeIdx}`}
            />
          </motion.div>
          )}
        </AnimatePresence>
        {!useMobileSlider && hasMoreItems && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => setVisibleCount(count => Math.min(count + 12, tabItems.length))}
              className="rounded-full bg-slate-900 px-5 py-2 text-xs font-bold text-white transition-colors hover:bg-slate-700"
            >
              Load more · {tabItems.length - visibleCount} left
            </button>
          </div>
        )}
      </section>

      <AnimatePresence>
        {lightboxIdx !== null && (
          <Lightbox items={currentItems} index={lightboxIdx} onClose={() => setLightboxIdx(null)} />
        )}
      </AnimatePresence>
    </>
  );
};

// ─────────────────────────────────────────────
// GRID DISPLAY — compact multi-col with load more
// ─────────────────────────────────────────────
const GridDisplay: React.FC<{ display: GalleryDisplayRecord; sources: Source[] }> = ({ display, sources }) => {
  const isMobile = useIsMobileViewport();
  const layout = String(display.behavior?.layout || 'bento');
  const cardFrame = String(display.behavior?.cardFrame || 'clean');
  const columns = Number(display.behavior?.columns) || 4;
  const maxItems = Math.min(60, Math.max(4, Number(display.behavior?.maxItems) || 12));
  const aspect = String(display.behavior?.aspect || 'square');
  const fitMode = display.behavior?.fitMode === 'contain' || aspect === 'auto' ? 'contain' : 'cover';
  const mobileConfig = normalizeMobileLayout(
    (display.behavior?.mobile as Record<string, unknown> | undefined) ?? display.behavior,
    { mode: 'grid', columns: 2, rows: 3 },
    [2, 3, 4],
  );
  const initialItemBudget = Math.min(maxItems, 12);
  const effectiveItemBudget = isMobile
    ? mobileItemBudget(mobileConfig.columns, mobileConfig.rows, maxItems)
    : initialItemBudget;
  const [visibleCount, setVisibleCount] = useState(effectiveItemBudget);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const allItems = useMemo(() => sources.flatMap(s => s.items).filter(i => i.url), [sources]);

  useEffect(() => {
    setVisibleCount(effectiveItemBudget);
  }, [display.id, effectiveItemBudget]);

  if (!allItems.length) return null;

  const aspectClass = cardAspectClass(aspect, 'aspect-square');

  const eligibleItems = allItems.slice(0, maxItems);
  const useMobileSlider = isMobile && mobileConfig.mode === 'slider' && eligibleItems.length > 1;
  const displayedItems = eligibleItems.slice(0, visibleCount);
  const hasMore = !useMobileSlider && eligibleItems.length > visibleCount;

  return (
    <>
      <section className="w-full" aria-label={display.name}>
        {/* Header */}
        <div className="flex items-center justify-between mb-2.5 px-0.5">
          <div className="flex items-center gap-2">
            <div className="w-1 h-4 rounded-full bg-gradient-to-b from-purple-500 to-indigo-600" />
            <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">{display.name}</h2>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{allItems.length} photos</span>
        </div>

        {/* Mobile Swipe Slider Mode or Shared Collage Grid Engine */}
        {useMobileSlider ? (
          <MobileSwipeCarousel columns={mobileConfig.columns} gapClass="gap-2" ariaLabel={display.name}>
            {eligibleItems.map((item, i) => (
              <div
                key={`${item.id}-${i}`}
                className={`relative ${aspectClass} overflow-hidden rounded-xl bg-slate-100 group cursor-pointer`}
                onClick={() => setLightboxIdx(i)}
              >
                <img
                  src={item.thumbnailUrl || item.url}
                  alt={item.altOverride || item.caption || ''}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  className={`w-full h-full ${fitMode === 'contain' ? 'object-contain p-0.5' : 'object-cover'} transition-transform duration-500 group-hover:scale-105`}
                  onError={(e) => { (e.target as HTMLImageElement).style.opacity = '0'; }}
                />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors duration-250" />
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-250">
                  <ZoomIn size={14} className="text-white drop-shadow-md" />
                </div>
              </div>
            ))}
          </MobileSwipeCarousel>
        ) : (
          <PhotoCollageGrid
            items={displayedItems}
            layout={layout}
            cardFrame={cardFrame}
            columns={columns}
            mobileColumns={mobileConfig.columns}
            aspect={aspect}
            fitMode={fitMode}
            focalPoints={display.behavior?.focalPoints as Record<string, { x: number; y: number; scale?: number }> | undefined}
            focalPointsByUrl={display.behavior?.focalPointsByUrl as Record<string, string> | undefined}
            onSelect={idx => setLightboxIdx(idx)}
            keyPrefix={`grid-${display.id}`}
          />
        )}

        {/* Load more */}
        {hasMore && (
          <div className="mt-4 flex justify-center">
            <button
              onClick={() => setVisibleCount(p => Math.min(p + 12, eligibleItems.length))}
              className="px-6 py-2 rounded-full bg-slate-900 text-white text-xs font-bold shadow-md hover:bg-slate-700 transition-all duration-200 flex items-center gap-1.5"
            >
              <Images size={12} />
              Load more · {allItems.length - visibleCount} left
            </button>
          </div>
        )}
      </section>

      <AnimatePresence>
        {lightboxIdx !== null && (
          <Lightbox items={eligibleItems} index={lightboxIdx} onClose={() => setLightboxIdx(null)} />
        )}
      </AnimatePresence>
    </>
  );
};

// ─────────────────────────────────────────────
// DATA LOADER HOOK — Cache-first
// ─────────────────────────────────────────────
function useDisplaySources(kind: DisplayKind, suppliedDisplay: GalleryDisplayRecord | null | undefined) {
  const [display, setDisplay] = useState<GalleryDisplayRecord | null>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [loading, setLoading] = useState(true);
  const mountedRef = useRef(true);

  const fetchSources = useCallback(async (d: GalleryDisplayRecord, forceHydrateMedia = false): Promise<Source[]> => {
    const result: Source[] = [];
    const labelMap = (d.behavior?.sourceLabels as Record<string, string> | undefined) || {};
    const directSourceLabel = typeof d.behavior?.directSourceLabel === 'string' && d.behavior.directSourceLabel.trim()
      ? d.behavior.directSourceLabel.trim()
      : d.kind === 'video_gallery' ? 'Featured Videos' : 'Featured gallery';
    const manifest = d.behavior?.resolvedSources as ResolvedDisplaySource[] | undefined;
    if (Array.isArray(manifest)) {
      const needsVariantHydration = forceHydrateMedia
        || Number(d.behavior?.manifestVersion || 1) < 2
        || manifest.some(source => source.items.some(item => item.fileId && (!item.cardUrl || !item.cardUrl.includes('?v='))));
      const fileIds = needsVariantHydration
        ? Array.from(new Set(manifest.flatMap(source => source.items.flatMap(item => item.fileId ? [item.fileId] : []))))
        : [];
      const files = fileIds.length ? await mediaRepository.getFilesByIds(fileIds) : [];
      const filesById = new Map(files.map(file => [file.id, file]));
      return manifest.map(source => ({
        albumId: source.albumId,
        label: source.label,
        items: source.items.map(item => {
          const file = item.fileId ? filesById.get(item.fileId) || null : null;
          const urls = file ? displayMediaUrls(file) : null;
          return {
            ...item,
            url: urls?.cardUrl || item.cardUrl || item.url,
            thumbnailUrl: urls?.thumbnailUrl || item.thumbnailUrl,
            displayUrl: urls?.displayUrl || item.displayUrl,
            externalUrl: item.fileId ? undefined : item.url,
            file,
            createdAt: undefined,
          };
        }),
      }));
    }

    if (d.sourceAlbumIds?.length) {
      const albumResults = await Promise.all(
        d.sourceAlbumIds.map(async (albumId) => {
          const items = await publicGalleryService.listAlbumItems(albumId, 40);
          return {
            albumId,
            label: labelMap[albumId] || `Collection ${d.sourceAlbumIds.indexOf(albumId) + 1}`,
            items,
          };
        })
      );
      result.push(...albumResults);
    }

    if (d.sourceFileIds?.length) {
      const files = await mediaRepository.getFilesByIds(d.sourceFileIds);
      const filesById = new Map(files.map(file => [file.id, file]));
      const items: PublicAlbumItem[] = d.sourceFileIds.flatMap((fileId, index): PublicAlbumItem[] => {
          const file = filesById.get(fileId);
          if (!file) return [];
          const urls = displayMediaUrls(file);
          return [{
            id: `direct-${file.id}`,
            fileId: file.id,
            file,
            url: urls.cardUrl,
            thumbnailUrl: urls.thumbnailUrl,
            displayUrl: urls.displayUrl,
            position: index,
            caption: '',
            altOverride: file.alt || '',
            createdAt: undefined,
          }];
        });
      if (items.length) {
        result.push({ albumId: 'direct', label: directSourceLabel, items });
      }
    }

    const externalUrls = Array.isArray(d.behavior?.externalUrls) ? d.behavior.externalUrls.map(String).filter(url => /^https?:\/\//i.test(url)) : [];
    if (externalUrls.length) {
      const items: PublicAlbumItem[] = externalUrls.map((url, index) => ({
        id: `external-${index}`,
        fileId: null,
        externalUrl: url,
        file: null,
        url,
        position: index,
        caption: '',
        altOverride: '',
        createdAt: undefined,
      }));
      const direct = result.find(source => source.albumId === 'direct');
      if (direct) {
        direct.items.push(...items);
      } else {
        result.push({ albumId: 'direct', label: directSourceLabel, items });
      }
    }

    return result;
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    setLoading(true);

    const resolveTarget = async (target: GalleryDisplayRecord | null, forceHydrateMedia = false) => {
      if (!mountedRef.current) return;
      setDisplay(target);

      if (!target) {
        setSources([]);
        setLoading(false);
        return;
      }

      const cached = readSourceCache(target.id);
      if (cached.length && mountedRef.current) {
        setSources(cached);
        setLoading(false);
      }

      try {
        const fresh = await fetchSources(target, forceHydrateMedia);
        if (!mountedRef.current) return;
        setSources(fresh);
        writeSourceCache(target.id, fresh);
      } catch (err) {
        console.error(`[GalleryDisplayRenderer] Failed to load ${kind}:`, err);
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    };

    const run = async () => {
      let target: GalleryDisplayRecord | null = null;

      if (suppliedDisplay !== undefined) {
        target = suppliedDisplay;
      } else {
        const all = await galleryRepository.listActiveDisplays();
        target = all.find(d => d.kind === kind && d.status === 'active') ?? null;
      }

      await resolveTarget(target, false);
    };

    let unsubscribe: (() => void) | undefined;
    if (suppliedDisplay === undefined) {
      unsubscribe = galleryRepository.subscribeActiveDisplays(
        all => { void resolveTarget(all.find(d => d.kind === kind && d.status === 'active') ?? null, true); },
        err => console.error(`[GalleryDisplayRenderer] Failed to subscribe ${kind}:`, err),
      );
    } else {
      void run();
      unsubscribe = syncClient.subscribeScope(['public_media'], () => resolveTarget(suppliedDisplay, true));
    }

    return () => { mountedRef.current = false; unsubscribe?.(); };
  }, [kind, suppliedDisplay, fetchSources]);

  return { display, sources, loading };
}

// ─────────────────────────────────────────────
// VIDEO GALLERY DISPLAY — 4 Modern Design Styles
// ─────────────────────────────────────────────
const YouTubeMark = ({ className = 'h-6 w-8' }: { className?: string }) => (
  <svg viewBox="0 0 90 64" aria-hidden="true" className={className}>
    <path fill="currentColor" d="M88.1 10.1a11.2 11.2 0 0 0-7.9-7.9C73.2.4 45 .4 45 .4S16.8.4 9.8 2.2a11.2 11.2 0 0 0-7.9 7.9C0 17.2 0 32 0 32s0 14.8 1.9 21.9a11.2 11.2 0 0 0 7.9 7.9C16.8 63.6 45 63.6 45 63.6s28.2 0 35.2-1.8a11.2 11.2 0 0 0 7.9-7.9C90 46.8 90 32 90 32s0-14.8-1.9-21.9Z" />
    <path fill="#fff" d="M36 45.5v-27L59.4 32 36 45.5Z" />
  </svg>
);

const getYoutubeId = (url: string): string | null => {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') return parsed.pathname.split('/').filter(Boolean)[0]?.slice(0, 11) || null;
    if (host.endsWith('youtube.com')) {
      const watchId = parsed.searchParams.get('v');
      if (watchId?.length === 11) return watchId;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const marker = parts.findIndex(part => ['embed', 'shorts', 'live', 'v'].includes(part));
      if (marker >= 0 && parts[marker + 1]?.length === 11) return parts[marker + 1];
    }
  } catch {
    const match = url.match(/(?:youtu\.be\/|embed\/|shorts\/|live\/|watch\?v=|&v=)([^#&?/]{11})/i);
    return match?.[1] || null;
  }
  return null;
};

const getEmbedUrl = (url: string): string => {
  if (!url) return '';
  if (url.includes('embed/')) return url;
  const ytId = getYoutubeId(url);
  if (ytId) return `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1`;
  if (/facebook\.com|fb\.watch/i.test(url)) {
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&autoplay=true&t=0`;
  }
  return url;
};

const getVideoThumbnail = (url: string): string => {
  const ytId = getYoutubeId(url);
  if (ytId) {
    return `https://img.youtube.com/vi/${ytId}/mqdefault.jpg`;
  }
  if (/facebook\.com|fb\.watch/i.test(url)) {
    return '/images/prio-bangla-logo-cutout.png';
  }
  return '/images/prio-bangla-logo-cutout.png';
};

const getSocialReelThumbnail = (url: string, raw?: string): string => {
  const ytId = getYoutubeId(url);
  if (ytId) {
    if (raw && !raw.includes('hqdefault.jpg') && !raw.includes('sddefault.jpg')) {
      return raw;
    }
    return `https://i.ytimg.com/vi/${ytId}/maxresdefault.jpg`;
  }
  return raw || getVideoThumbnail(url);
};

const getSocialPlatform = (url: string) => {
  if (/youtu\.be|youtube\.com/i.test(url)) return 'YouTube';
  if (/facebook\.com|fb\.watch/i.test(url)) return 'Facebook';
  if (/instagram\.com/i.test(url)) return 'Instagram';
  if (/tiktok\.com/i.test(url)) return 'TikTok';
  return 'Video';
};

const resolveSocialPlatform = (url: string, theme: string) => {
  if (theme === 'youtube') return 'YouTube';
  if (theme === 'facebook') return 'Facebook';
  return getSocialPlatform(url);
};

const getPlatformVisual = (platform: string) => {
  if (platform === 'Facebook') {
    return {
      accent: '#1877f2',
      ring: 'ring-blue-100',
      focus: 'focus:ring-blue-200',
      label: 'Facebook',
      icon: <Facebook size={20} className="text-white" fill="currentColor" />,
      buttonClass: 'bg-[#1877f2] text-white',
    };
  }
  if (platform === 'YouTube') {
    return {
      accent: '#ff0000',
      ring: 'ring-red-100',
      focus: 'focus:ring-red-200',
      label: 'YouTube',
      icon: <YouTubeMark className="h-5 w-8 text-[#ff0000]" />,
      buttonClass: 'bg-white/95 text-[#ff0000] group-hover:bg-white',
    };
  }
  return {
    accent: '#f97316',
    ring: 'ring-orange-100',
    focus: 'focus:ring-orange-200',
    label: platform || 'Video',
    icon: <Play size={16} className="ml-0.5 text-white" fill="currentColor" />,
    buttonClass: 'bg-orange-500 text-white',
  };
};

type SocialVideoMeta = { title?: string; authorName?: string; thumbnailUrl?: string };

type SocialSlideAnimation = 'cinematic-slide' | 'soft-fade-lift' | 'depth-zoom' | 'cascade-flow' | 'glass-swipe';

const SOCIAL_SLIDE_ANIMATIONS: SocialSlideAnimation[] = [
  'cinematic-slide',
  'soft-fade-lift',
  'depth-zoom',
  'cascade-flow',
  'glass-swipe',
];

const ModernPlaylistView: React.FC<{ 
  items: PublicAlbumItem[]; 
  activeVideo: string | null; 
  setActiveVideo: (url: string | null) => void;
  defaultVideoUrl: string;
  aspectClass?: string;
}> = ({ items, activeVideo, setActiveVideo, defaultVideoUrl, aspectClass = 'aspect-video' }) => {
  const [selectedUrl, setSelectedUrl] = useState(defaultVideoUrl);
  const [playerActivated, setPlayerActivated] = useState(false);

  useEffect(() => {
    setSelectedUrl(defaultVideoUrl);
    setPlayerActivated(false);
    setActiveVideo(null);
  }, [defaultVideoUrl, setActiveVideo]);

  const activeIndex = items.findIndex(item => (item.url || item.externalUrl) === selectedUrl);
  const activeItem = items[activeIndex] || items[0];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px] bg-slate-50/50 p-4 sm:p-6 rounded-[2rem] border border-slate-100 shadow-sm text-left">
      {/* Featured Video Frame */}
      <div className="flex flex-col">
        <div className={`relative ${aspectClass} w-full rounded-2xl overflow-hidden shadow-lg border border-slate-200/50 bg-black`}>
          {playerActivated ? (
            <iframe
              src={getEmbedUrl(selectedUrl)}
              className="h-full w-full border-0"
              allow="encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              onClick={() => { setPlayerActivated(true); setActiveVideo(selectedUrl); }}
              className="group absolute inset-0 grid place-items-center bg-slate-900"
              aria-label="Play selected video"
            >
              <img src={getVideoThumbnail(selectedUrl)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-80 transition-transform duration-500 group-hover:scale-105" />
              <span className="relative grid h-14 w-14 place-items-center rounded-full bg-white/95 text-orange-600 shadow-xl transition-transform group-hover:scale-110">
                <Play size={22} className="ml-0.5 fill-current" />
              </span>
            </button>
          )}
        </div>
        <div className="mt-4 px-2">
          <h3 className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight leading-tight">
            {activeItem?.caption || `Featured Video #${(activeIndex !== -1 ? activeIndex : 0) + 1}`}
          </h3>
          <p className="text-slate-500 text-xs sm:text-sm mt-1.5 font-light leading-relaxed">
            {activeItem?.altOverride || "Explore this special community highlight and learn more about Prio Bangla's programs and cultural events."}
          </p>
        </div>
      </div>

      {/* Scrolling Playlist Queue */}
      <div className="flex flex-col max-h-[460px] overflow-y-auto custom-scrollbar border border-slate-200/50 rounded-2xl bg-white p-3 space-y-2">
        <div className="px-2 py-1.5 border-b border-slate-100 mb-2">
          <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Playlist Queue ({items.length} videos)</span>
        </div>
        {items.map((item, idx) => {
          const itemUrl = item.url || item.externalUrl || '';
          const isActive = itemUrl === selectedUrl;
          const thumb = getVideoThumbnail(itemUrl);
          return (
            <button
              key={item.id || idx}
              onClick={() => { setSelectedUrl(itemUrl); setPlayerActivated(false); setActiveVideo(null); }}
              className={`w-full flex gap-3 p-2 rounded-xl text-left transition-all ${
                isActive 
                  ? 'bg-orange-50 border border-orange-100' 
                  : 'hover:bg-slate-50 border border-transparent'
              }`}
            >
              <div className="relative w-24 aspect-video shrink-0 rounded-lg overflow-hidden border border-slate-200/50 shadow-sm bg-slate-100">
                <img src={thumb} alt={item.caption} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/10 flex items-center justify-center">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center shadow-md ${isActive ? 'bg-orange-500 text-white' : 'bg-white/90 text-slate-800'}`}>
                    <Play size={10} className="fill-current text-current ml-0.5" />
                  </div>
                </div>
              </div>
              <div className="flex-1 min-w-0 pr-1 flex flex-col justify-center">
                <h4 className={`text-xs font-bold truncate ${isActive ? 'text-orange-600' : 'text-slate-800'}`}>
                  {item.caption || `Event Video Clip #${idx + 1}`}
                </h4>
                <p className="text-[10px] text-slate-400 mt-1 line-clamp-1">{item.altOverride || 'Recent Release'}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

const CinematicGridView: React.FC<{
  items: PublicAlbumItem[];
  mobileLayout?: MobileLayoutConfig;
  setActiveVideo: (url: string | null) => void;
  aspectClass?: string;
}> = ({ items, mobileLayout, setActiveVideo, aspectClass = 'aspect-video' }) => {
  const isMobile = useIsMobileViewport();
  const mobile = normalizeMobileLayout(mobileLayout, { mode: 'slider', columns: 2, rows: 1 }, [1, 2]);
  const useMobileSlider = isMobile && mobile.mode === 'slider' && items.length > 1;
  const visibleItems = isMobile && !useMobileSlider
    ? items.slice(0, mobileItemBudget(mobile.columns, mobile.rows, items.length))
    : items;

  const renderCard = (item: PublicAlbumItem, idx: number) => {
        const itemUrl = item.url || item.externalUrl || '';
        const thumb = getVideoThumbnail(itemUrl);
        return (
          <article 
            key={item.id || idx}
            onClick={() => setActiveVideo(itemUrl)}
            className="group cursor-pointer bg-white rounded-2xl sm:rounded-3xl border border-slate-200/60 p-2 sm:p-3 shadow-[0_10px_30px_rgba(0,0,0,0.03)] hover:shadow-[0_20px_50px_rgba(0,0,0,0.1)] hover:-translate-y-1.5 transition-all duration-500 overflow-hidden flex flex-col h-full text-left"
          >
            <div className={`relative ${aspectClass} w-full rounded-xl sm:rounded-2xl overflow-hidden shadow-inner bg-slate-100`}>
              <img src={thumb} alt={item.caption} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
              <div className="absolute inset-0 bg-black/10 group-hover:bg-black/35 transition-colors duration-300 flex items-center justify-center">
                <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-full bg-orange-500/90 text-white flex items-center justify-center shadow-2xl transform transition-all duration-300 group-hover:scale-110 group-hover:bg-orange-600">
                  <Play size={15} className="fill-current ml-0.5 text-white" />
                </div>
              </div>
            </div>
            <div className="mt-2.5 sm:mt-4 px-0.5 sm:px-1 flex-1 flex flex-col justify-between">
              <div>
                <h3 className="text-xs sm:text-sm font-bold text-slate-800 line-clamp-2 group-hover:text-orange-600 transition-colors leading-snug">
                  {item.caption || `Video Highlight #${idx + 1}`}
                </h3>
                <p className="hidden sm:line-clamp-2 text-[11px] text-slate-400 mt-1.5 font-normal leading-relaxed">{item.altOverride || 'Click to play this community highlight in high-quality theater mode.'}</p>
              </div>
              <div className="border-t border-slate-100 mt-2.5 sm:mt-4 pt-2 sm:pt-3 flex items-center justify-between text-[9px] sm:text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                <span>Play</span>
                <Maximize2 size={11} className="text-slate-300" />
              </div>
            </div>
          </article>
        );
  };

  if (useMobileSlider) {
    return (
      <MobileSwipeCarousel columns={mobile.columns} gapClass="gap-2.5" ariaLabel="Videos">
        {items.map((item, idx) => renderCard(item, idx))}
      </MobileSwipeCarousel>
    );
  }

  return (
    <div className={`grid ${mobileGridColsClass(mobile.columns)} sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-6`}>
      {visibleItems.map((item, idx) => renderCard(item, idx))}
    </div>
  );
};

const HorizontalReelView: React.FC<{
  items: PublicAlbumItem[];
  setActiveVideo: (url: string | null) => void;
  aspectClass?: string;
}> = ({ items, setActiveVideo, aspectClass = 'aspect-video' }) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: -1 | 1) => {
    if (containerRef.current) {
      containerRef.current.scrollBy({ left: direction * 320, behavior: 'smooth' });
    }
  };

  return (
    <div className="relative group px-1">
      {/* Scroll buttons */}
      <button 
        onClick={() => scroll(-1)}
        className="absolute -left-2 top-1/2 -translate-y-1/2 z-20 bg-white/95 hover:bg-white text-slate-800 p-3 rounded-full shadow-lg transition-all hover:scale-110 border border-slate-200/60 opacity-0 group-hover:opacity-100 duration-300 pointer-events-auto"
      >
        <ChevronLeft size={20} />
      </button>
      <button 
        onClick={() => scroll(1)}
        className="absolute -right-2 top-1/2 -translate-y-1/2 z-20 bg-white/95 hover:bg-white text-slate-800 p-3 rounded-full shadow-lg transition-all hover:scale-110 border border-slate-200/60 opacity-0 group-hover:opacity-100 duration-300 pointer-events-auto"
      >
        <ChevronRight size={20} />
      </button>

      {/* Horizontal scrolling strip */}
      <div 
        ref={containerRef}
        className="flex gap-6 overflow-x-auto no-scrollbar py-4 px-2"
        style={{ scrollSnapType: 'x mandatory' }}
      >
        {items.map((item, idx) => {
          const itemUrl = item.url || item.externalUrl || '';
          const thumb = getVideoThumbnail(itemUrl);
          return (
            <div 
              key={item.id || idx}
              onClick={() => setActiveVideo(itemUrl)}
              className="w-[280px] shrink-0 scroll-snap-align-start group cursor-pointer bg-white rounded-3xl border border-slate-200/60 p-3 shadow-md hover:shadow-xl transition-all duration-500 text-left"
            >
              <div className={`relative ${aspectClass} w-full rounded-2xl overflow-hidden shadow-inner bg-slate-100`}>
                <img src={thumb} alt={item.caption} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-black/10 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-orange-500/90 text-white flex items-center justify-center shadow-lg transform transition-transform duration-300 group-hover:scale-110">
                    <Play size={15} className="fill-current ml-0.5 text-white" />
                  </div>
                </div>
              </div>
              <div className="mt-3 text-left">
                <h4 className="text-xs font-bold text-slate-800 line-clamp-2 leading-snug group-hover:text-orange-600 transition-colors">
                  {item.caption || `Community Clip #${idx + 1}`}
                </h4>
                <p className="text-[10px] text-slate-400 mt-1 line-clamp-1">{item.altOverride || 'Horizontal Reel Feature'}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const BentoShowcaseView: React.FC<{
  items: PublicAlbumItem[];
  setActiveVideo: (url: string | null) => void;
}> = ({ items, setActiveVideo }) => {
  const getBentoClasses = (index: number) => {
    if (index === 0) return "md:col-span-2 md:row-span-2 aspect-[4/3] sm:aspect-auto";
    return "aspect-video md:aspect-auto";
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 auto-rows-[220px]">
      {items.slice(0, 5).map((item, idx) => {
        const itemUrl = item.url || item.externalUrl || '';
        const thumb = getVideoThumbnail(itemUrl);
        const isFeatured = idx === 0;
        return (
          <div 
            key={item.id || idx}
            onClick={() => setActiveVideo(itemUrl)}
            className={`relative group cursor-pointer rounded-3xl overflow-hidden shadow-md border border-slate-200/50 bg-slate-900 ${getBentoClasses(idx)}`}
          >
            <img 
              src={thumb} 
              alt={item.caption} 
              className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-105" 
            />
            {/* Dark overlay gradients */}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent group-hover:bg-slate-950/60 transition-colors duration-500" />
            
            {/* Play highlight */}
            <div className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/20 backdrop-blur-md border border-white/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <Play size={12} className="fill-current text-white ml-0.5" />
            </div>

            {/* Typography */}
            <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 text-left flex flex-col justify-end">
              {isFeatured && (
                <span className="w-fit px-2.5 py-0.5 bg-orange-600 text-white text-[9px] font-black uppercase tracking-widest rounded mb-2.5">
                  Featured
                </span>
              )}
              <h3 className={`font-bold text-white leading-tight ${isFeatured ? 'text-base sm:text-lg' : 'text-xs sm:text-sm'} line-clamp-2`}>
                {item.caption || `Video Showcase #${idx + 1}`}
              </h3>
              {isFeatured && (
                <p className="text-white/60 text-xs mt-2 line-clamp-2 font-light leading-relaxed">
                  {item.altOverride || 'Explore this community feature showcase presentation detailing important highlights.'}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

const CinemaStageView: React.FC<{
  items: PublicAlbumItem[];
  aspectClass?: string;
}> = ({ items, aspectClass = 'aspect-video' }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const activeItem = items[selectedIdx] || items[0];
  const activeUrl = activeItem?.url || activeItem?.externalUrl || '';
  if (!activeUrl) return null;

  return (
    <div className="stage-3d relative rounded-2xl sm:rounded-3xl bg-gradient-to-b from-slate-900 via-[#0b1120] to-slate-950 p-3 sm:p-5 text-white shadow-stage-3d ring-1 ring-orange-400/20">
      <div className={`relative ${aspectClass} w-full overflow-hidden rounded-xl sm:rounded-2xl bg-black ring-1 ring-white/15 shadow-2xl`}>
        {playing ? (
          <iframe
            key={activeUrl}
            src={getEmbedUrl(activeUrl)}
            className="h-full w-full border-0"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="group relative block h-full w-full text-left"
            aria-label={`Play ${activeItem?.caption || 'featured video'}`}
          >
            <img src={getVideoThumbnail(activeUrl)} alt={activeItem?.caption || ''} className="h-full w-full object-cover opacity-85 transition-transform duration-700 group-hover:scale-105" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-orange-600 text-white shadow-[0_0_32px_rgba(234,88,12,0.75)] transition-transform duration-300 group-hover:scale-110">
                <Play size={24} className="ml-1 fill-current" />
              </span>
            </div>
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-6">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/90 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-white">
                Now Playing • #{String(selectedIdx + 1).padStart(2, '0')}
              </span>
              <h3 className="mt-1.5 line-clamp-1 text-sm sm:text-xl font-black text-white">
                {activeItem?.caption || `Community Highlight #${selectedIdx + 1}`}
              </h3>
            </div>
          </button>
        )}
      </div>

      {/* Floating Glass Dock Playlist */}
      {items.length > 1 && (
        <div className="mt-3 sm:mt-4 flex gap-2.5 overflow-x-auto no-scrollbar pb-1 touch-pan-x">
          {items.map((item, idx) => {
            const url = item.url || item.externalUrl || '';
            const isActive = idx === selectedIdx;
            return (
              <button
                key={item.id || idx}
                type="button"
                onClick={() => { setSelectedIdx(idx); setPlaying(false); }}
                className={`group/dock flex w-44 sm:w-52 shrink-0 items-center gap-2.5 rounded-xl border p-1.5 text-left backdrop-blur-md transition-all ${
                  isActive
                    ? 'border-orange-400 bg-orange-500/20 ring-1 ring-orange-400/50'
                    : 'border-white/10 bg-white/[0.05] hover:border-white/25 hover:bg-white/[0.09]'
                }`}
              >
                <div className="relative aspect-video w-16 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                  <img src={getVideoThumbnail(url)} alt="" className="h-full w-full object-cover" loading="lazy" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                    <Play size={10} className="fill-current text-white" />
                  </span>
                </div>
                <span className={`line-clamp-2 text-[10.5px] font-bold leading-snug ${isActive ? 'text-orange-200' : 'text-slate-200'}`}>
                  {item.caption || `Video #${idx + 1}`}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const VideoCollageMosaicView: React.FC<{
  items: PublicAlbumItem[];
  setActiveVideo: (url: string | null) => void;
  aspectClass?: string;
}> = ({ items, setActiveVideo, aspectClass = 'aspect-video' }) => {
  const lead = items[0];
  const rest = items.slice(1, 5);
  if (!lead) return null;
  const leadUrl = lead.url || lead.externalUrl || '';

  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-12 items-stretch">
      <div
        onClick={() => setActiveVideo(leadUrl)}
        className="group relative aspect-video lg:col-span-6 lg:aspect-auto lg:min-h-[320px] cursor-pointer overflow-hidden rounded-2xl sm:rounded-3xl bg-slate-900 shadow-stage-3d ring-1 ring-slate-900/10"
      >
        <img src={getVideoThumbnail(leadUrl)} alt={lead.caption || ''} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-600 text-white shadow-xl transition-transform duration-300 group-hover:scale-110">
            <Play size={22} className="ml-1 fill-current" />
          </span>
        </div>
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 text-left">
          <span className="rounded-full bg-orange-500 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-white">Featured</span>
          <h3 className="mt-1.5 line-clamp-2 text-sm sm:text-lg font-black text-white">{lead.caption || 'Featured Video'}</h3>
        </div>
      </div>

      {rest.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:col-span-6">
          {rest.map((item, idx) => {
            const url = item.url || item.externalUrl || '';
            return (
              <div
                key={item.id || idx}
                onClick={() => setActiveVideo(url)}
                className={`group relative ${aspectClass} cursor-pointer overflow-hidden rounded-xl sm:rounded-2xl bg-slate-900 shadow-layered-card ring-1 ring-slate-200/70 transition-all duration-300 hover:-translate-y-1 hover:ring-orange-400`}
              >
                <img src={getVideoThumbnail(url)} alt={item.caption || ''} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-black/15 to-transparent" />
                <div className="absolute right-2 top-2 flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-white/90 text-orange-600 shadow backdrop-blur-md transition-transform group-hover:scale-110">
                  <Play size={12} className="ml-0.5 fill-current" />
                </div>
                <p className="absolute inset-x-2.5 bottom-2 line-clamp-1 text-left text-[10.5px] sm:text-xs font-bold text-white">
                  {item.caption || `Video #${idx + 2}`}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const VideoGalleryDisplay: React.FC<{ display: GalleryDisplayRecord; sources: Source[] }> = ({ display, sources }) => {
  const videoStyle = String(display.behavior?.videoStyle || 'modern-playlist');
  const videoAspectCls = videoAspectClass(String(display.behavior?.aspect || 'wide'));
  const maxItems = Number(display.behavior?.maxItems || 12);
  const autoplay = Boolean(display.behavior?.autoTabCycle);
  const interval = Number(display.behavior?.autoplayInterval || 6) * 1000;

  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const [isHovered, setIsHovered] = useState(false);
  const sectionRef = useRef<HTMLDivElement>(null);
  const autoplayActive = useDisplayAutoplay(display, sectionRef);

  // Tab auto-cycling
  useEffect(() => {
    if (!autoplay || sources.length < 2 || isHovered || activeVideo || !autoplayActive) return;
    const t = setInterval(() => {
      setActiveTabIdx(p => (p + 1) % sources.length);
    }, interval);
    return () => clearInterval(t);
  }, [activeVideo, autoplay, isHovered, sources.length, interval, autoplayActive]);

  if (!sources.length) return null;
  const activeSource = sources[activeTabIdx];
  if (!activeSource) return null;

  const items = (activeSource.items || []).slice(0, maxItems);
  if (!items.length) return null;

  const defaultVideoUrl = items[0]?.url || items[0]?.externalUrl || '';

  return (
    <div
      ref={sectionRef}
      className="font-sans py-12 px-4 max-w-7xl mx-auto"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4 px-2 border-l-4 border-orange-500 pl-4">
        <div className="text-left">
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{display.name}</h2>
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider mt-1 flex items-center gap-1.5"><Film size={14} className="text-orange-500" /> Watch our latest community releases</p>
        </div>

        {/* Tab categories switcher */}
        {sources.length > 1 && (
          <ScrollableTabStrip
            activeKey={activeTabIdx}
            ariaLabel={`${display.name} video categories`}
            desktopAlign="start"
            fadeTone="white"
            className="sm:w-auto sm:max-w-[60%]"
            surfaceClassName="rounded-full"
            trackClassName="gap-1.5 sm:gap-2 py-0.5"
          >
            {sources.map((src, idx) => {
              const isActive = idx === activeTabIdx;
              return (
                <button
                  key={src.albumId}
                  role="tab"
                  aria-selected={isActive}
                  data-tab-active={isActive ? 'true' : undefined}
                  onClick={() => setActiveTabIdx(idx)}
                  className={`shrink-0 px-3.5 py-1.5 sm:px-4.5 sm:py-2 text-xs font-bold rounded-full border transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white border-transparent shadow-md shadow-orange-100'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {src.label}
                </button>
              );
            })}
          </ScrollableTabStrip>
        )}
      </div>

      {/* Render selected style */}
      {videoStyle === 'modern-playlist' && (
        <ModernPlaylistView items={items} activeVideo={activeVideo} setActiveVideo={setActiveVideo} defaultVideoUrl={defaultVideoUrl} aspectClass={videoAspectCls} />
      )}
      {videoStyle === 'cinematic-grid' && (
        <CinematicGridView
          items={items}
          mobileLayout={normalizeMobileLayout((display.behavior?.mobile as Record<string, unknown> | undefined) ?? display.behavior, { mode: 'slider', columns: 2, rows: 1 }, [1, 2])}
          setActiveVideo={setActiveVideo}
          aspectClass={videoAspectCls}
        />
      )}
      {videoStyle === 'horizontal-reel' && (
        <HorizontalReelView items={items} setActiveVideo={setActiveVideo} aspectClass={videoAspectCls} />
      )}
      {videoStyle === 'bento-showcase' && (
        <BentoShowcaseView items={items} setActiveVideo={setActiveVideo} />
      )}
      {videoStyle === '3d-cinema-stage' && (
        <CinemaStageView items={items} aspectClass={videoAspectCls} />
      )}
      {videoStyle === 'video-collage-mosaic' && (
        <VideoCollageMosaicView items={items} setActiveVideo={setActiveVideo} aspectClass={videoAspectCls} />
      )}

      {/* Shared Video Player Modal Lightbox */}
      {activeVideo && (
        <div 
          className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setActiveVideo(null)}
        >
          <div 
            className="relative w-full max-w-4xl aspect-video rounded-3xl overflow-hidden border border-white/10 shadow-2xl bg-black"
            onClick={e => e.stopPropagation()}
          >
            <button 
              onClick={() => setActiveVideo(null)}
              className="absolute top-4 right-4 z-50 p-2.5 rounded-full bg-black/60 hover:bg-black text-white hover:scale-110 transition-all border border-white/10"
            >
              <X size={20} />
            </button>
            <iframe
              src={getEmbedUrl(activeVideo)}
              className="w-full h-full border-0"
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
};

const SocialMagicDisplay: React.FC<{ display: GalleryDisplayRecord }> = ({ display }) => {
  const isMobile = useIsMobileViewport();
  const links = (display.behavior?.links as any[]) || [];
  const maxItems = (display.behavior?.maxItems as number) || 4;
  const pcCols = (display.behavior?.pcCols as number) || 4;
  const mobileConfig = normalizeMobileLayout(
    (display.behavior?.mobile as Record<string, unknown> | undefined) ?? display.behavior,
    { mode: 'grid', columns: ((display.behavior?.mobCols as number) === 1 ? 1 : 2), rows: 1 },
    [1, 2],
  );
  const mobCols = mobileConfig.columns;
  const autoSlide = display.behavior?.autoSlide !== false;
  const slideInterval = Math.max(2, Number(display.behavior?.slideInterval) || 5) * 1000;
  const slideAnimationSetting = String(display.behavior?.slideAnimation || 'smart-animated');
  const platformTheme = String(display.behavior?.platformTheme || 'auto');
  const sectionStyle = String(display.behavior?.style || 'video-reels');
  const isFollowerStyle = sectionStyle === 'social-followers';
  const is3DStackStyle = sectionStyle === '3d-social-stack';
  const [playingUrl, setPlayingUrl] = useState<string>('');
  const [metadata] = useState<Record<string, SocialVideoMeta>>({});
  const [pageStart, setPageStart] = useState(0);
  const [itemsPerPage, setItemsPerPage] = useState(pcCols);
  const [animationStep, setAnimationStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isHovered, setIsHovered] = useState(false);
  
  const displayedLinks = links
    .filter((link, index, list) => link?.url && list.findIndex(item => item?.url === link.url) === index)
    .slice(0, maxItems);

  useEffect(() => {
    const updateColumns = () => {
      if (window.innerWidth < 768) {
        const mobPageCount = mobileConfig.rows === 0 ? Math.max(1, displayedLinks.length) : Math.max(1, mobCols * mobileConfig.rows);
        setItemsPerPage(mobPageCount);
      } else {
        setItemsPerPage(Math.max(1, pcCols));
      }
    };
    updateColumns();
    window.addEventListener('resize', updateColumns);
    return () => window.removeEventListener('resize', updateColumns);
  }, [mobCols, pcCols, mobileConfig.rows, displayedLinks.length]);

  useEffect(() => {
    setPageStart(0);
    setPlayingUrl('');
  }, [display.id, maxItems, pcCols, mobCols, displayedLinks.map(link => link.url).join('|')]);

  const canRotate = displayedLinks.length > itemsPerPage;
  const visibleLinks = canRotate
    ? Array.from({ length: itemsPerPage }, (_item, index) => displayedLinks[(pageStart + index) % displayedLinks.length])
    : displayedLinks;

  const move = useCallback((direction: 1 | -1) => {
    if (!displayedLinks.length) return;
    setPlayingUrl('');
    setDirection(direction);
    setAnimationStep(current => current + 1);
    setPageStart(current => {
      const step = Math.max(1, itemsPerPage);
      return (current + direction * step + displayedLinks.length) % displayedLinks.length;
    });
  }, [displayedLinks.length, itemsPerPage]);

  const sectionRef = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(false);
  const autoplayActive = useDisplayAutoplay(display, sectionRef);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(([e]) => setIsInView(e.isIntersecting), { threshold: 0.1 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!canRotate || !autoSlide || playingUrl || isHovered || !autoplayActive) return;
    const timer = window.setInterval(() => move(1), slideInterval);
    return () => window.clearInterval(timer);
  }, [autoSlide, canRotate, isHovered, move, playingUrl, slideInterval, autoplayActive]);


  const selectedAnimation: SocialSlideAnimation =
    slideAnimationSetting === 'smart-animated'
      ? SOCIAL_SLIDE_ANIMATIONS[animationStep % SOCIAL_SLIDE_ANIMATIONS.length]
      : SOCIAL_SLIDE_ANIMATIONS.includes(slideAnimationSetting as SocialSlideAnimation)
        ? (slideAnimationSetting as SocialSlideAnimation)
        : 'cinematic-slide';

  const transition = { duration: 0.9, ease: [0.16, 1, 0.3, 1] as const };
  const groupMotion = {
    'cinematic-slide': {
      initial: { opacity: 0, x: direction > 0 ? 90 : -90, filter: 'blur(2px)' },
      animate: { opacity: 1, x: 0, filter: 'blur(0px)' },
      exit: { opacity: 0, x: direction > 0 ? -90 : 90, filter: 'blur(2px)' },
    },
    'soft-fade-lift': {
      initial: { opacity: 0, y: 28, scale: 0.98 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, y: -18, scale: 0.98 },
    },
    'depth-zoom': {
      initial: { opacity: 0, scale: 0.9, rotateX: 5 },
      animate: { opacity: 1, scale: 1, rotateX: 0 },
      exit: { opacity: 0, scale: 1.06, rotateX: -4 },
    },
    'cascade-flow': {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
    },
    'glass-swipe': {
      initial: { opacity: 0, x: direction > 0 ? 36 : -36, skewX: direction > 0 ? -3 : 3 },
      animate: { opacity: 1, x: 0, skewX: 0 },
      exit: { opacity: 0, x: direction > 0 ? -36 : 36, skewX: direction > 0 ? 3 : -3 },
    },
  }[selectedAnimation];
  
  const useMobileSlider = isMobile && mobileConfig.mode === 'slider' && displayedLinks.length > 1;
  const renderFollowerCard = (link: any, index: number, isCarouselItem = false) => {
            const platform = resolveSocialPlatform(link.url || '', platformTheme);
            const platformVisual = getPlatformVisual(platform);
            const meta = metadata[link.url] || {};
            const ytId = getYoutubeId(link.url || '');
            const rawThumb = link.thumbnailUrl || meta.thumbnailUrl;
            const thumbnail = getSocialReelThumbnail(link.url || '', rawThumb);
            const originalIndex = displayedLinks.findIndex(item => item.url === link.url);
            const title = link.title || meta.title || `${platform} Channel ${originalIndex + 1 || index + 1}`;
            const channelName = link.channelName || meta.authorName || `Prio Bangla • ${platform}`;
            const isPlaying = playingUrl === link.url;
            const isVideoPlayable = Boolean(ytId || /facebook\.com\/.*(video|reel|watch)|fb\.watch/i.test(link.url || ''));
            const headerGrad =
              platform === 'Facebook' ? 'from-[#1877F2] via-[#1565d8] to-[#0f4bb5]' :
              platform === 'YouTube' ? 'from-[#e62117] via-[#cc0000] to-[#990000]' :
              platform === 'Instagram' ? 'from-[#f58529] via-[#dd2a7b] to-[#8134af]' :
              platform === 'TikTok' ? 'from-slate-900 via-slate-800 to-slate-950' :
              'from-orange-500 via-orange-600 to-amber-600';
            const ctaBg =
              platform === 'Facebook' ? 'bg-[#1877F2] hover:bg-[#1264d8] shadow-blue-500/25' :
              platform === 'YouTube' ? 'bg-[#e62117] hover:bg-[#c81912] shadow-red-500/25' :
              platform === 'Instagram' ? 'bg-gradient-to-r from-[#f58529] via-[#dd2a7b] to-[#8134af] hover:brightness-110 shadow-pink-500/25' :
              'bg-slate-900 hover:bg-orange-600 shadow-slate-900/20';

            return (
              <motion.article
                key={link.id || `${link.url}-${index}`}
                className="group flex h-full w-full max-w-[340px] flex-col overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200/85 bg-white text-left shadow-[0_14px_34px_-16px_rgba(15,23,42,0.18)] transition-all duration-300 hover:-translate-y-1.5 hover:border-orange-200 hover:shadow-[0_24px_48px_-16px_rgba(15,23,42,0.26)]"
                initial={!isCarouselItem && selectedAnimation === 'cascade-flow' ? { opacity: 0, y: 22, scale: 0.96 } : undefined}
                animate={!isCarouselItem && selectedAnimation === 'cascade-flow' ? { opacity: 1, y: 0, scale: 1 } : undefined}
                transition={!isCarouselItem && selectedAnimation === 'cascade-flow' ? { ...transition, delay: index * 0.08 } : undefined}
              >
                {/* Branded Cover Banner / Inline Player */}
                <div className={`relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-gradient-to-br ${headerGrad}`}>
                  {isPlaying ? (
                    <iframe
                      key={link.url}
                      src={getEmbedUrl(link.url)}
                      className="h-full w-full border-0"
                      allow="autoplay; encrypted-media; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  ) : (
                    <>
                      <img
                        src={thumbnail}
                        alt={title}
                        className="h-full w-full object-cover opacity-85 transition-transform duration-700 group-hover:scale-105"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (ytId && target.src.includes('maxresdefault.jpg')) {
                            target.src = `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`;
                          } else if (ytId && target.src.includes('mqdefault.jpg')) {
                            target.src = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
                          }
                        }}
                      />
                      <div className={`absolute inset-0 bg-gradient-to-t from-slate-950/65 via-transparent to-black/15`} />
                      <span className="absolute right-2.5 top-2.5 rounded-full bg-slate-950/70 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white backdrop-blur-md">
                        {platform}
                      </span>
                      {isVideoPlayable && (
                        <button
                          type="button"
                          aria-label={`Play ${title}`}
                          onClick={() => setPlayingUrl(link.url)}
                          className="absolute inset-0 flex items-center justify-center"
                        >
                          <span className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-full bg-white/95 text-slate-900 shadow-xl transition-transform duration-300 group-hover:scale-110">
                            <Play size={16} className="ml-0.5 fill-current text-orange-600" />
                          </span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Overlapping Platform Avatar & Profile Body */}
                <div className="relative flex flex-1 flex-col px-3 pb-3 pt-0 sm:px-4 sm:pb-4">
                  <div className="-mt-5 mb-2 flex items-end justify-between gap-2">
                    <span
                      className={`grid h-10 w-10 sm:h-11 sm:w-11 shrink-0 place-items-center rounded-2xl border-[3px] border-white shadow-md ${platformVisual.buttonClass}`}
                      title={platformVisual.label}
                    >
                      {platformVisual.icon}
                    </span>
                    {link.views && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] sm:text-[10px] font-extrabold text-slate-600">
                        {link.views}
                      </span>
                    )}
                  </div>

                  <h3 className="line-clamp-2 text-xs sm:text-sm font-black leading-snug text-slate-900 group-hover:text-orange-600 transition-colors">
                    {title}
                  </h3>
                  <p className="mt-0.5 truncate text-[10px] sm:text-[11px] font-semibold text-slate-500">
                    {channelName}
                  </p>

                  <div className="mt-auto pt-3 flex items-center gap-1.5">
                    {isVideoPlayable && !isPlaying && (
                      <button
                        type="button"
                        onClick={() => setPlayingUrl(link.url)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 sm:py-2 text-[10.5px] sm:text-xs font-extrabold text-slate-800 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-700"
                      >
                        <Play size={11} className="fill-current" />
                        <span>Watch</span>
                      </button>
                    )}
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl px-2.5 py-1.5 sm:py-2 text-[10.5px] sm:text-xs font-extrabold text-white shadow-md transition ${ctaBg}`}
                    >
                      <span className="truncate">{platform === 'YouTube' ? 'Subscribe' : 'Follow'}</span>
                      <ExternalLink size={11} className="shrink-0" />
                    </a>
                  </div>
                </div>
              </motion.article>
            );
  };

  const render3DSocialCard = (link: any, index: number, isCarouselItem = false) => {
            const platform = resolveSocialPlatform(link.url || '', platformTheme);
            const platformVisual = getPlatformVisual(platform);
            const meta = metadata[link.url] || {};
            const ytId = getYoutubeId(link.url || '');
            const rawThumb = link.thumbnailUrl || meta.thumbnailUrl;
            const thumbnail = getSocialReelThumbnail(link.url || '', rawThumb);
            const originalIndex = displayedLinks.findIndex(item => item.url === link.url);
            const title = link.title || meta.title || `${platform} Spotlight ${originalIndex + 1 || index + 1}`;
            const isPlaying = playingUrl === link.url;
            const plateTint =
              platform === 'Facebook' ? 'from-blue-300/80 to-indigo-200/80 ring-blue-300/50' :
              platform === 'YouTube' ? 'from-rose-300/80 to-orange-200/80 ring-rose-300/50' :
              'from-orange-300/80 to-amber-200/80 ring-orange-300/50';

            return (
              <motion.article
                key={link.id || `${link.url}-${index}`}
                className="group relative w-full max-w-[330px] pb-2 pr-2 text-left"
                initial={!isCarouselItem && selectedAnimation === 'cascade-flow' ? { opacity: 0, y: 22, scale: 0.96 } : undefined}
                animate={!isCarouselItem && selectedAnimation === 'cascade-flow' ? { opacity: 1, y: 0, scale: 1 } : undefined}
                transition={!isCarouselItem && selectedAnimation === 'cascade-flow' ? { ...transition, delay: index * 0.08 } : undefined}
              >
                <span aria-hidden="true" className={`pointer-events-none absolute inset-x-1.5 bottom-0 top-2 rounded-2xl sm:rounded-3xl bg-gradient-to-br ring-1 transition-transform duration-300 group-hover:translate-x-1 group-hover:translate-y-1 ${plateTint}`} />
                <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border-2 border-white bg-slate-950 shadow-[0_18px_38px_-14px_rgba(15,23,42,0.38)] transition-all duration-300 group-hover:-translate-y-1">
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-slate-950">
                    {isPlaying ? (
                      <iframe
                        key={link.url}
                        src={getEmbedUrl(link.url)}
                        className="h-full w-full border-0"
                        allow="autoplay; encrypted-media; picture-in-picture; web-share"
                        allowFullScreen
                      />
                    ) : (
                      <button type="button" onClick={() => setPlayingUrl(link.url)} className="block h-full w-full text-left focus:outline-none">
                        <img
                          src={thumbnail}
                          alt={title}
                          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
                        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full border border-white/25 bg-slate-950/60 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-white backdrop-blur-md">
                          {platform}
                        </div>
                        <div className="absolute inset-0 grid place-items-center">
                          <span className={`grid h-11 min-w-12 place-items-center rounded-2xl px-2.5 shadow-xl ring-1 ${platformVisual.ring} ${platformVisual.buttonClass} transition duration-300 group-hover:scale-110`}>
                            {platformVisual.icon}
                          </span>
                        </div>
                        <div className="absolute inset-x-0 bottom-0 p-3 sm:p-4">
                          <h3 className="line-clamp-2 text-xs sm:text-sm font-black leading-snug text-white drop-shadow">{title}</h3>
                          <span className="mt-1 inline-flex items-center gap-1 text-[9.5px] font-bold text-orange-300">Watch Highlight <ExternalLink size={10} /></span>
                        </div>
                      </button>
                    )}
                  </div>
                </div>
              </motion.article>
            );
  };

  const renderReelCard = (link: any, index: number, isCarouselItem = false) => {
            const platform = resolveSocialPlatform(link.url || '', platformTheme);
            const platformVisual = getPlatformVisual(platform);
            const meta = metadata[link.url] || {};
            const ytId = getYoutubeId(link.url || '');
            const rawThumb = link.thumbnailUrl || meta.thumbnailUrl;
            const thumbnail = getSocialReelThumbnail(link.url || '', rawThumb);
            const originalIndex = displayedLinks.findIndex(item => item.url === link.url);
            const title = link.title || meta.title || `${platform} video ${originalIndex + 1 || index + 1}`;
            const isPlaying = playingUrl === link.url;
            return (
            <motion.article
              key={link.id || `${link.url}-${index}`}
              className="group w-full max-w-[325px] text-left"
              initial={!isCarouselItem && selectedAnimation === 'cascade-flow' ? { opacity: 0, y: 22, scale: 0.96 } : undefined}
              animate={!isCarouselItem && selectedAnimation === 'cascade-flow' ? { opacity: 1, y: 0, scale: 1 } : undefined}
              transition={!isCarouselItem && selectedAnimation === 'cascade-flow' ? { ...transition, delay: index * 0.08 } : undefined}
            >
              <div className="overflow-hidden rounded-2xl sm:rounded-[22px] bg-slate-900 shadow-[0_18px_45px_-20px_rgba(15,23,42,0.5)] ring-1 ring-slate-900/10 transition-all duration-300 group-hover:-translate-y-1.5 group-hover:shadow-[0_28px_65px_-24px_rgba(15,23,42,0.6)]">
                <div className="relative aspect-[2/3] w-full overflow-hidden bg-slate-950">
                  {isPlaying ? (
                    <iframe
                      key={link.url}
                      src={getEmbedUrl(link.url)}
                      className="h-full w-full border-0"
                      allow="autoplay; encrypted-media; picture-in-picture; web-share"
                      allowFullScreen
                    />
                  ) : (
                    <button type="button" onClick={() => setPlayingUrl(link.url)} className={`block h-full w-full focus:outline-none focus:ring-4 ${platformVisual.focus}`}>
                      <img
                        src={thumbnail}
                        alt={title}
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const target = e.currentTarget;
                          if (ytId && target.src.includes('maxresdefault.jpg')) {
                            target.src = `https://i.ytimg.com/vi/${ytId}/mqdefault.jpg`;
                          } else if (ytId && target.src.includes('mqdefault.jpg')) {
                            target.src = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
                            target.style.transform = 'scale(1.35)';
                          }
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent transition group-hover:from-black/70" />
                      <div className="absolute inset-0 grid place-items-center opacity-95 transition group-hover:opacity-100">
                        <span
                          className={`grid h-10 min-w-12 sm:h-12 sm:min-w-14 place-items-center rounded-xl sm:rounded-2xl px-2 sm:px-2.5 shadow-[0_14px_32px_rgba(0,0,0,0.35)] ring-1 ${platformVisual.ring} ${platformVisual.buttonClass} transition duration-300 group-hover:scale-110`}
                          title={`${platformVisual.label} video`}
                        >
                          {platformVisual.icon}
                        </span>
                      </div>
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-2 sm:mt-3 rounded-xl sm:rounded-2xl bg-white p-2.5 sm:p-3.5 border border-slate-100 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.04] transition-all duration-300 group-hover:shadow-[0_14px_30px_-6px_rgba(15,23,42,0.14)] group-hover:border-orange-200/80 group-hover:-translate-y-0.5">
                <div className="flex items-start gap-2 sm:gap-2.5">
                  <span className="mt-0.5 flex h-4 w-4 sm:h-5 sm:w-5 shrink-0 items-center justify-center rounded-full bg-orange-50 text-orange-600 transition-colors group-hover:bg-orange-500 group-hover:text-white">
                    <Play size={9} className="ml-0.5 fill-current" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="line-clamp-2 text-[11.5px] sm:text-sm font-bold leading-snug text-slate-800 transition-colors group-hover:text-orange-600">
                      {title}
                    </h3>
                    <div className="mt-1 sm:mt-1.5 flex items-center gap-1.5 text-[9px] sm:text-[10px] font-semibold text-slate-400">
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-orange-500 animate-pulse" />
                      <span>{platform} Reel</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.article>
            );
  };

  return (
    <div ref={sectionRef} className="w-full py-4 sm:py-6">
      <div className="mb-5 sm:mb-8 text-center px-3">
        <h2 className="text-xl sm:text-3xl font-black text-slate-900">{display.name}</h2>
        <div className="mt-2 sm:mt-3 mx-auto h-1 w-16 sm:w-20 bg-orange-500 rounded-full"></div>
      </div>
      
      {displayedLinks.length === 0 ? (
        <div className="text-center text-slate-400 py-10 border-2 border-dashed border-slate-200 rounded-2xl">
          No items added to {display.name} yet.
        </div>
      ) : useMobileSlider ? (
        <div className="px-2">
          <MobileSwipeCarousel columns={mobCols} gapClass="gap-2.5" ariaLabel={display.name}>
            {displayedLinks.map((link, index) => isFollowerStyle ? renderFollowerCard(link, index, true) : is3DStackStyle ? render3DSocialCard(link, index, true) : renderReelCard(link, index, true))}
          </MobileSwipeCarousel>
        </div>
      ) : (
        <div
          className="relative"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          {canRotate && (
            <>
              <button
                type="button"
                onClick={() => move(-1)}
                className="absolute -left-1 sm:-left-2 top-1/2 z-20 grid h-8 w-8 sm:h-10 sm:w-10 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-lg transition hover:scale-105 hover:bg-white"
                aria-label="Previous videos"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => move(1)}
                className="absolute -right-1 sm:-right-2 top-1/2 z-20 grid h-8 w-8 sm:h-10 sm:w-10 -translate-y-1/2 place-items-center rounded-full border border-slate-200 bg-white/95 text-slate-800 shadow-lg transition hover:scale-105 hover:bg-white"
                aria-label="Next videos"
              >
                <ChevronRight size={18} />
              </button>
            </>
          )}
          <AnimatePresence initial={false} mode="wait">
          <motion.div
            key={`${pageStart}-${itemsPerPage}-${selectedAnimation}`}
            initial={groupMotion.initial}
            animate={groupMotion.animate}
            exit={groupMotion.exit}
            transition={transition}
            className="grid justify-center justify-items-center gap-x-2.5 gap-y-3.5 px-2 sm:gap-x-5 sm:gap-y-6 sm:px-7"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, isMobile ? mobCols : visibleLinks.length)}, minmax(0, 1fr))`, transformPerspective: 1000 }}
          >
          {visibleLinks.map((link, index) => isFollowerStyle ? renderFollowerCard(link, index, false) : is3DStackStyle ? render3DSocialCard(link, index, false) : renderReelCard(link, index, false))}
          </motion.div>
          </AnimatePresence>
          {canRotate && (
            <div className="mt-4 sm:mt-5 flex justify-center gap-1.5">
              {Array.from({ length: Math.ceil(displayedLinks.length / itemsPerPage) }, (_item, index) => {
                const isActive = Math.floor(pageStart / itemsPerPage) === index;
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => { setPlayingUrl(''); setPageStart((index * itemsPerPage) % displayedLinks.length); }}
                    className={`h-2 rounded-full transition-all ${isActive ? 'w-6 bg-orange-500' : 'w-2 bg-slate-300 hover:bg-slate-400'}`}
                    aria-label={`Show video group ${index + 1}`}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────
// MAIN EXPORT
// ─────────────────────────────────────────────
export const GalleryDisplayRenderer: React.FC<{
  kind: DisplayKind;
  display?: GalleryDisplayRecord | null;
  className?: string;
}> = ({ kind, display: suppliedDisplay, className = '' }) => {
  const { display, sources, loading } = useDisplaySources(kind, suppliedDisplay);

  if (loading && !sources.length && kind !== 'social_magic') {
    const h = kind === 'banner' ? 'h-40 md:h-52' : 'h-28';
    return (
      <div className={`w-full ${h} rounded-2xl bg-slate-100 animate-pulse ${className}`} aria-hidden="true" />
    );
  }

  if (kind === 'social_magic') {
    if (!display) return null;
    return <SocialMagicDisplay display={display} />;
  }

  if (!display || !sources.length) return null;

  return (
    <div className={`w-full ${className}`}>
      {kind === 'banner'        && <BannerDisplay display={display} sources={sources} />}
      {kind === 'tabs'          && <TabsDisplay display={display} sources={sources} />}
      {kind === 'grid'          && <GridDisplay display={display} sources={sources} />}
      {kind === 'video_gallery' && <VideoGalleryDisplay display={display} sources={sources} />}
      {/* slider and wide_slider also use BannerDisplay when rendered via GalleryDisplayRenderer */}
      {(kind === 'slider' || kind === 'wide_slider') && <BannerDisplay display={display} sources={sources} />}
    </div>
  );
};
