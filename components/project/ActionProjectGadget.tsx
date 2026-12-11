import React, { useEffect, useState } from 'react';
import { Clock, Eye, Layers, Sparkles } from 'lucide-react';
import { Page } from '../../types';
import { useNavigation } from '../../lib/NavigationContext';
import {
  DEFAULT_PROJECT_MOBILE_LAYOUT,
  projectGadgetVisibleCards,
  type ProjectGadgetConfig,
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

interface OverlapCardItem {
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

const OverlapGalleryCard: React.FC<{
  item: OverlapCardItem;
  index: number;
  autoplay: boolean;
  intervalMs: number;
  compactMobile?: boolean;
  onOpen: (link: string, openNewTab?: boolean) => void;
}> = ({ item, index, autoplay, intervalMs, compactMobile = false, onOpen }) => {
  const [photoIndex, setPhotoIndex] = useState(0);
  const photos = item.photos;

  useEffect(() => {
    setPhotoIndex(0);
  }, [photos.length]);

  useEffect(() => {
    if (!autoplay || photos.length <= 1) return;
    let intervalId: ReturnType<typeof setInterval> | undefined;
    const delayId = setTimeout(() => {
      intervalId = setInterval(() => {
        setPhotoIndex(prev => (prev + 1) % photos.length);
      }, intervalMs);
    }, (index % 4) * 350);
    return () => {
      clearTimeout(delayId);
      if (intervalId) clearInterval(intervalId);
    };
  }, [autoplay, photos.length, intervalMs, index]);

  const activePhoto = photos[photoIndex] || photos[0] || '';

  return (
    <article
      onClick={() => item.link && onOpen(item.link, item.openNewTab)}
      className={`group flex h-full flex-col overflow-hidden rounded-2xl bg-white shadow-[0_8px_24px_-12px_rgba(15,23,42,0.12)] ring-1 ring-slate-200/80 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_16px_34px_-12px_rgba(15,23,42,0.18)] ${item.link ? 'cursor-pointer' : ''}`}
    >
      {/* Top Image Frame with Moving Project Gallery (Compact & Zero Crop) */}
      <div className="relative aspect-[16/10] w-full shrink-0 overflow-hidden bg-slate-100 pb-4">
        {activePhoto ? (
          <>
            <img
              src={activePhoto}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-xl"
            />
            <img
              src={activePhoto}
              alt={item.title}
              loading={index < 4 ? 'eager' : 'lazy'}
              decoding="async"
              className="relative z-[1] h-full w-full object-contain p-1.5 transition-transform duration-700 group-hover:scale-[1.03]"
            />
          </>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-orange-50/40 text-slate-300">
            <Layers size={30} />
          </div>
        )}
        {photos.length > 1 && (
          <div className="pointer-events-none absolute right-2.5 top-2.5 z-[2] flex items-center gap-1 rounded-full bg-slate-900/65 px-2 py-0.5 backdrop-blur-sm">
            {photos.slice(0, 5).map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-300 ${idx === photoIndex % Math.min(5, photos.length) ? 'w-3.5 bg-white' : 'w-1.5 bg-white/45'}`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Equal-Height Overlapping White Card (Flush with Image Width) */}
      <div className={`relative z-10 flex flex-1 flex-col rounded-t-2xl bg-white shadow-[0_-6px_18px_-8px_rgba(15,23,42,0.08)] ${compactMobile ? '-mt-3 px-2.5 pb-2.5 pt-2.5 sm:-mt-4 sm:px-4 sm:pb-3.5 sm:pt-3.5' : '-mt-4 px-4 pb-3.5 pt-3.5'}`}>
        <h3 className={`line-clamp-2 font-extrabold leading-snug tracking-tight text-slate-900 transition-colors group-hover:text-orange-600 ${compactMobile ? 'text-[12.5px] sm:text-[15px]' : 'text-[15px]'}`}>
          {item.title}
        </h3>

        {item.description && (
          <p className={`mt-1 line-clamp-2 leading-relaxed text-slate-500 ${compactMobile ? 'text-[10.5px] sm:text-xs' : 'text-xs'}`}>
            {item.description}
          </p>
        )}

        <div className={`mt-auto flex justify-center ${compactMobile ? 'pt-2.5 sm:pt-3.5' : 'pt-3.5'}`}>
          <button
            type="button"
            onClick={event => {
              event.stopPropagation();
              if (item.link) onOpen(item.link, item.openNewTab);
            }}
            aria-label={`Open ${item.title}`}
            className={`inline-flex w-full max-w-[210px] items-center justify-center rounded-full bg-gradient-to-r from-[#FF007A] to-[#FF1F8B] font-extrabold tracking-wide text-white shadow-[0_10px_24px_-4px_rgba(255,0,122,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:from-[#E6006E] hover:to-[#FF0A7E] hover:shadow-[0_14px_28px_-4px_rgba(255,0,122,0.6)] active:translate-y-0 ${compactMobile ? 'gap-1.5 px-3 py-1.5 text-[10.5px] sm:gap-2 sm:px-5 sm:py-2.5 sm:text-xs' : 'gap-2 px-5 py-2.5 text-xs'}`}
          >
            <Eye size={compactMobile ? 13 : 15} className="shrink-0" />
            <span className="truncate">{item.footerLabel}</span>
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
  const [liveItems, setLiveItems] = useState<OverlapCardItem[]>([]);
  const sourceMode = config.sourceMode || 'manual';
  const designStyle = config.designStyle || 'classic-action';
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
          bounded.map(async (project): Promise<OverlapCardItem> => {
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

  if (designStyle === 'overlap-gallery') {
    const items: OverlapCardItem[] = sourceMode === 'live-projects'
      ? liveItems
      : cards.map(card => ({
          id: card.id,
          category: card.id === 'medical-support' ? 'Healthcare' : 'Project',
          meta: card.buttonLink ? '• Active Programme' : '• Upcoming',
          title: card.projectName,
          description: card.description,
          footerLabel: card.buttonLabel || 'View Project',
          photos: card.imageUrl ? [card.imageUrl] : [],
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

    return (
      <section className="relative z-20 w-full bg-slate-50/50 py-3.5 sm:py-6">
        <div className="mx-auto w-full max-w-[1400px] px-3 sm:px-6 lg:px-8">
          {useMobileSlider ? (
            <MobileSwipeCarousel columns={mobileLayout.columns} gapClass="gap-2.5" ariaLabel={config.name}>
              {items.map((item, idx) => (
                <OverlapGalleryCard
                  key={item.id}
                  item={item}
                  index={idx}
                  autoplay={config.galleryAutoplay !== false}
                  intervalMs={config.galleryIntervalMs ?? 3500}
                  compactMobile={compactMobile}
                  onOpen={openLink}
                />
              ))}
            </MobileSwipeCarousel>
          ) : (
            <>
              <div className={`grid items-stretch gap-2.5 sm:gap-5 ${balancedGridClass}`}>
                {visibleItems.map((item, idx) => (
                  <OverlapGalleryCard
                    key={item.id}
                    item={item}
                    index={idx}
                    autoplay={config.galleryAutoplay !== false}
                    intervalMs={config.galleryIntervalMs ?? 3500}
                    compactMobile={compactMobile}
                    onOpen={openLink}
                  />
                ))}
              </div>
              {hasHiddenMobileItems && (
                <div className="mt-3 flex justify-center md:hidden">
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
  }

  if (!cards.length) return null;

  const classicMobColsClass = mobileGridColsClass(mobileLayout.columns);
  const classicUseSlider = isMobile && mobileLayout.mode === 'slider' && cards.length > 1;
  const classicMobileLimit = isMobile && !mobileExpanded && mobileLayout.mode === 'grid'
    ? mobileItemBudget(mobileLayout.columns, mobileLayout.rows, cards.length)
    : cards.length;
  const visibleClassicCards = cards.slice(0, classicMobileLimit);
  const hasHiddenClassic = isMobile && mobileLayout.mode === 'grid' && cards.length > mobileItemBudget(mobileLayout.columns, mobileLayout.rows, cards.length);

  const renderClassicCard = (card: (typeof cards)[number], idx: number) => {
            const isMedical = card.id === 'medical-support' || /free prescription/i.test(card.projectName) || card.buttonLink.trim() === Page.MEDICAL_SUPPORT;
            const isComingSoon = !isMedical || !card.buttonLink.trim() || /coming soon/i.test(card.buttonLabel);
            const displayTitle = isMedical ? 'Free Prescription Drug' : 'Coming Soon';
            const displayDescription = isMedical
              ? (card.description || 'A community health initiative providing medical support and prescription assistance.')
              : 'Exciting new community project in development. Full program details will be announced soon.';

            return (
              <article
                key={card.id}
                className={`group relative flex h-full flex-col overflow-hidden border bg-white transition-all duration-300 hover:-translate-y-1.5 ${
                  compactMobile ? 'min-h-[220px] rounded-2xl sm:min-h-[300px] sm:rounded-[24px]' : 'min-h-[300px] rounded-[24px]'
                } ${
                  isMedical
                    ? 'border-orange-200/90 shadow-[0_12px_36px_-10px_rgba(234,88,12,0.14)] hover:shadow-[0_22px_50px_-10px_rgba(234,88,12,0.22)] ring-1 ring-orange-500/10'
                    : 'border-slate-100 shadow-[0_8px_30px_rgb(0,0,0,0.04)] hover:shadow-[0_20px_45px_rgb(0,0,0,0.09)]'
                }`}
              >
                {/* Visual Header */}
                {card.imageUrl && isMedical && !card.imageUrl.includes('unsplash') ? (
                  <div className={`relative w-full shrink-0 overflow-hidden bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 flex items-center justify-center ${compactMobile ? 'h-24 p-2 sm:h-36 sm:p-3' : 'h-36 p-3'}`}>
                    <img
                      src={card.imageUrl}
                      alt={displayTitle}
                      className="h-full w-auto max-w-[92%] object-contain drop-shadow-2xl transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute top-2 right-2 sm:top-3 sm:right-3">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[8px] sm:text-[9px] font-black tracking-wide text-white uppercase shadow-md shadow-emerald-500/30">
                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                        Active
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className={`relative w-full shrink-0 overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 flex flex-col justify-between ${compactMobile ? 'h-24 p-2.5 sm:h-36 sm:p-4' : 'h-36 p-4'}`}>
                    <div className="absolute -top-10 -right-10 h-28 w-28 rounded-full bg-orange-500/10 blur-xl pointer-events-none" />
                    
                    {/* Top Row: Index and Coming Soon Pill */}
                    <div className="relative z-10 flex items-center justify-between gap-1">
                      <span className="text-[9px] sm:text-[11px] font-black tracking-wider text-orange-400 uppercase font-mono">
                        PRJ-0{idx + 1}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/10 backdrop-blur-md border border-white/10 px-2 py-0.5 text-[8px] sm:text-[9px] font-extrabold tracking-wider text-amber-300 uppercase shadow-sm">
                        <Sparkles size={8} className="text-amber-300" />
                        Soon
                      </span>
                    </div>

                    {/* Center Icon & Watermark Number */}
                    <div className="relative z-10 flex items-center justify-between mt-auto">
                      <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-orange-400 shadow-inner group-hover:bg-orange-500 group-hover:text-white transition-all duration-300">
                        <Layers size={compactMobile ? 15 : 18} />
                      </div>
                      <span className="text-2xl sm:text-3xl font-black text-white/10 select-none tracking-tighter">
                        0{idx + 1}
                      </span>
                    </div>
                  </div>
                )}

                {/* Content Body */}
                <div className={`flex flex-1 flex-col ${compactMobile ? 'p-2.5 sm:p-5' : 'p-5'}`}>
                  <div className="mb-1.5 sm:mb-2">
                    <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-widest block mb-0.5 sm:mb-1 ${
                      isMedical ? 'text-emerald-600' : 'text-orange-500'
                    }`}>
                      {isMedical ? 'Healthcare' : 'Upcoming'}
                    </span>
                    <h3 className={`font-black leading-tight tracking-tight transition-colors line-clamp-2 ${compactMobile ? 'text-xs sm:text-base' : 'text-base'} ${
                      isMedical ? 'text-slate-900 group-hover:text-orange-600' : 'text-slate-900 group-hover:text-orange-500'
                    }`}>
                      {displayTitle}
                    </h3>
                  </div>

                  <p className={`line-clamp-2 sm:line-clamp-3 font-normal leading-relaxed text-slate-500 mb-3 sm:mb-4 ${compactMobile ? 'text-[10.5px] sm:text-xs' : 'text-xs'}`}>
                    {displayDescription}
                  </p>

                  {/* Footer / CTA Action */}
                  <div className="mt-auto pt-2.5 sm:pt-3 border-t border-slate-100">
                    {isComingSoon ? (
                      <div className="w-full py-1.5 sm:py-2.5 px-2 sm:px-3 rounded-xl bg-slate-50 border border-slate-200/60 text-slate-400 font-bold text-[10px] sm:text-[11px] flex items-center justify-center gap-1 tracking-wide select-none">
                        <Clock size={11} className="text-slate-400" />
                        <span>Coming Soon</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openLink(card.buttonLink, card.openNewTab)}
                        className={`mx-auto flex w-full max-w-[210px] items-center justify-center rounded-full bg-gradient-to-r from-[#FF007A] to-[#FF1F8B] font-extrabold tracking-wide text-white shadow-[0_10px_24px_-4px_rgba(255,0,122,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:from-[#E6006E] hover:to-[#FF0A7E] hover:shadow-[0_14px_28px_-4px_rgba(255,0,122,0.6)] ${compactMobile ? 'gap-1.5 px-3 py-1.5 text-[10.5px] sm:gap-2 sm:px-5 sm:py-2.5 sm:text-xs' : 'gap-2 px-5 py-2.5 text-xs'}`}
                      >
                        <Eye size={compactMobile ? 13 : 15} className="shrink-0" />
                        <span className="truncate">{card.buttonLabel || 'View Project'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
  };

  return (
    <section className="relative z-20 w-full py-4 sm:py-8 bg-slate-50/60">
      <div className="mx-auto w-full max-w-[1400px] px-3 sm:px-6 lg:px-8">
        {classicUseSlider ? (
          <MobileSwipeCarousel columns={mobileLayout.columns} gapClass="gap-2.5" ariaLabel={config.name}>
            {cards.map((card, idx) => renderClassicCard(card, idx))}
          </MobileSwipeCarousel>
        ) : (
          <>
            <div className={`grid ${classicMobColsClass} gap-2.5 sm:gap-5 sm:grid-cols-2 ${gridClass[config.columns]}`}>
              {visibleClassicCards.map((card, idx) => renderClassicCard(card, idx))}
            </div>
            {hasHiddenClassic && (
              <div className="mt-3 flex justify-center md:hidden">
                <button
                  type="button"
                  onClick={() => setMobileExpanded(prev => !prev)}
                  className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-[11px] font-extrabold text-slate-700 shadow-sm transition hover:border-orange-300 hover:text-orange-600"
                >
                  {mobileExpanded ? 'Show less' : `View all ${cards.length} projects`}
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
