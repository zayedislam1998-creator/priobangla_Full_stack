import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { galleryRepository } from '../../services/galleryRepository';
import { mediaRepository } from '../../services/mediaRepository';
import { mediaVariantUrl, type MediaVariantUsage } from '../../services/mediaVariants';
import { syncClient } from '../../services/syncClient';
import type { GalleryDisplayRecord, ResolvedDisplaySource } from '../../domain/media';
import { mobileGridColsClass, mobileItemBudget, normalizeMobileLayout } from '../../domain/mobileLayout';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { useDisplayAutoplay } from '../gallery/DisplayRuntime';
import { getInnerMediaMotionProps, getSliderContainerVariants, normalizeSliderMotionEffect } from '../gallery/sliderMotion';
import { cardAspectClass, resolveWideRatioSpec } from '../gallery/aspectRatios';
import { MobileSwipeCarousel } from '../ui/MobileSwipeCarousel';

const HOME_PHOTO_LIMIT = 24;
const uniquePhotoUrls = (urls: string[]) => [...new Set(urls.filter(url => url.startsWith('/api/library/') || /^https?:\/\//i.test(url)))].slice(0, HOME_PHOTO_LIMIT);
const lookupFocalByUrl = (map: Record<string, string> | undefined, url: string) =>
  map?.[url] ?? map?.[url.replace(/\?.*$/, '')];

/** Resolve a bounded, context-appropriate photo list without pulling an album's full history. */
const resolveDisplayPhotos = async (
    display: GalleryDisplayRecord,
    usage: Extract<MediaVariantUsage, 'card' | 'display'>,
    forceHydrateMedia = false,
): Promise<string[]> => {
    const sources = display.behavior?.resolvedSources as ResolvedDisplaySource[] | undefined;
    if (Array.isArray(sources)) {
        const needsVariantHydration = forceHydrateMedia
            || Number(display.behavior?.manifestVersion || 1) < 2
            || sources.some(source => source.items.some(item => {
                const candidate = usage === 'display' ? item.displayUrl : item.cardUrl;
                return Boolean(item.fileId && (!candidate || !candidate.includes('?v=')));
            }));
        const fileIds = needsVariantHydration
            ? Array.from(new Set(sources.flatMap(source => source.items.flatMap(item => item.fileId ? [item.fileId] : []))))
            : [];
        const files = fileIds.length ? await mediaRepository.getFilesByIds(fileIds) : [];
        const filesById = new Map(files.map(file => [file.id, file]));
        return uniquePhotoUrls(sources.flatMap(source => source.items.map(item => {
            const file = item.fileId ? filesById.get(item.fileId) : null;
            return file
                ? mediaVariantUrl(file, usage)
                : (usage === 'display' ? item.displayUrl : item.cardUrl) || item.url;
        })));
    }

    const resolved: string[] = [];
    const directIds = Array.from(new Set(display.sourceFileIds || [])).slice(0, HOME_PHOTO_LIMIT);
    if (directIds.length) {
        const filesById = new Map((await mediaRepository.getFilesByIds(directIds)).map(file => [file.id, file]));
        directIds.forEach(fileId => {
            const file = filesById.get(fileId);
            if (file) resolved.push(mediaVariantUrl(file, usage));
        });
    }

    const remaining = Math.max(0, HOME_PHOTO_LIMIT - resolved.length);
    if (remaining && display.sourceAlbumIds?.length) {
        const pages = await Promise.all(display.sourceAlbumIds.map(albumId => galleryRepository.listItems(albumId, remaining)));
        const albumItems = pages.flatMap(page => page.items).slice(0, remaining);
        const filesById = new Map((await mediaRepository.getFilesByIds(
            albumItems.flatMap(item => item.fileId ? [item.fileId] : []),
        )).map(file => [file.id, file]));
        albumItems.forEach(item => {
            const file = item.fileId ? filesById.get(item.fileId) : null;
            resolved.push(file ? mediaVariantUrl(file, usage) : item.externalUrl || '');
        });
    }

    if (display.behavior?.externalUrls && Array.isArray(display.behavior.externalUrls)) {
        resolved.push(...display.behavior.externalUrls.map(String));
    }
    return uniquePhotoUrls(resolved);
};

export const HomeSmartSlider: React.FC<{ display?: GalleryDisplayRecord | null }> = ({ display }) => {
    const [sliderAlbum, setSliderAlbum] = useState<any>(() => display ? { ...display, photos: [], columns: display.behavior?.columns || 6, designStyle: display.behavior?.designStyle || 'classic' } : null);
    const [offset, setOffset] = useState(0);
    const isMobile = useIsMobileViewport();
    const sliderRef = useRef<HTMLDivElement>(null);
    const autoplayActive = useDisplayAutoplay(display, sliderRef);

    const load = async (forceHydrateMedia = false) => {
        try {
            const activeSlider = display === undefined
                ? (await galleryRepository.listActiveDisplays()).find(d => (d.placement === 'home_showcase' || d.kind === 'slider') && d.status === 'active')
                : display;
            
            if (activeSlider) {
                const resolvedPhotos = await resolveDisplayPhotos(activeSlider, 'card', forceHydrateMedia);

                setSliderAlbum({
                    ...activeSlider,
                    photos: resolvedPhotos,
                    columns: activeSlider.behavior?.columns || 6,
                    designStyle: activeSlider.behavior?.designStyle || 'classic'
                });
            } else {
                setSliderAlbum(null);
            }
        } catch (e) {
            console.error("Failed to load smart slider", e);
        }
    };

    useEffect(() => {
        void load(false);
        return syncClient.subscribeScope(['public_media', 'cms:display'], () => load(true));
    }, [display]);

    useEffect(() => {
        if (!sliderAlbum || sliderAlbum.photos.length === 0 || !autoplayActive) return;

        const interval = setInterval(() => {
            setOffset(prev => (prev + 1) % sliderAlbum.photos.length);
        }, 6000);

        return () => clearInterval(interval);
    }, [sliderAlbum, autoplayActive]);

    if (!sliderAlbum || sliderAlbum.photos.length === 0) {
        return (
            <div ref={sliderRef} className="w-full bg-slate-50 py-10 border border-slate-100 flex items-center justify-center rounded-2xl">
                <p className="text-slate-400 font-bold text-xs uppercase tracking-wider">No active slider photos loaded</p>
            </div>
        );
    }

    const cols = sliderAlbum.columns || 6;
    const stylePreset = sliderAlbum.designStyle || 'classic';
    const cardAspect = String(sliderAlbum.behavior?.aspect || 'landscape');
    const cardFitMode = sliderAlbum.behavior?.fitMode === 'contain' || cardAspect === 'auto' ? 'contain' : 'cover';
    const cardAspectCls = cardAspectClass(cardAspect, 'aspect-[4/3]');
    const cardFitCls = cardFitMode === 'contain' ? 'object-contain p-1' : 'object-cover';
    const mobileConfig = normalizeMobileLayout(
        (sliderAlbum.behavior?.mobile as Record<string, unknown> | undefined) ?? sliderAlbum.behavior,
        { mode: 'slider', columns: 2, rows: 1 },
        [1, 2, 3],
    );

    const mobColsClass = mobileGridColsClass(mobileConfig.columns);
    const gridClass = 
        cols === 4 ? `${mobColsClass} sm:grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-5` :
        cols === 5 ? `${mobColsClass} sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-4` :
        `${mobColsClass} sm:grid-cols-3 md:grid-cols-6 gap-2.5 sm:gap-4`;

    const totalPhotos = sliderAlbum.photos.length;
    const useMobileSlider = isMobile && mobileConfig.mode === 'slider' && totalPhotos > 1;
    const targetCount = isMobile
        ? (useMobileSlider ? totalPhotos : mobileItemBudget(mobileConfig.columns, mobileConfig.rows, totalPhotos))
        : cols;
    const visiblePhotos: Array<{ url: string; sourceIndex: number }> = [];
    for (let i = 0; i < targetCount; i++) {
        const photoIndex = useMobileSlider ? i : (offset + i) % totalPhotos;
        if (sliderAlbum.photos[photoIndex]) {
            visiblePhotos.push({ url: sliderAlbum.photos[photoIndex], sourceIndex: photoIndex });
        }
    }

    const is3DCoverflow = stylePreset === '3d-coverflow';
    const isLayeredPolaroid = stylePreset === 'layered-polaroid';

    const renderSmartCard = ({ url: photo, sourceIndex }: { url: string; sourceIndex: number }, index: number) => {
        let containerClass = "";
        let imageClass = "";
        let overlayClass = "";
        
        let initial: any = {};
        let animate: any = {};
        let exit: any = {};
        let transition: any = { duration: 0.8, delay: index * 0.1, ease: [0.16, 1, 0.3, 1] };
        let wrapperStyle: React.CSSProperties | undefined = undefined;
        let cardBackPlate: React.ReactNode = null;
        let polaroidCaption = false;

        switch (stylePreset) {
            case 'glassmorphism':
                containerClass = `relative ${cardAspectCls} rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-orange-50/90 via-white/95 to-sky-50/90 backdrop-blur-xl border border-white ring-1 ring-slate-200/80 shadow-[0_14px_34px_-14px_rgba(15,23,42,0.18)] p-1.5 sm:p-2 group hover:-translate-y-1 transition-all duration-300`;
                imageClass = `w-full h-full rounded-xl sm:rounded-2xl ${cardFitCls} transition-transform duration-700 group-hover:scale-105`;
                overlayClass = "pointer-events-none absolute inset-1.5 sm:inset-2 rounded-xl sm:rounded-2xl bg-gradient-to-tr from-white/25 via-transparent to-orange-200/20 opacity-0 group-hover:opacity-100 transition-opacity duration-500";
                initial = { opacity: 0, y: 24, scale: 0.94 };
                animate = { opacity: 1, y: 0, scale: 1 };
                exit = { opacity: 0, y: -24, scale: 0.94 };
                break;
            case 'modern-card':
                containerClass = `relative ${cardAspectCls} rounded-xl sm:rounded-2xl overflow-hidden bg-white p-1 sm:p-1.5 border border-slate-200/90 shadow-[0_12px_28px_-14px_rgba(15,23,42,0.18)] group hover:-translate-y-1 hover:border-orange-300 hover:shadow-[0_18px_36px_-12px_rgba(234,88,12,0.22)] transition-all duration-300`;
                imageClass = `w-full h-full rounded-lg sm:rounded-xl ${cardFitCls} transition-transform duration-700 group-hover:scale-105`;
                overlayClass = "pointer-events-none absolute inset-x-1 bottom-1 h-1 rounded-b-xl bg-gradient-to-r from-orange-500 to-amber-400 opacity-0 group-hover:opacity-100 transition-opacity duration-300";
                initial = { opacity: 0, x: 30, scale: 0.96 };
                animate = { opacity: 1, x: 0, scale: 1 };
                exit = { opacity: 0, x: -30, scale: 0.96 };
                break;
            case 'cinematic':
                containerClass = `relative ${cardAspectCls} rounded-xl overflow-hidden bg-slate-950 p-1 ring-1 ring-slate-800 group shadow-[0_18px_38px_-14px_rgba(15,23,42,0.5)] hover:-translate-y-1 transition-all duration-300`;
                imageClass = `w-full h-full rounded-lg ${cardFitCls} transition-transform duration-700 group-hover:scale-105`;
                overlayClass = "pointer-events-none absolute inset-1 rounded-lg bg-gradient-to-t from-black/65 via-transparent to-black/15 opacity-85 group-hover:opacity-60 transition-opacity duration-500";
                initial = { opacity: 0, rotateX: 14, scale: 0.88 };
                animate = { opacity: 1, rotateX: 0, scale: 1 };
                exit = { opacity: 0, rotateX: -14, scale: 0.88 };
                transition = { duration: 0.9, delay: index * 0.1, ease: "easeOut" };
                wrapperStyle = { perspective: 1000 };
                break;
            case '3d-coverflow': {
                const centerSlot = Math.floor(Math.max(1, visiblePhotos.length - 1) / 2);
                const rel = index - centerSlot;
                const rotY = rel === 0 ? 0 : rel < 0 ? 10 : -10;
                const depthScale = rel === 0 ? 1.03 : 0.94;
                containerClass = `relative ${cardAspectCls} rounded-2xl overflow-hidden bg-white p-1.5 border ${
                  rel === 0
                    ? 'border-orange-300/80 shadow-[0_24px_46px_-16px_rgba(234,88,12,0.32)] z-10'
                    : 'border-slate-200/80 shadow-[0_14px_30px_-16px_rgba(15,23,42,0.22)] opacity-90 hover:opacity-100'
                } group transition-all duration-500`;
                imageClass = `w-full h-full rounded-xl ${cardFitCls} transition-transform duration-700 group-hover:scale-105`;
                overlayClass = "pointer-events-none absolute inset-1.5 rounded-xl bg-gradient-to-t from-slate-950/35 via-transparent to-transparent";
                initial = { opacity: 0, scale: 0.86, rotateY: rotY * 1.4 };
                animate = { opacity: 1, scale: useMobileSlider ? 1 : depthScale, rotateY: useMobileSlider ? 0 : rotY };
                exit = { opacity: 0, scale: 0.86 };
                wrapperStyle = { perspective: 1100 };
                break;
            }
            case 'layered-polaroid': {
                const tiltClass = index % 2 === 0 ? '-rotate-1 sm:-rotate-2' : 'rotate-1 sm:rotate-2';
                containerClass = `relative ${cardAspectCls} rounded-xl sm:rounded-2xl bg-white p-1.5 pb-4 sm:p-2 sm:pb-6 border border-slate-200 shadow-[0_16px_32px_-16px_rgba(15,23,42,0.26)] group transition-all duration-300 ${tiltClass} hover:rotate-0 hover:-translate-y-1.5 hover:shadow-[0_24px_44px_-14px_rgba(234,88,12,0.25)]`;
                imageClass = `w-full h-full rounded-lg ${cardFitCls} transition-transform duration-700 group-hover:scale-105`;
                overlayClass = "pointer-events-none absolute inset-0 rounded-xl sm:rounded-2xl ring-1 ring-inset ring-slate-900/5";
                initial = { opacity: 0, y: 20, scale: 0.92 };
                animate = { opacity: 1, y: 0, scale: 1 };
                exit = { opacity: 0, y: -20, scale: 0.92 };
                cardBackPlate = (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-1.5 -bottom-1 top-1.5 -z-10 rounded-xl sm:rounded-2xl bg-gradient-to-br from-orange-200/80 to-slate-200/80 transition-transform duration-300 group-hover:translate-x-1 group-hover:translate-y-1"
                  />
                );
                polaroidCaption = true;
                break;
            }
            case 'classic':
            default:
                containerClass = `relative ${cardAspectCls} rounded-xl sm:rounded-2xl overflow-hidden bg-slate-100 shadow-sm border border-slate-200/60 group hover:shadow-xl transition-shadow duration-500`;
                imageClass = `w-full h-full ${cardFitCls} transition-transform duration-700 group-hover:scale-110`;
                overlayClass = "absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/5 transition-colors duration-300 pointer-events-none";
                initial = { opacity: 0, scale: 0.8 };
                animate = { opacity: 1, scale: 1 };
                exit = { opacity: 0, scale: 0.8 };
                break;
        }

        const fpUrlRaw = lookupFocalByUrl(sliderAlbum.behavior?.focalPointsByUrl as Record<string, string> | undefined, photo);
        let scale = 1;
        let objectPosition = 'center 35%';
        if (fpUrlRaw) {
            const match = fpUrlRaw.match(/\|scale=([0-9.]+)/);
            if (match) scale = parseFloat(match[1]);
            objectPosition = fpUrlRaw.replace(/\|scale=[0-9.]+/, '').replace('|smart', '');
        }
        const cropStyle = { objectPosition, transform: `scale(${scale})` };

        const innerMedia = (
          <>
            {cardBackPlate}
            <img
              src={photo}
              alt={`Slider ${index}`}
              className={imageClass}
              style={cropStyle}
              loading={index < 3 ? 'eager' : 'lazy'}
              decoding="async"
              onError={(e) => {
                (e.target as HTMLImageElement).src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150" viewBox="0 0 200 150"><rect width="200" height="150" fill="%23f1f5f9"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-weight="bold" font-size="10" fill="%2394a3b8">No Image</text></svg>';
              }}
            />
            {polaroidCaption && (
              <span className="pointer-events-none absolute bottom-1 right-2.5 font-mono text-[9px] font-bold tracking-widest text-slate-400">
                #{String(sourceIndex + 1).padStart(2, '0')}
              </span>
            )}
            <div className={`${overlayClass} z-20`} />
          </>
        );

        if (useMobileSlider) {
            return (
                <div key={`${sourceIndex}:${index}:${photo}`} className={isLayeredPolaroid ? 'relative py-1.5 pr-1' : ''}>
                    <div className={containerClass}>{innerMedia}</div>
                </div>
            );
        }

        return (
            <motion.div
                key={`${sourceIndex}:${index}:${photo}`}
                initial={initial}
                animate={animate}
                exit={exit}
                transition={transition}
                className={`${containerClass} ${isLayeredPolaroid ? 'overflow-visible' : ''}`}
                style={wrapperStyle}
            >
                {innerMedia}
            </motion.div>
        );
    };

    return (
        <div ref={sliderRef} className={`w-full relative py-3.5 sm:py-6 overflow-hidden ${is3DCoverflow ? 'stage-3d' : ''}`}>
            <div className="max-w-7xl mx-auto px-3 sm:px-4 relative z-10">
                {useMobileSlider ? (
                    <MobileSwipeCarousel columns={mobileConfig.columns} gapClass="gap-2.5" ariaLabel={sliderAlbum.name || 'Smart slider'}>
                        {visiblePhotos.map((entry, index) => renderSmartCard(entry, index))}
                    </MobileSwipeCarousel>
                ) : (
                    <div className={`grid ${gridClass} ${isLayeredPolaroid ? 'py-2' : ''}`}>
                        <AnimatePresence mode="sync">
                            {visiblePhotos.map((entry, index) => renderSmartCard(entry, index))}
                        </AnimatePresence>
                    </div>
                )}
            </div>
        </div>
    );
};

export const HomeWideSlider: React.FC<{ display?: GalleryDisplayRecord | null; fluid?: boolean }> = ({ display, fluid = false }) => {
    const [slider, setSlider] = useState<any>(() => display ? { ...display, photos: [], designStyle: String(display.behavior?.designStyle || 'classic'), transitionEffect: display.behavior?.transitionEffect || 'slide', speed: display.behavior?.speed || 5000, widthMode: display.behavior?.widthMode === 'custom' ? 'custom' : 'full', width: Number(display.behavior?.width) || 870, height: Number(display.behavior?.height) || 500, focalPoint: display.behavior?.focalPoint || 'center' } : null);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [direction, setDirection] = useState<1 | -1>(1);
    const [naturalRatios, setNaturalRatios] = useState<Record<string, number>>({});
    const [isHovered, setIsHovered] = useState(false);
    const isMobile = useIsMobileViewport();
    const touchStartX = useRef<number | null>(null);
    const sliderRef = useRef<HTMLDivElement>(null);
    const autoplayActive = useDisplayAutoplay(display, sliderRef);

    const goToSlide = (nextIdx: number, dir?: 1 | -1) => {
        if (!slider || slider.photos.length <= 1) return;
        const total = slider.photos.length;
        const wrapped = ((nextIdx % total) + total) % total;
        setDirection(dir ?? (wrapped >= currentIndex ? 1 : -1));
        setCurrentIndex(wrapped);
    };

    const load = async (forceHydrateMedia = false) => {
        try {
            const activeWide = display === undefined
                ? (await galleryRepository.listActiveDisplays()).find(d => (d.placement === 'home_hero' || d.kind === 'wide_slider') && d.status === 'active')
                : display;
            
            if (activeWide) {
                const resolvedPhotos = await resolveDisplayPhotos(activeWide, 'display', forceHydrateMedia);

                setSlider({
                    ...activeWide,
                    photos: resolvedPhotos,
                    designStyle: String(activeWide.behavior?.designStyle || 'classic'),
                    transitionEffect: activeWide.behavior?.transitionEffect || 'slide',
                    speed: activeWide.behavior?.speed || 5000,
                    widthMode: activeWide.behavior?.widthMode === 'custom' ? 'custom' : 'full',
                    width: Math.max(320, Number(activeWide.behavior?.width) || 870),
                    height: Math.max(120, Number(activeWide.behavior?.height) || 500),
                    focalPoint: activeWide.behavior?.focalPoint || 'center'
                });
                if (!forceHydrateMedia) setCurrentIndex(0);
            } else {
                setSlider(null);
            }
        } catch (e) {
            console.error("Failed to load wide slider", e);
        }
    };

    useEffect(() => {
        void load(false);
        return syncClient.subscribeScope(['public_media', 'cms:display'], () => load(true));
    }, [display]);

    useEffect(() => {
        if (!slider || slider.photos.length <= 1 || !autoplayActive || isHovered) return;
        const interval = setInterval(() => {
            setDirection(1);
            setCurrentIndex(prev => (prev + 1) % slider.photos.length);
        }, slider.speed);
        return () => clearInterval(interval);
    }, [slider, autoplayActive, isHovered]);

    // Preload adjacent slide images so Framer Motion transitions start from decoded frames without flash
    useEffect(() => {
        if (!slider || slider.photos.length <= 1 || typeof window === 'undefined') return;
        const total = slider.photos.length;
        [
            slider.photos[(currentIndex + 1) % total],
            slider.photos[(currentIndex - 1 + total) % total],
        ].forEach(url => {
            if (url) {
                const img = new window.Image();
                img.src = url;
            }
        });
    }, [slider, currentIndex]);

    if (!slider || slider.photos.length === 0) return <div ref={sliderRef} className="contents" aria-hidden="true" />;

    const isCustomWidth = slider.widthMode === 'custom' || !fluid;
    const referenceWidth = isCustomWidth ? slider.width : 1792;
    const ratioSpec = resolveWideRatioSpec(
        slider.behavior?.aspectRatioPreset as string | undefined,
        slider.height,
        isCustomWidth ? 'custom' : 'full',
        referenceWidth,
    );
    const desktopRatio = ratioSpec.value;
    const mobileRatioMode = (slider.behavior?.mobileRatioMode as 'boost' | 'match' | 'tall-2-1' | undefined) || 'boost';
    const effectiveMobileRatio = isCustomWidth || mobileRatioMode === 'match'
        ? desktopRatio
        : mobileRatioMode === 'tall-2-1'
            ? Math.min(desktopRatio, 2)
            : desktopRatio > 2.4
                ? Math.max(2.35, Number((desktopRatio * 0.78).toFixed(3)))
                : desktopRatio;
    const aspectRatio = ratioSpec.ratio;
    const frameStyle = fluid && !isCustomWidth
        ? {
            '--banner-ratio': aspectRatio,
            '--banner-mobile-ratio': String(effectiveMobileRatio),
            '--banner-height': `${slider.height}px`,
            aspectRatio: 'var(--home-banner-ratio)',
          } as React.CSSProperties
        : {
            aspectRatio,
            maxHeight: `${slider.height}px`,
          };

    const designStyle = (slider.designStyle || 'classic') as
      | 'classic'
      | 'cinematic'
      | 'glass-frame'
      | 'editorial'
      | '3d-floating-stage'
      | 'layered-shadow-deck'
      | '3d-peek-carousel';
    const isCinematic = designStyle === 'cinematic';
    const isGlass = designStyle === 'glass-frame';
    const isEditorial = designStyle === 'editorial';
    const isFloating3D = designStyle === '3d-floating-stage';
    const isLayeredDeck = designStyle === 'layered-shadow-deck';
    const isPeek3D = designStyle === '3d-peek-carousel';

    const outerWrapperClass = isGlass
        ? 'rounded-xl sm:rounded-2xl md:rounded-[2.25rem] border border-white/80 bg-white/70 p-0.5 sm:p-2 shadow-card backdrop-blur-md ring-1 ring-slate-200/70'
        : isEditorial
            ? 'rounded-xl sm:rounded-2xl md:rounded-[2.2rem] border border-amber-200/80 bg-gradient-to-br from-amber-50/85 via-white to-slate-100/90 p-0.5 sm:p-2 shadow-[0_20px_46px_-20px_rgba(15,23,42,0.24)]'
            : isCinematic
                ? 'rounded-xl sm:rounded-2xl md:rounded-[2.2rem] bg-slate-950 p-0.5 sm:p-1.5 shadow-[0_24px_54px_-18px_rgba(15,23,42,0.55)] ring-1 ring-slate-800'
                : isFloating3D
                    ? 'stage-3d relative rounded-xl sm:rounded-2xl md:rounded-[2.4rem] bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 p-0.5 sm:p-2 shadow-stage-3d ring-1 ring-orange-400/25'
                    : isLayeredDeck
                        ? 'relative pb-1.5 pr-1.5 sm:pb-3 sm:pr-2.5'
                        : isPeek3D
                            ? 'stage-3d relative'
                            : '';

    const frameClass = isCinematic
        ? 'bg-slate-950 shadow-inner ring-1 ring-white/10 md:rounded-[1.8rem]'
        : isFloating3D
            ? 'bg-slate-950 ring-1 ring-white/15 shadow-2xl md:rounded-[1.85rem]'
            : isLayeredDeck
                ? 'bg-slate-900 shadow-[0_20px_44px_-18px_rgba(15,23,42,0.38)] ring-2 ring-white md:rounded-[2rem]'
                : isEditorial
                    ? 'bg-slate-100 shadow-sm ring-1 ring-slate-900/10 md:rounded-[1.65rem]'
                    : 'bg-slate-100 shadow-[0_18px_45px_-22px_rgba(15,23,42,.35)] ring-1 ring-slate-200 md:rounded-[2rem]';

    const arrowClass = isCinematic || isFloating3D || isPeek3D
        ? 'border-white/20 bg-slate-900/75 text-white backdrop-blur-md hover:bg-orange-600 hover:border-orange-500'
        : isGlass
            ? 'border-white/70 bg-white/80 text-slate-800 backdrop-blur-md hover:bg-white hover:text-orange-600'
            : isEditorial
                ? 'border-amber-200 bg-amber-50/95 text-slate-900 hover:bg-orange-600 hover:border-orange-600 hover:text-white'
                : 'border-slate-200 bg-white/95 text-slate-700 hover:text-orange-600';

    const effect = normalizeSliderMotionEffect(slider.transitionEffect);
    const isCardsTransition = effect === 'cards';
    const isCurtain = effect === 'curtain';
    const slideVariants = getSliderContainerVariants(effect);

    const totalSlides = slider.photos.length;
    const prevPhoto = totalSlides > 1 ? slider.photos[(currentIndex - 1 + totalSlides) % totalSlides] : '';
    const nextPhoto = totalSlides > 1 ? slider.photos[(currentIndex + 1) % totalSlides] : '';

    return (
        <div
            ref={sliderRef}
            className={`mx-auto my-1.5 sm:my-4 w-full ${fluid ? 'px-1.5 sm:px-[var(--public-page-gutter)]' : ''}`}
            style={isCustomWidth ? { maxWidth: `${slider.width}px` } : undefined}
            aria-label={slider.name}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
            <div className={isFloating3D ? 'relative' : undefined}>
                {isFloating3D && (
                    <div aria-hidden="true" className="pointer-events-none absolute -bottom-3 inset-x-8 h-8 rounded-full bg-orange-500/25 blur-2xl" />
                )}
                <div className={outerWrapperClass}>
                    {isLayeredDeck && (
                        <>
                            <div aria-hidden="true" className="pointer-events-none absolute inset-x-4 bottom-0 top-3 rounded-2xl bg-slate-200/90 ring-1 ring-slate-300/80 md:rounded-[2rem]" />
                            <div aria-hidden="true" className="pointer-events-none absolute inset-x-2 bottom-1 top-1.5 rounded-2xl bg-gradient-to-br from-orange-200/85 via-amber-100/75 to-orange-100/80 ring-1 ring-orange-300/60 md:rounded-[2rem]" />
                        </>
                    )}

                    <div className={isPeek3D && totalSlides > 1 ? 'grid items-center gap-3 md:grid-cols-[minmax(0,14%)_minmax(0,1fr)_minmax(0,14%)]' : undefined}>
                        {isPeek3D && totalSlides > 1 && prevPhoto && (
                            <button
                                type="button"
                                aria-label="Show previous slide"
                                onClick={() => goToSlide(currentIndex - 1, -1)}
                                className="hidden md:block relative h-[76%] w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 opacity-75 shadow-lg transition-all duration-300 hover:opacity-100 hover:scale-[1.03]"
                                style={{ aspectRatio: '16 / 11', transform: 'perspective(900px) rotateY(12deg) scale(0.95)' }}
                            >
                                <img src={prevPhoto} alt="" className="h-full w-full object-cover" loading="lazy" />
                                <span className="absolute inset-0 bg-slate-950/35 hover:bg-slate-950/15 transition-colors" />
                            </button>
                        )}

                        <div
                            className={`group relative isolate w-full overflow-hidden ${frameClass} ${fluid ? 'home-banner-frame rounded-xl sm:rounded-2xl' : ''}`}
                            style={{ ...frameStyle, perspective: isCardsTransition ? 1200 : undefined }}
                            onTouchStart={event => {
                                touchStartX.current = event.touches[0]?.clientX ?? null;
                            }}
                            onTouchEnd={event => {
                                if (touchStartX.current === null || slider.photos.length <= 1) return;
                                const deltaX = (event.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
                                touchStartX.current = null;
                                if (Math.abs(deltaX) < 40) return;
                                goToSlide(currentIndex + (deltaX < 0 ? 1 : -1), deltaX < 0 ? 1 : -1);
                            }}
                        >
                            <AnimatePresence initial={false} custom={direction} mode="sync">
                                {(() => {
                                    const photo = slider.photos[currentIndex] ?? slider.photos[0];
                                    const fpUrlRaw = lookupFocalByUrl(slider.behavior?.focalPointsByUrl as Record<string, string> | undefined, photo);
                                    let scale = 1;
                                    let objectPosition = slider.focalPoint || 'center 35%';
                                    const hasExplicitSmart = Boolean(fpUrlRaw && fpUrlRaw.includes('|smart'));
                                    const hasExplicitCover = Boolean(fpUrlRaw && fpUrlRaw.includes('|cover'));
                                    const boxRatio = isMobile ? effectiveMobileRatio : desktopRatio;
                                    const naturalRatio = naturalRatios[photo] ?? boxRatio;
                                    // Smart Automatic Fit: fills edge-to-edge when the photo matches the box proportion,
                                    // or when mobile gracefully extends wide banners edge-to-edge without gray bars.
                                    const isPortraitFlyer = naturalRatio < 0.85;
                                    const allowMobileExtendedFill = isMobile && !isCustomWidth && mobileRatioMode !== 'match' && naturalRatio >= 1.5;
                                    const ratioMismatch = naturalRatio > 0 && boxRatio > 0
                                        ? Math.max(naturalRatio / boxRatio, boxRatio / naturalRatio)
                                        : 1;
                                    const scaleVal = fpUrlRaw?.match(/\|scale=([0-9.]+)/)?.[1];
                                    const hasCustomZoomOrPan = Boolean(
                                        fpUrlRaw && (
                                            (scaleVal && parseFloat(scaleVal) > 1.01)
                                            || !fpUrlRaw.startsWith('50% 25%|cover')
                                        )
                                    );
                                    const useContainFit = (hasExplicitCover && hasCustomZoomOrPan)
                                        ? false
                                        : hasExplicitSmart || slider.focalPoint === 'fit-contain' || isPortraitFlyer || (!allowMobileExtendedFill && slider.focalPoint === 'center' && ratioMismatch > 1.08);

                                    let panX = 50;
                                    let panY = 50;
                                    if (fpUrlRaw) {
                                        const scaleMatch = fpUrlRaw.match(/\|scale=([0-9.]+)/);
                                        if (scaleMatch) scale = parseFloat(scaleMatch[1]);
                                        const cleanedPos = fpUrlRaw.replace(/\|scale=[0-9.]+/, '').replace('|smart', '').replace('|cover', '').trim();
                                        objectPosition = cleanedPos || '50% 25%';
                                        const pctMatch = cleanedPos.match(/^([0-9.]+)%\s+([0-9.]+)%$/);
                                        if (pctMatch) {
                                            panX = parseFloat(pctMatch[1]);
                                            panY = parseFloat(pctMatch[2]);
                                        }
                                    } else if (!slider.focalPoint || slider.focalPoint === 'center') {
                                        objectPosition = '50% 25%';
                                    }
                                    const cropStyle: React.CSSProperties = useContainFit
                                        ? {
                                            objectPosition: 'center',
                                            transform: panX !== 50 || panY !== 50 || scale !== 1
                                                ? `translate(${panX - 50}%, ${panY - 50}%) scale(${scale})`
                                                : undefined,
                                          }
                                        : {
                                            objectPosition: (objectPosition === 'fit-contain' ? 'center' : objectPosition) || 'center 25%',
                                            transform: scale !== 1 ? `scale(${scale})` : undefined,
                                          };

                                    const innerMotion = getInnerMediaMotionProps(effect, currentIndex, Number(slider.speed || 5000), useContainFit);
                                    const mediaLayer = (
                                        <>
                                            {useContainFit && (
                                                <img
                                                    src={photo}
                                                    alt=""
                                                    aria-hidden="true"
                                                    className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl"
                                                />
                                            )}
                                            <img
                                                src={photo}
                                                className={`relative z-[1] h-full w-full ${useContainFit ? 'object-contain p-1 drop-shadow-2xl' : 'object-cover'}`}
                                                style={cropStyle}
                                                loading="eager"
                                                decoding="async"
                                                onLoad={event => {
                                                    const w = event.currentTarget.naturalWidth;
                                                    const h = event.currentTarget.naturalHeight;
                                                    if (w > 0 && h > 0) {
                                                        const ratio = Number((w / h).toFixed(3));
                                                        setNaturalRatios(prev => (prev[photo] === ratio ? prev : { ...prev, [photo]: ratio }));
                                                    }
                                                }}
                                                alt={slider.name || 'Slider image'}
                                            />
                                        </>
                                    );

                                    return (
                                        <motion.div
                                            key={`${effect}:${currentIndex}`}
                                            custom={direction}
                                            variants={slideVariants}
                                            initial="enter"
                                            animate="center"
                                            exit="exit"
                                            style={{ willChange: 'transform, opacity' }}
                                            className="absolute inset-0 h-full w-full overflow-hidden"
                                        >
                                            {innerMotion ? (
                                                <motion.div
                                                    initial={innerMotion.initial}
                                                    animate={innerMotion.animate}
                                                    transition={innerMotion.transition}
                                                    style={{ willChange: 'transform' }}
                                                    className="h-full w-full"
                                                >
                                                    {mediaLayer}
                                                </motion.div>
                                            ) : (
                                                mediaLayer
                                            )}
                                            {isCurtain && (
                                                <motion.div
                                                    key={`curtain-seam-${currentIndex}`}
                                                    initial={{ opacity: 0.65, x: direction >= 0 ? '96%' : '-96%' }}
                                                    animate={{ opacity: 0, x: direction >= 0 ? '-12%' : '12%' }}
                                                    transition={{ duration: 0.92, ease: [0.77, 0, 0.175, 1] }}
                                                    aria-hidden="true"
                                                    className="pointer-events-none absolute inset-y-0 left-0 z-[3] w-10 bg-gradient-to-r from-transparent via-white/35 to-transparent"
                                                />
                                            )}
                                            {(isCinematic || isFloating3D) && (
                                                <div className="pointer-events-none absolute inset-0 z-[2] bg-gradient-to-t from-slate-950/55 via-transparent to-slate-950/20" />
                                            )}
                                        </motion.div>
                                    );
                                })()}
                            </AnimatePresence>

                            {(isCinematic || isFloating3D) && slider.photos.length > 1 && (
                                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-1 bg-white/15 overflow-hidden" aria-hidden="true">
                                    {autoplayActive && !isHovered ? (
                                        <motion.div
                                            key={`cinematic-progress-${currentIndex}-${slider.speed}`}
                                            initial={{ scaleX: 0 }}
                                            animate={{ scaleX: 1 }}
                                            transition={{ duration: Math.max(1.5, Number(slider.speed || 5000) / 1000), ease: 'linear' }}
                                            style={{ transformOrigin: '0% 50%' }}
                                            className="h-full w-full bg-gradient-to-r from-orange-500 via-amber-400 to-orange-500 shadow-[0_0_10px_rgba(249,115,22,0.8)]"
                                        />
                                    ) : (
                                        <div
                                            className="h-full bg-orange-500/80 transition-all duration-300"
                                            style={{ width: `${((currentIndex + 1) / slider.photos.length) * 100}%` }}
                                        />
                                    )}
                                </div>
                            )}

                            {isEditorial && slider.photos.length > 1 && (
                                <div className="pointer-events-none absolute right-2 top-2 z-10 rounded-full border border-amber-200/40 bg-slate-900/75 px-2 py-0.5 font-mono text-[9px] font-bold tracking-wider text-amber-100 shadow-md backdrop-blur-md sm:right-3 sm:top-3 sm:px-3 sm:py-1 sm:text-[11px]">
                                    {String(currentIndex + 1).padStart(2, '0')} / {String(slider.photos.length).padStart(2, '0')}
                                </div>
                            )}

                            {slider.photos.length > 1 && (
                                <>
                                    <button type="button" onClick={() => goToSlide(currentIndex - 1, -1)} aria-label="Previous wide slide" className={`absolute left-2 sm:left-3 top-1/2 z-10 flex h-8 w-8 sm:h-9 sm:w-9 -translate-y-1/2 items-center justify-center rounded-full border opacity-0 shadow-lg transition-all group-hover:opacity-100 hover:scale-105 ${arrowClass}`}>
                                        <ChevronLeft size={18} />
                                    </button>
                                    <button type="button" onClick={() => goToSlide(currentIndex + 1, 1)} aria-label="Next wide slide" className={`absolute right-2 sm:right-3 top-1/2 z-10 flex h-8 w-8 sm:h-9 sm:w-9 -translate-y-1/2 items-center justify-center rounded-full border opacity-0 shadow-lg transition-all group-hover:opacity-100 hover:scale-105 ${arrowClass}`}>
                                        <ChevronRight size={18} />
                                    </button>
                                    <div className="pointer-events-none absolute inset-x-0 bottom-1.5 sm:bottom-2.5 z-10 flex justify-center" aria-label="Wide slider navigation">
                                        <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-slate-950/45 px-2.5 py-1 backdrop-blur-md ring-1 ring-white/15">
                                            {slider.photos.map((_: string, idx: number) => (
                                                <button
                                                    key={idx}
                                                    onClick={() => goToSlide(idx)}
                                                    className={`h-1.5 rounded-full transition-all duration-300 ${
                                                        idx === currentIndex
                                                            ? 'w-5 bg-orange-500 shadow-[0_0_8px_rgba(249,115,22,0.75)]'
                                                            : 'w-1.5 bg-white/55 hover:bg-white/90'
                                                    }`}
                                                    aria-label={`Go to slide ${idx + 1}`}
                                                />
                                            ))}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        {isPeek3D && totalSlides > 1 && nextPhoto && (
                            <button
                                type="button"
                                aria-label="Show next slide"
                                onClick={() => goToSlide(currentIndex + 1, 1)}
                                className="hidden md:block relative h-[76%] w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 opacity-75 shadow-lg transition-all duration-300 hover:opacity-100 hover:scale-[1.03]"
                                style={{ aspectRatio: '16 / 11', transform: 'perspective(900px) rotateY(-12deg) scale(0.95)' }}
                            >
                                <img src={nextPhoto} alt="" className="h-full w-full object-cover" loading="lazy" />
                                <span className="absolute inset-0 bg-slate-950/35 hover:bg-slate-950/15 transition-colors" />
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
