import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Eye,
  Layers,
} from 'lucide-react';
import { Page } from '../../types';
import { useNavigation } from '../../lib/NavigationContext';
import {
  DEFAULT_PROJECT_MOBILE_LAYOUT,
  normalizeProjectGadgetDesignStyle,
  normalizeProjectGadgetPhotoFraming,
  projectGadgetVisibleCards,
  type ProjectGadgetConfig,
  type ProjectGadgetDesignStyle,
  type ProjectGadgetPhotoFraming,
} from '../../domain/projectGadgets';
import {
  mobileGridColsClass,
  mobileItemBudget,
  normalizeMobileLayout,
} from '../../domain/mobileLayout';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { MobileSwipeCarousel } from '../ui/MobileSwipeCarousel';
import type { ProjectRecord } from '../../domain/projects';
import {
  projectGadgetChangeEvent,
  projectGadgetService,
} from '../../services/projectGadgetService';
import { projectRepository } from '../../services/projectRepository';
import { galleryRepository } from '../../services/galleryRepository';
import { mediaVariantUrl } from '../../services/mediaVariants';

const gridClass: Record<ProjectGadgetConfig['columns'], string> = {
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
  5: 'lg:grid-cols-3 xl:grid-cols-5',
  6: 'lg:grid-cols-3 xl:grid-cols-6',
};

const isPage = (value: string): value is Page => Object.values(Page).includes(value as Page);

export interface ProjectShowcaseItem {
  id: string;
  category: string;
  meta: string;
  title: string;
  description: string;
  footerLabel: string;
  photos: string[];
  link: string;
  openNewTab?: boolean;
}

const resolveAspectClass = (
  designStyle: ProjectGadgetDesignStyle,
  photoFraming: ProjectGadgetPhotoFraming,
): string => {
  if (photoFraming === 'square') return 'aspect-square';
  if (photoFraming === 'balanced') return 'aspect-[4/3]';
  if (photoFraming === 'photo') return 'aspect-[3/2]';
  if (photoFraming === 'wide') return 'aspect-[16/10]';
  if (photoFraming === 'widescreen') return 'aspect-[16/9]';
  if (photoFraming === 'social') return 'aspect-[4/5]';
  if (photoFraming === 'poster') return 'aspect-[3/4]';
  if (designStyle === 'flyer-poster-3d') return 'aspect-[3/4]';
  return 'aspect-square';
};

const renderStyledSectionHeading = (heading: string) => {
  const words = heading.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    const first = words[0];
    const middle = words.slice(1, -1).join(' ');
    const last = words[words.length - 1];
    return (
      <>
        <span className="text-slate-900">{first} </span>
        <span className="text-emerald-700">{middle} </span>
        <span className="text-rose-700">{last}</span>
      </>
    );
  }
  if (words.length === 2) {
    return (
      <>
        <span className="text-slate-900">{words[0]} </span>
        <span className="text-rose-700">{words[1]}</span>
      </>
    );
  }
  return <span className="text-slate-900">{heading}</span>;
};

const useCardPhotoCycle = (
  photosCount: number,
  autoplay: boolean,
  intervalMs: number,
  index: number,
) => {
  const [photoIndex, setPhotoIndex] = useState(0);

  useEffect(() => {
    setPhotoIndex(0);
  }, [photosCount]);

  useEffect(() => {
    if (!autoplay || photosCount <= 1) return;
    let intervalId: ReturnType<typeof setInterval> | undefined;
    const delayId = setTimeout(() => {
      intervalId = setInterval(() => {
        setPhotoIndex(prev => (prev + 1) % photosCount);
      }, intervalMs);
    }, (index % 4) * 350);
    return () => {
      clearTimeout(delayId);
      if (intervalId) clearInterval(intervalId);
    };
  }, [autoplay, photosCount, intervalMs, index]);

  return [photoIndex, setPhotoIndex] as const;
};

/* ───────────────────────────────────────────────────────────────────────────
 * Design 1 (Polished Active): Overlap Gallery Cards
 * Best for wide-angle photos & classic overlapping sheet feel; supports flyer framing too.
 * ─────────────────────────────────────────────────────────────────────────── */
const OverlapGalleryCard: React.FC<{
  item: ProjectShowcaseItem;
  index: number;
  autoplay: boolean;
  intervalMs: number;
  aspectClass: string;
  compactMobile?: boolean;
  onOpen: (link: string, openNewTab?: boolean) => void;
}> = ({ item, index, autoplay, intervalMs, aspectClass, compactMobile = false, onOpen }) => {
  const photos = item.photos;
  const [photoIndex] = useCardPhotoCycle(photos.length, autoplay, intervalMs, index);
  const activePhoto = photos[photoIndex] || photos[0] || '';

  return (
    <article
      onClick={() => item.link && onOpen(item.link, item.openNewTab)}
      className={`group relative flex h-full flex-col overflow-hidden rounded-xl sm:rounded-2xl bg-white shadow-[0_8px_24px_-12px_rgba(15,23,42,0.14)] ring-1 ring-slate-200/85 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_36px_-14px_rgba(15,23,42,0.2)] hover:ring-orange-200/80 ${item.link ? 'cursor-pointer' : ''}`}
    >
      {/* Clean Flush Image Frame (Standard 1:1 / Configurable Ratio, Zero Clutter) */}
      <div className={`relative ${aspectClass} w-full shrink-0 overflow-hidden bg-slate-50`}>
        {activePhoto ? (
          <img
            src={activePhoto}
            alt={item.title}
            loading={index < 4 ? 'eager' : 'lazy'}
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-orange-50/40 text-slate-300">
            <Layers size={30} />
          </div>
        )}
      </div>

      {/* Balanced Card Footer & Compact CTA */}
      <div className={`relative z-10 flex flex-1 flex-col border-t border-slate-100 bg-white ${compactMobile ? 'px-2.5 pb-2.5 pt-2 sm:px-3.5 sm:pb-3.5 sm:pt-3' : 'px-3.5 pb-3.5 pt-3'}`}>
        <h3 className={`line-clamp-2 font-extrabold leading-snug tracking-tight text-slate-900 transition-colors group-hover:text-orange-600 ${compactMobile ? 'text-[11.5px] sm:text-[14px]' : 'text-[14px]'}`}>
          {item.title}
        </h3>

        {item.description && (
          <p className={`mt-1 line-clamp-2 leading-relaxed text-slate-500 ${compactMobile ? 'hidden sm:block sm:text-[11.5px]' : 'text-[11.5px]'}`}>
            {item.description}
          </p>
        )}

        <div className={`mt-auto flex justify-center ${compactMobile ? 'pt-2 sm:pt-3' : 'pt-3'}`}>
          <button
            type="button"
            onClick={event => {
              event.stopPropagation();
              if (item.link) onOpen(item.link, item.openNewTab);
            }}
            aria-label={`Open ${item.title}`}
            className={`inline-flex w-full items-center justify-center rounded-full bg-gradient-to-r from-[#FF007A] to-[#FF1F8B] font-bold tracking-wide text-white shadow-[0_6px_16px_-4px_rgba(255,0,122,0.4)] transition-all duration-300 hover:-translate-y-0.5 hover:from-[#E6006E] hover:to-[#FF0A7E] active:translate-y-0 ${compactMobile ? 'gap-1.5 px-2.5 py-1 text-[10px] sm:gap-2 sm:px-4 sm:py-1.5 sm:text-[11.5px]' : 'gap-2 px-4 py-1.5 text-[11.5px]'}`}
          >
            <Eye size={compactMobile ? 12 : 14} className="shrink-0" />
            <span className="truncate">{item.footerLabel}</span>
          </button>
        </div>
      </div>
    </article>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * Design 2 (Brand-New #1): 3D Flyer & Poster Stage
 * Purpose-built for vertical posters/flyers & service graphics — uniform 3:4 height,
 * 100% zero-crop display, 3D layered offset back-plate box, & architectural split CTA.
 * ─────────────────────────────────────────────────────────────────────────── */
const FlyerPoster3DCard: React.FC<{
  item: ProjectShowcaseItem;
  index: number;
  autoplay: boolean;
  intervalMs: number;
  aspectClass: string;
  compactMobile?: boolean;
  onOpen: (link: string, openNewTab?: boolean) => void;
}> = ({ item, index, autoplay, intervalMs, aspectClass, compactMobile = false, onOpen }) => {
  const photos = item.photos;
  const [photoIndex] = useCardPhotoCycle(photos.length, autoplay, intervalMs, index);
  const activePhoto = photos[photoIndex] || photos[0] || '';

  return (
    <div className="group relative h-full pb-2 pr-1.5 sm:pb-2.5 sm:pr-2">
      {/* 3D Layered Offset Back-Plate (physical poster-board depth) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1.5 bottom-0.5 top-2 rounded-[22px] bg-gradient-to-br from-orange-200/85 via-amber-100/75 to-slate-200/85 ring-1 ring-orange-300/45 transition-transform duration-300 group-hover:translate-x-1 group-hover:translate-y-1 sm:rounded-[26px]"
      />

      <article
        onClick={() => item.link && onOpen(item.link, item.openNewTab)}
        className={`relative z-10 flex h-full flex-col overflow-hidden rounded-[20px] bg-white ring-1 ring-slate-200/90 shadow-[0_14px_30px_-14px_rgba(15,23,42,0.2)] transition-all duration-300 group-hover:-translate-y-1 group-hover:shadow-[0_24px_46px_-16px_rgba(234,88,12,0.24)] sm:rounded-[24px] ${item.link ? 'cursor-pointer' : ''}`}
      >
        {/* Flush Media Stage */}
        <div className={`relative ${aspectClass} w-full shrink-0 overflow-hidden bg-slate-100`}>
          {activePhoto ? (
            <img
              src={activePhoto}
              alt={item.title}
              loading={index < 4 ? 'eager' : 'lazy'}
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-orange-50 via-white to-slate-100 text-slate-300">
              <Layers size={32} />
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Poster Preview</span>
            </div>
          )}
        </div>

        {/* Clean Flush CTA */}
        <div className={`flex flex-1 flex-col border-t border-slate-100 bg-white ${compactMobile ? 'p-2.5 sm:p-3.5' : 'p-3.5'}`}>
          <h3 className={`line-clamp-2 font-black leading-snug tracking-tight text-slate-950 transition-colors group-hover:text-orange-600 ${compactMobile ? 'text-[11.5px] sm:text-[14px]' : 'text-[14px]'}`}>
            {item.title}
          </h3>

          {item.description && (
            <p className={`mt-1 line-clamp-2 leading-relaxed text-slate-500 ${compactMobile ? 'hidden sm:block sm:text-[11.5px]' : 'text-[11.5px]'}`}>
              {item.description}
            </p>
          )}

          <div className={`mt-auto ${compactMobile ? 'pt-2 sm:pt-3' : 'pt-3'}`}>
            <button
              type="button"
              onClick={event => {
                event.stopPropagation();
                if (item.link) onOpen(item.link, item.openNewTab);
              }}
              aria-label={`Open ${item.title}`}
              className={`group/btn flex w-full items-center justify-between rounded-xl bg-slate-950 text-white shadow-[0_6px_16px_-8px_rgba(15,23,42,0.5)] transition-all duration-300 hover:bg-orange-600 hover:shadow-[0_10px_20px_-8px_rgba(234,88,12,0.5)] ${compactMobile ? 'px-2.5 py-1 text-[10px] sm:px-3.5 sm:py-1.5 sm:text-[11.5px]' : 'px-3.5 py-1.5 text-[11.5px]'}`}
            >
              <span className="truncate font-extrabold tracking-wide">{item.footerLabel}</span>
              <span className={`flex shrink-0 items-center justify-center rounded-lg bg-orange-500 text-white transition-transform duration-300 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5 group-hover/btn:bg-white group-hover/btn:text-orange-600 ${compactMobile ? 'h-4 w-4 sm:h-5 sm:w-5' : 'h-5 w-5'}`}>
                <ArrowUpRight size={compactMobile ? 11 : 13} />
              </span>
            </button>
          </div>
        </div>
      </article>
    </div>
  );
};

/* ───────────────────────────────────────────────────────────────────────────
 * Design 3 (Brand-New #2): 3D Glass Editorial Deck
 * Completely distinct asymmetric sculpted dark-glass frame, luminous top accent,
 * interactive manual slide switcher dots, and frosted-to-gradient morphing CTA.
 * ─────────────────────────────────────────────────────────────────────────── */
const EditorialSpotlightCard: React.FC<{
  item: ProjectShowcaseItem;
  index: number;
  autoplay: boolean;
  intervalMs: number;
  aspectClass: string;
  compactMobile?: boolean;
  onOpen: (link: string, openNewTab?: boolean) => void;
}> = ({ item, index, autoplay, intervalMs, aspectClass, compactMobile = false, onOpen }) => {
  const photos = item.photos;
  const [photoIndex] = useCardPhotoCycle(photos.length, autoplay, intervalMs, index);
  const activePhoto = photos[photoIndex] || photos[0] || '';

  return (
    <article
      onClick={() => item.link && onOpen(item.link, item.openNewTab)}
      className={`group relative flex h-full flex-col overflow-hidden rounded-bl-xl rounded-br-[24px] rounded-tl-[24px] rounded-tr-xl bg-gradient-to-b from-slate-900 via-[#0f172a] to-slate-950 text-white shadow-[0_18px_38px_-16px_rgba(15,23,42,0.52)] ring-1 ring-white/10 transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[0_26px_52px_-16px_rgba(234,88,12,0.34)] hover:ring-orange-400/40 sm:rounded-br-[28px] sm:rounded-tl-[28px] ${item.link ? 'cursor-pointer' : ''}`}
    >
      {/* Luminous Top Accent Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-orange-500/80 to-transparent opacity-70 transition-opacity duration-300 group-hover:opacity-100"
      />

      {/* Clean Flush Media Viewport */}
      <div className={compactMobile ? 'p-1.5 pb-0 sm:p-2.5 sm:pb-0' : 'p-2.5 pb-0'}>
        <div className={`relative ${aspectClass} w-full overflow-hidden rounded-bl-lg rounded-br-[16px] rounded-tl-[16px] rounded-tr-lg bg-slate-950 ring-1 ring-white/10`}>
          {activePhoto ? (
            <img
              src={activePhoto}
              alt={item.title}
              loading={index < 4 ? 'eager' : 'lazy'}
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950 text-slate-600">
              <Layers size={28} />
            </div>
          )}
        </div>
      </div>

      {/* Editorial Typography & Frosted Morphing Action Bar */}
      <div className={`flex flex-1 flex-col ${compactMobile ? 'p-2.5 sm:p-4' : 'p-4'}`}>
        <div className="mb-1 flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
          <span className="truncate text-[9px] font-extrabold uppercase tracking-[0.14em] text-orange-300/90 sm:text-[10px]">
            {item.category}
          </span>
        </div>

        <h3 className={`line-clamp-2 font-black leading-snug tracking-tight text-white transition-colors group-hover:text-orange-300 ${compactMobile ? 'text-[12.5px] sm:text-[15px]' : 'text-[15px]'}`}>
          {item.title}
        </h3>

        {item.description && (
          <p className={`mt-1 line-clamp-2 leading-relaxed text-slate-300/80 ${compactMobile ? 'text-[10px] sm:text-xs' : 'text-xs'}`}>
            {item.description}
          </p>
        )}

        <div className={`mt-auto border-t border-white/10 ${compactMobile ? 'pt-2.5 mt-2.5 sm:pt-3.5 sm:mt-3.5' : 'pt-3.5 mt-3.5'}`}>
          <button
            type="button"
            onClick={event => {
              event.stopPropagation();
              if (item.link) onOpen(item.link, item.openNewTab);
            }}
            aria-label={`Open ${item.title}`}
            className={`group/cta flex w-full items-center justify-between rounded-full border border-white/15 bg-white/[0.08] font-extrabold tracking-wide text-white backdrop-blur-md transition-all duration-300 hover:border-orange-400/70 hover:bg-gradient-to-r hover:from-orange-500 hover:to-amber-500 hover:shadow-[0_10px_24px_-6px_rgba(249,115,22,0.55)] ${compactMobile ? 'px-3 py-1.5 text-[10.5px] sm:px-4 sm:py-2 sm:text-xs' : 'px-4 py-2 text-xs'}`}
          >
            <span className="truncate">{item.footerLabel}</span>
            <ArrowRight size={compactMobile ? 13 : 15} className="shrink-0 transition-transform duration-300 group-hover/cta:translate-x-1" />
          </button>
        </div>
      </div>
    </article>
  );
};

export const ActionProjectGadget: React.FC<{
  config: ProjectGadgetConfig;
  onNavigate?: (page: Page) => void;
}> = ({ config, onNavigate }) => {
  const { onNavigatePath } = useNavigation();
  const isMobile = useIsMobileViewport();
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [liveItems, setLiveItems] = useState<ProjectShowcaseItem[]>([]);

  const sourceMode = config.sourceMode || 'live-projects';
  const designStyle = normalizeProjectGadgetDesignStyle(config.designStyle);
  const photoFraming = normalizeProjectGadgetPhotoFraming(config.photoFraming);
  const aspectClass = resolveAspectClass(designStyle, photoFraming);
  const mobileLayout = normalizeMobileLayout(config.mobile, DEFAULT_PROJECT_MOBILE_LAYOUT, [1, 2]);
  const compactMobile = mobileLayout.columns >= 2 || mobileLayout.mode === 'slider';
  const cards = projectGadgetVisibleCards(config);

  useEffect(() => {
    setMobileExpanded(false);
  }, [config.id, mobileLayout.columns, mobileLayout.rows, mobileLayout.mode]);

  useEffect(() => {
    if (sourceMode !== 'live-projects') return;
    let active = true;

    const loadLiveProjects = async () => {
      try {
        const selectedIds = config.selectedProjectIds || [];
        if (!selectedIds.length) {
          if (active) setLiveItems([]);
          return;
        }
        const page = await projectRepository.list();
        const published = page.items.filter(item => item.status === 'PUBLISHED');
        const ordered = selectedIds
          .map(id => published.find(item => item.id === id))
          .filter((item): item is ProjectRecord => Boolean(item));
        const bounded = ordered.slice(0, config.maxItems || config.columns || 4);

        const itemsWithGalleries = await Promise.all(
          bounded.map(async (project): Promise<ProjectShowcaseItem> => {
            const photoUrls: string[] = [];
            if (project.cover) photoUrls.push(mediaVariantUrl(project.cover, 'card'));
            for (const img of project.images) {
              const url = mediaVariantUrl(img, 'card');
              if (url && !photoUrls.includes(url)) photoUrls.push(url);
            }
            if (project.albums.length > 0) {
              const albumPages = await Promise.all(
                project.albums.slice(0, 2).map(album => galleryRepository.listItems(album.id, 10).catch(() => ({ items: [] }))),
              );
              for (const albumPage of albumPages) {
                for (const entry of albumPage.items) {
                  const url = entry.file ? mediaVariantUrl(entry.file, 'card') : entry.externalUrl || '';
                  if (url && !photoUrls.includes(url)) photoUrls.push(url);
                }
              }
            }
            const isMed = project.kind === 'MEDICAL_SUPPORT';
            return {
              id: project.id,
              category: isMed ? 'Healthcare' : 'Community',
              meta: '',
              title: project.title,
              description: project.description.trim(),
              footerLabel: 'View Project',
              photos: photoUrls.slice(0, 12),
              link: isMed ? Page.MEDICAL_SUPPORT : `/projects/${project.slug}`,
            };
          }),
        );

        if (active) setLiveItems(itemsWithGalleries);
      } catch {
        if (active) setLiveItems([]);
      }
    };

    void loadLiveProjects();
    window.addEventListener('prio-projects-changed', loadLiveProjects);
    return () => {
      active = false;
      window.removeEventListener('prio-projects-changed', loadLiveProjects);
    };
  }, [sourceMode, config.selectedProjectIds, config.maxItems, config.columns]);

  const openLink = (link: string, openNewTab = false) => {
    const value = link.trim();
    if (!value) return;
    if (isPage(value)) {
      onNavigate?.(value);
      return;
    }
    if (value.startsWith('/') && !openNewTab) {
      onNavigatePath(value);
      return;
    }
    if (openNewTab) window.open(value, '_blank', 'noopener,noreferrer');
    else window.location.assign(value);
  };

  // Unified items pipeline across ALL 3 showcase designs (never drops selected live projects)
  const items: ProjectShowcaseItem[] = sourceMode === 'live-projects'
    ? liveItems
    : cards.map(card => ({
        id: card.id,
        category: card.id === 'medical-support' ? 'Healthcare' : 'Service',
        meta: card.buttonLink ? '• Active Programme' : '• Upcoming',
        title: card.projectName,
        description: card.description,
        footerLabel: card.buttonLabel || 'View Project',
        photos: card.imageUrl && card.imageUrl.trim() ? [card.imageUrl] : [],
        link: card.buttonLink,
        openNewTab: card.openNewTab,
      }));

  if (!items.length) return null;

  const effectiveCols = Math.max(1, Math.min(config.columns, items.length));
  const mobColsClass = mobileGridColsClass(mobileLayout.columns);
  const balancedGridClass =
    effectiveCols === 1 ? 'grid-cols-1 max-w-sm mx-auto' :
    effectiveCols === 2 ? `${mobColsClass} sm:grid-cols-2 max-w-3xl mx-auto` :
    `${mobColsClass} sm:grid-cols-2 ${gridClass[effectiveCols as ProjectGadgetConfig['columns']]}`;

  const useMobileSlider = isMobile && mobileLayout.mode === 'slider' && items.length > 1;
  const mobileLimit = isMobile && !mobileExpanded && mobileLayout.mode === 'grid'
    ? mobileItemBudget(mobileLayout.columns, mobileLayout.rows, items.length)
    : items.length;
  const visibleItems = items.slice(0, mobileLimit);
  const hasHiddenMobileItems = isMobile && mobileLayout.mode === 'grid' && items.length > mobileItemBudget(mobileLayout.columns, mobileLayout.rows, items.length);

  const autoplay = config.galleryAutoplay !== false;
  const intervalMs = config.galleryIntervalMs ?? 3500;

  const renderCard = (item: ProjectShowcaseItem, idx: number) => {
    const commonProps = {
      item,
      index: idx,
      autoplay,
      intervalMs,
      aspectClass,
      compactMobile,
      onOpen: openLink,
    };

    if (designStyle === 'flyer-poster-3d') {
      return <FlyerPoster3DCard key={item.id} {...commonProps} />;
    }
    if (designStyle === 'editorial-spotlight') {
      return <EditorialSpotlightCard key={item.id} {...commonProps} />;
    }
    return <OverlapGalleryCard key={item.id} {...commonProps} />;
  };

  const sectionBgClass =
    designStyle === 'editorial-spotlight'
      ? 'bg-gradient-to-b from-slate-100/70 via-white to-slate-50/70'
      : designStyle === 'flyer-poster-3d'
        ? 'bg-gradient-to-b from-orange-50/35 via-white to-slate-50/60'
        : 'bg-slate-50/50';

  const sectionHeadingText = (config.sectionHeading ?? 'Our Latest Projects').trim();

  return (
    <section className={`relative z-20 w-full pt-2 pb-4 sm:pt-3 sm:pb-6 ${sectionBgClass}`}>
      <div className="mx-auto w-full max-w-[1400px] px-2 sm:px-6 lg:px-8">
        {sectionHeadingText && (
          <div className="mb-2 text-center sm:mb-3">
            <h2 className="text-[17px] font-black tracking-tight sm:text-[22px]">
              {renderStyledSectionHeading(sectionHeadingText)}
            </h2>
            <div aria-hidden="true" className="mx-auto mt-1 flex items-center justify-center">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
              <span className="h-[1.5px] w-20 bg-gradient-to-r from-rose-500 via-orange-400 to-rose-500 sm:w-28" />
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
            </div>
          </div>
        )}

        {useMobileSlider ? (
          <MobileSwipeCarousel
            columns={mobileLayout.columns}
            gapClass={designStyle === 'flyer-poster-3d' ? 'gap-2.5' : 'gap-2'}
            ariaLabel={config.name}
          >
            {items.map((item, idx) => renderCard(item, idx))}
          </MobileSwipeCarousel>
        ) : (
          <>
            <div className={`grid items-stretch ${designStyle === 'flyer-poster-3d' ? 'gap-2.5 sm:gap-5' : 'gap-2 sm:gap-4'} ${balancedGridClass}`}>
              {visibleItems.map((item, idx) => renderCard(item, idx))}
            </div>
            {hasHiddenMobileItems && (
              <div className="mt-3.5 flex justify-center md:hidden">
                <button
                  type="button"
                  onClick={() => setMobileExpanded(prev => !prev)}
                  className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-[11px] font-extrabold text-slate-700 shadow-sm transition hover:border-orange-300 hover:text-orange-600"
                >
                  {mobileExpanded ? 'Show less' : `View all ${items.length} projects`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};

export const HomeActionProject: React.FC<{
  instanceId?: string;
  config?: ProjectGadgetConfig | null;
  onNavigate: (page: Page) => void;
}> = ({ instanceId, config: providedConfig, onNavigate }) => {
  const [fetchedConfig, setFetchedConfig] = useState<ProjectGadgetConfig | null>(null);
  useEffect(() => {
    if (providedConfig !== undefined) return;
    let mounted = true;
    const load = () => projectGadgetService.get(instanceId).then(value => {
      if (mounted) setFetchedConfig(value);
    }).catch(() => {
      if (mounted) setFetchedConfig(null);
    });
    void load();
    window.addEventListener(projectGadgetChangeEvent, load);
    return () => {
      mounted = false;
      window.removeEventListener(projectGadgetChangeEvent, load);
    };
  }, [instanceId, providedConfig]);
  const activeConfig = providedConfig !== undefined ? providedConfig : fetchedConfig;
  return activeConfig?.status === 'active' ? <ActionProjectGadget config={activeConfig} onNavigate={onNavigate}/> : null;
};
