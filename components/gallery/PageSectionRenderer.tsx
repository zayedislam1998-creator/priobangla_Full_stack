import React, { useEffect, useRef, useState, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Film, Grid, Play, X, ZoomIn } from 'lucide-react';
import type { PageSection } from '../../services/pageSectionService';
import { galleryRepository } from '../../services/galleryRepository';
import { mediaRepository } from '../../services/mediaRepository';
import { mediaVariantUrl } from '../../services/mediaVariants';
import SectionHeader from '../ui/SectionHeader';
import { useAutoplayPermission } from './DisplayRuntime';
import { mobileGridColsClass, mobileItemBudget, normalizeMobileLayout } from '../../domain/mobileLayout';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { MobileSwipeCarousel } from '../ui/MobileSwipeCarousel';
import { ScrollableTabStrip } from '../ui/ScrollableTabStrip';
import { videoAspectClass } from './aspectRatios';

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

interface ResolvedItem {
  id: string;
  url: string;
  type: 'video' | 'photo';
  caption?: string;
}

interface VideoLinkMeta {
  title?: string;
  authorName?: string;
  thumbnailUrl?: string;
}

// ─────────────────────────────────────────────
// Video helpers
// ─────────────────────────────────────────────

const getYoutubeId = (url: string): string | null => {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|\/v\/|watch\?v=|embed\/)([^#&?]{11})/);
  return m ? m[1] : null;
};

const getThumbnail = (url: string): string => {
  const ytId = getYoutubeId(url);
  if (ytId) return `https://img.youtube.com/vi/${ytId}/mqdefault.jpg`;
  return '';
};

const getEmbedUrl = (url: string): string => {
  if (!url) return '';
  if (url.includes('embed/')) return url;
  const ytId = getYoutubeId(url);
  if (ytId) return `https://www.youtube.com/embed/${ytId}?autoplay=1`;
  if (url.includes('facebook.com'))
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&t=0`;
  return url;
};

// ─────────────────────────────────────────────
// Media resolution hook — simple, no manifest
// ─────────────────────────────────────────────

const MAX_SECTION_MEDIA_ITEMS = 36;
const MEDIA_CACHE_KEY = (id: string) => `prio-ps-media-v2:${id}`;

function useResolvedMedia(section: PageSection | null) {
  const [items, setItems] = useState<ResolvedItem[]>(() => {
    if (!section) return [];
    try { return JSON.parse(localStorage.getItem(MEDIA_CACHE_KEY(section.id)) ?? '[]') as ResolvedItem[]; }
    catch { return []; }
  });
  const [loading, setLoading] = useState(true);
  const liveRef = useRef(true);

  useEffect(() => {
    liveRef.current = true;
    setLoading(true);

    if (!section) { setLoading(false); return; }

    const deps = `${section.id}|${section.albumIds.join(',')}|${section.fileIds.join(',')}|${section.videoUrls.join(',')}`;

    const resolve = async () => {
      const result: ResolvedItem[] = [];

      // 1. Direct video/image URLs
      section.videoUrls.forEach((url, i) => {
        result.push({ id: `url-${i}`, url, type: 'video' });
      });

      // 2. Direct file references
      if (section.fileIds.length) {
        const directFileIds = section.fileIds.slice(0, MAX_SECTION_MEDIA_ITEMS);
        const filesById = new Map((await mediaRepository.getFilesByIds(directFileIds)).map(file => [file.id, file]));
        directFileIds.forEach(fileId => {
          const file = filesById.get(fileId);
          if (!file) return;
          result.push({
            id: file.id,
            url: mediaVariantUrl(file, 'card'),
            type: file.type === 'video' ? 'video' : 'photo',
          });
        });
      }

      // 3. Album items — fetch each album in parallel, then resolve file IDs in one batched query.
      const remaining = Math.max(0, MAX_SECTION_MEDIA_ITEMS - result.length);
      if (remaining && section.albumIds.length) {
        const pages = await Promise.all(section.albumIds.map(async albumId => {
          try { return await galleryRepository.listItems(albumId, remaining); }
          catch { return null; }
        }));
        const albumItems = pages.flatMap(page => page?.items || []).slice(0, remaining);
        const filesById = new Map((await mediaRepository.getFilesByIds(
          albumItems.flatMap(item => item.fileId ? [item.fileId] : []),
        )).map(file => [file.id, file]));
        albumItems.forEach(item => {
          if (item.externalUrl) {
            result.push({ id: item.id, url: item.externalUrl, type: 'video', caption: item.caption });
            return;
          }
          const file = item.fileId ? filesById.get(item.fileId) : null;
          if (file) {
            result.push({
              id: file.id,
              url: mediaVariantUrl(file, 'card'),
              type: file.type === 'video' ? 'video' : 'photo',
              caption: item.caption,
            });
          }
        });
      }

      if (!liveRef.current) return;

      try {
        localStorage.setItem(MEDIA_CACHE_KEY(section.id), JSON.stringify(result));
      } catch { /* storage full */ }

      setItems(result);
      setLoading(false);
    };

    resolve().catch(() => { if (liveRef.current) setLoading(false); });
    return () => { liveRef.current = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section?.id, section?.albumIds.join(','), section?.fileIds.join(','), section?.videoUrls.join(',')]);

  return { items, loading };
}

// ─────────────────────────────────────────────
// Shared: Video lightbox modal
// ─────────────────────────────────────────────

const VideoModal: React.FC<{ embedUrl: string; onClose: () => void }> = ({ embedUrl, onClose }) => (
  <AnimatePresence>
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/95 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.93 }}
        animate={{ scale: 1 }}
        exit={{ scale: 0.93 }}
        className="relative w-full max-w-5xl aspect-video rounded-2xl overflow-hidden shadow-2xl border border-white/10"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white border border-white/10 hover:bg-black transition-all hover:scale-110"
        >
          <X size={18} />
        </button>
        <iframe
          src={embedUrl}
          className="w-full h-full border-0"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </motion.div>
    </motion.div>
  </AnimatePresence>
);

// ─────────────────────────────────────────────
// Renderer: Video Gallery — Modern Playlist
// ─────────────────────────────────────────────

const TAB_ANIMATION_VARIANTS = [
  { initial: { opacity: 0, y: 40 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -40 } },
  { initial: { opacity: 0, x: 40 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -40 } },
  { initial: { opacity: 0, scale: 0.95 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 1.05 } },
  { initial: { opacity: 0, x: -40 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: 40 } },
  { initial: { opacity: 0, y: -40 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: 40 } },
];

const VideoPlaylist: React.FC<{ section: PageSection; videos: ResolvedItem[] }> = ({ section, videos }) => {
  const isTabs = section.playlistStyle === 'tabs';
  const videoAspectCls = videoAspectClass(section.aspect);
  const visibleLimit = section.visibleTabsLimit || 4;
  const tabs = (section.tabs || []).slice(0, visibleLimit);
  
  const [activeTabId, setActiveTabId] = useState(tabs.length > 0 ? tabs[0].id : 'all');
  const [selectedVideo, setSelectedVideo] = useState<ResolvedItem | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [featuredMetadata] = useState<Record<string, VideoLinkMeta>>({});
  const [featuredPage, setFeaturedPage] = useState(0);
  const featuredWheelLocked = useRef(false);
  const isMobile = useIsMobileViewport();
  const mobileLayout = normalizeMobileLayout(section.mobileLayout, { mode: 'slider', columns: 2, rows: 1 }, [1, 2]);

  const sectionRef = useRef<HTMLElement>(null);
  const autoplayAllowed = useAutoplayPermission(section.autoplay !== false, sectionRef, 0.35);

  // Auto-play tabs
  useEffect(() => {
    if (!isTabs || !section.autoPlayTabs || tabs.length <= 1 || isHovered || isPlaying || !autoplayAllowed) return;
    const interval = setInterval(() => {
      setActiveTabId(currentId => {
        const idx = tabs.findIndex(t => t.id === currentId);
        const nextIdx = (idx + 1) % tabs.length;
        return tabs[nextIdx].id;
      });
      setIsPlaying(false);
      setSelectedVideo(null);
    }, 10000); // 10s per tab
    return () => clearInterval(interval);
  }, [autoplayAllowed, isHovered, isPlaying, isTabs, section.autoPlayTabs, tabs]);

  const activeTab = tabs.find(t => t.id === activeTabId) || tabs[0];

  const tabVideos: ResolvedItem[] = useMemo(() => {
    if (!isTabs || !activeTab) return [];
    return (activeTab.videoUrls || []).map((url, i) => ({
      id: `${activeTab.id}-vid-${i}`,
      url,
      type: 'video'
    }));
  }, [isTabs, activeTab]);

  const sourceVideos = isTabs ? tabVideos : videos;
  
  const featuredVideos: ResolvedItem[] = useMemo(() => {
    return (section.featuredUrls || []).map((url, i) => ({
      id: `feat-${i}`,
      url,
      type: 'video'
    }));
  }, [section.featuredUrls]);

  const featuredPageSize = 3;
  const featuredPageCount = Math.max(1, Math.ceil(featuredVideos.length / featuredPageSize));
  const visibleFeaturedVideos = featuredVideos.slice(
    featuredPage * featuredPageSize,
    (featuredPage + 1) * featuredPageSize,
  );
  const featuredUrlKey = featuredVideos.map(video => video.url).join('|');

  useEffect(() => {
    setFeaturedPage(0);
  }, [featuredUrlKey]);

  const moveFeaturedPage = (direction: number) => {
    setFeaturedPage(current => (current + direction + featuredPageCount) % featuredPageCount);
  };

  const handleFeaturedWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (featuredPageCount <= 1 || featuredWheelLocked.current || Math.abs(event.deltaY) < 8) return;
    event.preventDefault();
    featuredWheelLocked.current = true;
    moveFeaturedPage(event.deltaY > 0 ? 1 : -1);
    window.setTimeout(() => { featuredWheelLocked.current = false; }, 320);
  };




  const max = Math.min(section.maxItems || 7, sourceVideos.length);
  const list = sourceVideos.slice(0, max);

  if (list.length === 0 && featuredVideos.length === 0) return null;

  const currentVideo = selectedVideo || featuredVideos[0] || list[0];
  const currentMeta = featuredMetadata[currentVideo.url];
  const rest = list.filter(v => v.id !== currentVideo?.id).slice(0, 4);

  const handlePlay = (video: ResolvedItem) => {
    setSelectedVideo(video);
    setIsPlaying(true);
  };

  const activeTabIndex = Math.max(0, tabs.findIndex(t => t.id === activeTabId));
  const currentVariant = TAB_ANIMATION_VARIANTS[activeTabIndex % TAB_ANIMATION_VARIANTS.length];

  return (
    <section
      ref={sectionRef}
      className="py-6 bg-[#f8f9fa]"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
        {!isTabs && (
          <SectionHeader
            title={section.title}
            align="left"
            className="mb-4"
          />
        )}

        {/* Tabs UI — single-line horizontal scroll with swipe indicators */}
        {isTabs && tabs.length > 0 && (
          <ScrollableTabStrip
            activeKey={activeTabId}
            ariaLabel={`${section.title || 'Video playlist'} tabs`}
            desktopAlign="start"
            fadeTone="slate"
            className="mb-4 sm:mb-6"
            surfaceClassName="rounded-full"
            trackClassName="gap-1.5 sm:gap-2 py-0.5"
          >
            {tabs.map(tab => {
              const isActive = tab.id === activeTabId;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  aria-selected={isActive}
                  data-tab-active={isActive ? 'true' : undefined}
                  onClick={() => {
                    setActiveTabId(tab.id);
                    setIsPlaying(false);
                    setSelectedVideo(null);
                  }}
                  className={`shrink-0 px-3.5 py-1.5 sm:px-5 sm:py-2.5 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition-all duration-300 ${
                    isActive 
                      ? 'bg-[#ea580c] text-white shadow-md shadow-[#ea580c]/30' 
                      : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </ScrollableTabStrip>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={activeTabId}
            initial={currentVariant.initial}
            animate={currentVariant.animate}
            exit={currentVariant.exit}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-stretch"
          >
            
          {/* Left: Featured Video (Custom Player & Info Panel) */}
          <div className="lg:col-span-8 flex flex-col h-full">
            <div className="relative flex w-full flex-1 flex-col md:flex-row overflow-hidden rounded-[20px] border border-slate-800 bg-slate-900 shadow-[0_12px_36px_rgba(0,0,0,0.18)] min-h-[380px] lg:min-h-[430px]">
              {/* Main Video Player Area */}
              <div className="relative aspect-video w-full flex-shrink-0 bg-black sm:w-[65%] sm:h-full sm:aspect-auto">
                {isPlaying ? (
                  <iframe
                    src={`${getEmbedUrl(currentVideo.url)}?autoplay=1&rel=0&modestbranding=1`}
                    title={currentVideo.caption || currentMeta?.title || 'Video Player'}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="absolute inset-0 w-full h-full border-0"
                  />
                ) : (
                  <div
                    className="group cursor-pointer absolute inset-0 w-full h-full overflow-hidden"
                    onClick={() => setIsPlaying(true)}
                  >
                    {getThumbnail(currentVideo.url) ? (
                      <img
                        src={getThumbnail(currentVideo.url)}
                        alt={currentVideo.caption || 'Featured video'}
                        className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-800">
                        <Film size={40} className="text-slate-600" />
                      </div>
                    )}
                    
                    <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors duration-500" />
                    
                    {/* Top Caption Bar */}
                    <div className="absolute top-0 left-0 right-0 p-3 sm:p-4 bg-gradient-to-b from-black/80 to-transparent flex justify-between items-start opacity-95 sm:opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                      <div className="text-white font-semibold text-xs sm:text-sm drop-shadow-md truncate pr-4">
                        {currentVideo.caption || currentMeta?.title || section.title || 'Community Video'}
                      </div>
                      <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                        {/facebook\.com/i.test(currentVideo.url) ? 'Facebook' : /youtu\.?be/i.test(currentVideo.url) ? 'YouTube' : 'Video'}
                      </span>
                    </div>
                    
                    {/* Center Play Button */}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="relative flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-[#ea580c] shadow-[0_0_30px_rgba(234,88,12,0.6)] group-hover:scale-110 transition-all duration-300">
                        <div className="absolute inset-0 rounded-full border border-white/30 animate-ping opacity-50" />
                        <Play size={24} className="fill-white text-white ml-1" />
                      </div>
                    </div>

                    {/* Bottom Clean Caption & Watch Pill */}
                    <div className="absolute bottom-0 left-0 right-0 p-3 sm:p-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent">
                      <div className="flex items-center justify-between gap-3">
                        <p className="truncate text-xs sm:text-sm font-bold text-white drop-shadow">
                          {currentVideo.caption || currentMeta?.title || 'Click to watch video'}
                        </p>
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#ea580c] px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow-sm">
                          <Play size={9} className="fill-current" /> Watch
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Featured Highlight Playlist Panel */}
              <div
                className="relative flex min-h-0 w-full shrink-0 flex-col overflow-hidden border-t border-white/10 bg-gradient-to-br from-slate-900 to-slate-800 p-3 sm:absolute sm:inset-y-0 sm:right-0 sm:w-[35%] sm:border-l sm:border-t-0 sm:p-4"
                onWheel={handleFeaturedWheel}
              >
                <div className="mb-3 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <h3 className="truncate text-[10px] font-black uppercase tracking-[0.12em] text-white">Featured Highlight Videos</h3>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded-full bg-orange-500/15 px-1.5 py-0.5 text-[8px] font-black text-orange-300">{featuredVideos.length}</span>
                    <button type="button" onClick={() => moveFeaturedPage(-1)} disabled={featuredPageCount <= 1} aria-label="Previous featured videos" className="grid h-5 w-5 place-items-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-30"><ChevronLeft size={12} /></button>
                    <span className="min-w-7 text-center text-[8px] font-bold text-slate-400">{featuredPage + 1}/{featuredPageCount}</span>
                    <button type="button" onClick={() => moveFeaturedPage(1)} disabled={featuredPageCount <= 1} aria-label="Next featured videos" className="grid h-5 w-5 place-items-center rounded-full text-white/70 transition hover:bg-white/10 hover:text-white disabled:opacity-30"><ChevronRight size={12} /></button>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto custom-scrollbar pr-1.5 space-y-2" aria-label="Featured highlight playlist">
                  {featuredVideos.length ? visibleFeaturedVideos.map((video, index) => {
                    const meta = featuredMetadata[video.url];
                    const isActive = currentVideo.id === video.id;
                    const thumbnail = meta?.thumbnailUrl || getThumbnail(video.url);
                    const platform = /facebook\.com/i.test(video.url) ? 'Facebook video' : 'YouTube video';
                    return (
                      <button
                        key={video.id}
                        type="button"
                        onClick={() => handlePlay({ ...video, caption: meta?.title || video.caption })}
                        aria-current={isActive ? 'true' : undefined}
                        className={`group flex w-full items-center gap-2 rounded-lg border p-1.5 text-left transition ${
                          isActive
                            ? 'border-orange-400/50 bg-orange-500/15 shadow-inner'
                            : 'border-white/5 bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.07]'
                        }`}
                      >
                        <span className="relative block aspect-video w-[68px] shrink-0 overflow-hidden rounded-md bg-slate-950">
                          {thumbnail ? (
                            <img src={thumbnail} alt="" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                          ) : (
                            <span className="grid h-full w-full place-items-center"><Film size={14} className="text-slate-500" /></span>
                          )}
                          <span className="absolute inset-0 grid place-items-center bg-black/15">
                            <span className={`grid h-5 w-5 place-items-center rounded-full ${isActive ? 'bg-orange-500' : 'bg-black/65'} text-white`}>
                              <Play size={8} className="ml-px fill-current" />
                            </span>
                          </span>
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block line-clamp-2 text-[10px] font-bold leading-tight ${isActive ? 'text-orange-200' : 'text-white'}`}>
                            {meta?.title || video.caption || `Featured video ${featuredPage * featuredPageSize + index + 1}`}
                          </span>
                          <span className="mt-1 block truncate text-[8px] font-medium text-slate-400">{meta?.authorName || platform}</span>
                        </span>
                      </button>
                    );
                  }) : (
                    <div className="grid h-full min-h-20 place-items-center rounded-lg border border-dashed border-white/10 px-3 text-center text-[10px] text-slate-500">
                      Add featured links from the Video Playlist builder.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right: 2-Column Layout Single Playlist Column (Desktop) / App Slider or Grid (Mobile) */}
          {isMobile && mobileLayout.mode === 'slider' && rest.length > 1 ? (
            <div className="lg:col-span-4">
              <MobileSwipeCarousel columns={mobileLayout.columns} gapClass="gap-2.5" ariaLabel="More videos">
                {rest.map((video, i) => {
                  const isActive = currentVideo?.id === video.id;
                  const thumbUrl = getThumbnail(video.url);
                  return (
                    <div
                      key={video.id}
                      onClick={() => handlePlay(video)}
                      className={`group flex h-full flex-col cursor-pointer rounded-xl bg-white p-2 shadow-sm border transition-all ${
                        isActive ? 'border-[#ea580c] ring-1 ring-[#ea580c]/50 bg-orange-50/20' : 'border-slate-100'
                      }`}
                    >
                      <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-slate-900">
                        {thumbUrl ? (
                          <img src={thumbUrl} alt={video.caption || `Video ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center"><Film size={16} className="text-slate-400" /></div>
                        )}
                        <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ea580c] text-white shadow">
                            <Play size={10} className="fill-current ml-0.5" />
                          </div>
                        </div>
                      </div>
                      <h4 className="mt-2 line-clamp-2 text-[11px] font-bold leading-snug text-slate-800">
                        {video.caption || `Video Content ${i + 1}`}
                      </h4>
                    </div>
                  );
                })}
              </MobileSwipeCarousel>
            </div>
          ) : isMobile && mobileLayout.columns >= 2 ? (
            <div className={`lg:col-span-4 grid ${mobileGridColsClass(mobileLayout.columns)} gap-2.5`}>
              {rest.slice(0, mobileItemBudget(mobileLayout.columns, mobileLayout.rows, rest.length)).map((video, i) => {
                const isActive = currentVideo?.id === video.id;
                const thumbUrl = getThumbnail(video.url);
                return (
                  <div
                    key={video.id}
                    onClick={() => handlePlay(video)}
                    className={`group flex flex-col cursor-pointer rounded-xl bg-white p-2 shadow-sm border transition-all ${
                      isActive ? 'border-[#ea580c] ring-1 ring-[#ea580c]/50 bg-orange-50/20' : 'border-slate-100'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-slate-900">
                      {thumbUrl ? (
                        <img src={thumbUrl} alt={video.caption || `Video ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center"><Film size={16} className="text-slate-400" /></div>
                      )}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20">
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#ea580c] text-white shadow">
                          <Play size={10} className="fill-current ml-0.5" />
                        </div>
                      </div>
                    </div>
                    <h4 className="mt-2 line-clamp-2 text-[11px] font-bold leading-snug text-slate-800">
                      {video.caption || `Video Content ${i + 1}`}
                    </h4>
                  </div>
                );
              })}
            </div>
          ) : (
          <div className="lg:col-span-4 flex flex-col justify-between gap-3 h-full">
            {rest.map((video, i) => {
              const isActive = currentVideo?.id === video.id;
              const thumbUrl = getThumbnail(video.url);
              return (
                <motion.div
                  key={video.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.05 + i * 0.08, ease: 'easeOut' }}
                  onClick={() => handlePlay(video)}
                  className={`group flex flex-1 items-center gap-3 cursor-pointer rounded-2xl bg-white p-2.5 shadow-sm border transition-all duration-300 hover:shadow-md hover:-translate-y-0.5 ${
                    isActive
                      ? 'border-[#ea580c] ring-1 ring-[#ea580c]/50 bg-orange-50/20'
                      : 'border-slate-100 hover:border-orange-200/70'
                  }`}
                >
                  <div className="relative aspect-video w-32 sm:w-36 shrink-0 overflow-hidden rounded-xl bg-slate-900 shadow-inner">
                    {thumbUrl ? (
                      <img 
                        src={thumbUrl} 
                        alt={video.caption || `Video ${i + 1}`} 
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" 
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <Film size={18} className="text-slate-400" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/15 group-hover:bg-black/30 transition-colors duration-300" />
                    
                    <div className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-[1px] backdrop-blur-sm">
                      <span className="font-mono text-[8px] font-bold text-white tracking-wide">#{String(i + 1).padStart(2, '0')}</span>
                    </div>
                    
                    <div className="absolute inset-0 flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity duration-300">
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ea580c] text-white shadow-md transition-transform duration-300 group-hover:scale-110">
                        <Play size={11} className="fill-current ml-0.5" />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col flex-grow min-w-0 justify-between py-0.5 pr-1">
                    <h4 className="text-[11px] sm:text-xs font-bold text-slate-800 leading-snug line-clamp-2 mb-1 group-hover:text-[#ea580c] transition-colors">
                      {video.caption || `Video ${i + 1}`}
                    </h4>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[8px] font-black tracking-wide text-slate-500 uppercase">
                        <Film size={9} className="text-orange-500" />
                        {/facebook\.com/i.test(video.url) ? 'Facebook' : /youtu\.?be/i.test(video.url) ? 'YouTube' : 'Video'}
                      </span>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
          )}
          
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
};

// ─────────────────────────────────────────────
// Renderer: Video Gallery — Cinematic Grid
// ─────────────────────────────────────────────

const VideoCinematicGrid: React.FC<{ section: PageSection; videos: ResolvedItem[] }> = ({ section, videos }) => {
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const isMobile = useIsMobileViewport();
  const videoAspectCls = videoAspectClass(section.aspect);
  const mobileLayout = normalizeMobileLayout(section.mobileLayout, { mode: 'slider', columns: 2, rows: 1 }, [1, 2]);
  const list = videos.slice(0, section.maxItems || 12);
  const useMobileSlider = isMobile && mobileLayout.mode === 'slider' && list.length > 1;
  const visibleList = isMobile && !useMobileSlider
    ? list.slice(0, mobileItemBudget(mobileLayout.columns, mobileLayout.rows, list.length))
    : list;

  const renderVideoTile = (video: ResolvedItem) => (
            <div
              key={video.id}
              className={`group relative ${videoAspectCls} cursor-pointer overflow-hidden rounded-xl sm:rounded-2xl bg-slate-100 shadow-sm border border-slate-200/60 hover:shadow-xl transition-all duration-500`}
              onClick={() => setActiveVideo(getEmbedUrl(video.url))}
            >
              {getThumbnail(video.url) ? (
                <img src={getThumbnail(video.url)} alt="" className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-700" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-slate-100">
                  <Film size={32} className="text-slate-300" />
                </div>
              )}
              <div className="absolute inset-0 bg-slate-900/10 group-hover:bg-slate-900/5 transition-colors duration-300" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-70 group-hover:opacity-90 transition-opacity" />
              <div className="absolute inset-0 flex items-center justify-center opacity-90 sm:opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                <div className="flex h-10 w-10 sm:h-14 sm:w-14 items-center justify-center rounded-full bg-white/90 backdrop-blur-sm shadow-xl group-hover:scale-110 group-hover:bg-brand-500 transition-all duration-300">
                  <Play size={18} className="fill-brand-600 text-brand-600 ml-0.5 group-hover:fill-white group-hover:text-white transition-colors" />
                </div>
              </div>
              {video.caption && (
                <p className="absolute bottom-2 left-2.5 right-2.5 sm:bottom-3 sm:left-4 sm:right-4 text-xs sm:text-sm font-bold text-white line-clamp-1 drop-shadow-md">
                  {video.caption}
                </p>
              )}
            </div>
  );

  return (
    <section className="py-5 sm:py-10 bg-white">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Featured Media"
          title={section.title}
          align="left"
          className="mb-4 sm:mb-8"
        />
        {useMobileSlider ? (
          <MobileSwipeCarousel columns={mobileLayout.columns} gapClass="gap-2.5" ariaLabel={section.title}>
            {list.map(renderVideoTile)}
          </MobileSwipeCarousel>
        ) : (
          <div className={`grid ${mobileGridColsClass(mobileLayout.columns)} sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-5`}>
            {visibleList.map(renderVideoTile)}
          </div>
        )}
      </div>
      {activeVideo && <VideoModal embedUrl={activeVideo} onClose={() => setActiveVideo(null)} />}
    </section>
  );
};

// ─────────────────────────────────────────────
// Renderer: Video Gallery — Horizontal Reel
// ─────────────────────────────────────────────

const VideoHorizontalReel: React.FC<{ section: PageSection; videos: ResolvedItem[] }> = ({ section, videos }) => {
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const videoAspectCls = videoAspectClass(section.aspect);
  const list = videos.slice(0, section.maxItems || 12);
  if (!list.length) return null;

  const scrollStrip = (dir: -1 | 1) => {
    stripRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' });
  };

  return (
    <section className="py-5 sm:py-10 bg-slate-50/70">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="mb-4 sm:mb-6 flex items-end justify-between gap-3">
          <SectionHeader
            eyebrow="Video Reel"
            title={section.title}
            align="left"
            compactMobile
          />
          {list.length > 2 && (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label="Scroll video reel left"
                onClick={() => scrollStrip(-1)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-orange-300 hover:text-orange-600"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                aria-label="Scroll video reel right"
                onClick={() => scrollStrip(1)}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-orange-300 hover:text-orange-600"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </div>

        <div
          ref={stripRef}
          className="flex gap-3 sm:gap-5 overflow-x-auto no-scrollbar pb-2 scroll-smooth snap-x snap-mandatory touch-pan-x"
        >
          {list.map((video, idx) => {
            const thumb = getThumbnail(video.url);
            const platform = /facebook\.com/i.test(video.url) ? 'Facebook' : /youtu\.?be/i.test(video.url) ? 'YouTube' : 'Video';
            return (
              <article
                key={video.id}
                onClick={() => setActiveVideo(getEmbedUrl(video.url))}
                className="group w-[230px] sm:w-[300px] shrink-0 snap-start cursor-pointer rounded-2xl border border-slate-200/80 bg-white p-2 sm:p-3 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.14)] transition-all duration-300 hover:-translate-y-1 hover:border-orange-200 hover:shadow-[0_18px_36px_-14px_rgba(234,88,12,0.22)]"
              >
                <div className={`relative ${videoAspectCls} w-full overflow-hidden rounded-xl bg-slate-900`}>
                  {thumb ? (
                    <img src={thumb} alt={video.caption || `Video ${idx + 1}`} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-slate-500"><Film size={26} /></div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent flex items-center justify-center">
                    <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-orange-600/95 text-white shadow-lg transition-transform duration-300 group-hover:scale-110">
                      <Play size={16} className="fill-current ml-0.5" />
                    </div>
                  </div>
                  <span className="absolute left-2 top-2 rounded-md bg-slate-950/75 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white backdrop-blur-sm">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                </div>
                <div className="mt-2.5 px-0.5">
                  <h4 className="line-clamp-2 text-xs sm:text-sm font-bold leading-snug text-slate-900 group-hover:text-orange-600 transition-colors">
                    {video.caption || `Video Highlight ${idx + 1}`}
                  </h4>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{platform}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
      {activeVideo && <VideoModal embedUrl={activeVideo} onClose={() => setActiveVideo(null)} />}
    </section>
  );
};

// ─────────────────────────────────────────────
// Renderer: Video Gallery — Bento Showcase
// ─────────────────────────────────────────────

const VideoBentoShowcase: React.FC<{ section: PageSection; videos: ResolvedItem[] }> = ({ section, videos }) => {
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const list = videos.slice(0, Math.min(section.maxItems || 5, 7));
  if (!list.length) return null;

  return (
    <section className="py-5 sm:py-10 bg-white">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Featured Showcase"
          title={section.title}
          align="left"
          compactMobile
          className="mb-4 sm:mb-6"
        />

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-5 md:auto-rows-[210px]">
          {list.map((video, idx) => {
            const isHero = idx === 0;
            const thumb = getThumbnail(video.url);
            return (
              <div
                key={video.id}
                onClick={() => setActiveVideo(getEmbedUrl(video.url))}
                className={`group relative cursor-pointer overflow-hidden rounded-2xl sm:rounded-3xl bg-slate-900 shadow-[0_14px_34px_-16px_rgba(15,23,42,0.45)] ring-1 ring-slate-900/10 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_22px_46px_-14px_rgba(234,88,12,0.3)] ${
                  isHero ? 'col-span-2 md:col-span-2 md:row-span-2 aspect-video md:aspect-auto' : 'aspect-video md:aspect-auto'
                }`}
              >
                {thumb ? (
                  <img src={thumb} alt={video.caption || `Featured video ${idx + 1}`} loading={isHero ? 'eager' : 'lazy'} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-slate-800 text-slate-500"><Film size={30} /></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent transition-opacity duration-300 group-hover:from-slate-950/90" />
                <div className="absolute right-2.5 top-2.5 sm:right-4 sm:top-4 flex h-9 w-9 sm:h-11 sm:w-11 items-center justify-center rounded-full bg-orange-600/90 text-white shadow-lg backdrop-blur-md transition-transform duration-300 group-hover:scale-110">
                  <Play size={isHero ? 16 : 13} className="fill-current ml-0.5" />
                </div>
                <div className="absolute inset-x-0 bottom-0 p-3 sm:p-5 text-left">
                  {isHero && (
                    <span className="mb-1.5 inline-block rounded-full bg-orange-500 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-white">
                      Featured
                    </span>
                  )}
                  <h3 className={`font-black leading-snug text-white line-clamp-2 ${isHero ? 'text-sm sm:text-xl' : 'text-[11px] sm:text-sm'}`}>
                    {video.caption || `Video Showcase ${idx + 1}`}
                  </h3>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {activeVideo && <VideoModal embedUrl={activeVideo} onClose={() => setActiveVideo(null)} />}
    </section>
  );
};

// ─────────────────────────────────────────────
// Renderer: Video Gallery — 3D Cinema Theater Stage
// ─────────────────────────────────────────────

const VideoCinemaStage: React.FC<{ section: PageSection; videos: ResolvedItem[] }> = ({ section, videos }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const videoAspectCls = videoAspectClass(section.aspect);
  const list = videos.slice(0, section.maxItems || 12);
  if (!list.length) return null;
  const active = list[selectedIdx] || list[0];
  const activeThumb = getThumbnail(active.url);

  return (
    <section className="py-5 sm:py-10 bg-white">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="3D Cinema Stage"
          title={section.title}
          align="left"
          compactMobile
          className="mb-4 sm:mb-6"
        />

        <div className="stage-3d relative rounded-2xl sm:rounded-3xl bg-gradient-to-b from-slate-900 via-[#0b1120] to-slate-950 p-3 sm:p-5 text-white shadow-stage-3d ring-1 ring-orange-400/20">
          <div className={`relative ${videoAspectCls} w-full overflow-hidden rounded-xl sm:rounded-2xl bg-black ring-1 ring-white/15 shadow-2xl`}>
            {playing ? (
              <iframe
                key={active.url}
                src={`${getEmbedUrl(active.url)}?autoplay=1&rel=0&modestbranding=1`}
                title={active.caption || section.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            ) : (
              <button
                type="button"
                onClick={() => setPlaying(true)}
                className="group relative block h-full w-full text-left"
                aria-label={`Play ${active.caption || section.title}`}
              >
                {activeThumb ? (
                  <img src={activeThumb} alt={active.caption || ''} className="h-full w-full object-cover opacity-85 transition-transform duration-700 group-hover:scale-105" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-slate-800 text-slate-500"><Film size={40} /></div>
                )}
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
                    {active.caption || `Featured Video #${selectedIdx + 1}`}
                  </h3>
                </div>
              </button>
            )}
          </div>

          {list.length > 1 && (
            <div className="mt-3 sm:mt-4 flex gap-2.5 overflow-x-auto no-scrollbar pb-1 touch-pan-x">
              {list.map((video, idx) => {
                const thumb = getThumbnail(video.url);
                const isActive = idx === selectedIdx;
                return (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => { setSelectedIdx(idx); setPlaying(false); }}
                    className={`flex w-44 sm:w-52 shrink-0 items-center gap-2.5 rounded-xl border p-1.5 text-left backdrop-blur-md transition-all ${
                      isActive
                        ? 'border-orange-400 bg-orange-500/20 ring-1 ring-orange-400/50'
                        : 'border-white/10 bg-white/[0.05] hover:border-white/25 hover:bg-white/[0.09]'
                    }`}
                  >
                    <div className="relative aspect-video w-16 shrink-0 overflow-hidden rounded-lg bg-slate-900">
                      {thumb ? (
                        <img src={thumb} alt="" className="h-full w-full object-cover" loading="lazy" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-slate-500"><Film size={14} /></div>
                      )}
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                        <Play size={10} className="fill-current text-white" />
                      </span>
                    </div>
                    <span className={`line-clamp-2 text-[10.5px] font-bold leading-snug ${isActive ? 'text-orange-200' : 'text-slate-200'}`}>
                      {video.caption || `Video #${idx + 1}`}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

// ─────────────────────────────────────────────
// Renderer: Video Gallery — Featured Collage Mosaic
// ─────────────────────────────────────────────

const VideoCollageMosaic: React.FC<{ section: PageSection; videos: ResolvedItem[] }> = ({ section, videos }) => {
  const [activeVideo, setActiveVideo] = useState<string | null>(null);
  const videoAspectCls = videoAspectClass(section.aspect);
  const list = videos.slice(0, Math.min(section.maxItems || 5, 5));
  const lead = list[0];
  const rest = list.slice(1, 5);
  if (!lead) return null;

  return (
    <section className="py-5 sm:py-10 bg-slate-50/70">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Video Collage"
          title={section.title}
          align="left"
          compactMobile
          className="mb-4 sm:mb-6"
        />

        <div className="grid gap-3 sm:gap-4 lg:grid-cols-12 items-stretch">
          <div
            onClick={() => setActiveVideo(getEmbedUrl(lead.url))}
            className="group relative aspect-video lg:col-span-6 lg:aspect-auto lg:min-h-[320px] cursor-pointer overflow-hidden rounded-2xl sm:rounded-3xl bg-slate-900 shadow-stage-3d ring-1 ring-slate-900/10"
          >
            {getThumbnail(lead.url) ? (
              <img src={getThumbnail(lead.url)} alt={lead.caption || ''} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-slate-800 text-slate-500"><Film size={36} /></div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-orange-600 text-white shadow-xl transition-transform duration-300 group-hover:scale-110">
                <Play size={22} className="ml-1 fill-current" />
              </span>
            </div>
            <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 text-left">
              <span className="rounded-full bg-orange-500 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-white">Featured</span>
              <h3 className="mt-1.5 line-clamp-2 text-sm sm:text-lg font-black text-white">{lead.caption || 'Featured Highlight'}</h3>
            </div>
          </div>

          {rest.length > 0 && (
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:col-span-6">
              {rest.map((video, idx) => (
                <div
                  key={video.id}
                  onClick={() => setActiveVideo(getEmbedUrl(video.url))}
                  className={`group relative ${videoAspectCls} cursor-pointer overflow-hidden rounded-xl sm:rounded-2xl bg-slate-900 shadow-layered-card ring-1 ring-slate-200/70 transition-all duration-300 hover:-translate-y-1 hover:ring-orange-400`}
                >
                  {getThumbnail(video.url) ? (
                    <img src={getThumbnail(video.url)} alt={video.caption || ''} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-slate-800 text-slate-500"><Film size={24} /></div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-black/15 to-transparent" />
                  <div className="absolute right-2 top-2 flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-white/90 text-orange-600 shadow backdrop-blur-md transition-transform group-hover:scale-110">
                    <Play size={12} className="ml-0.5 fill-current" />
                  </div>
                  <p className="absolute inset-x-2.5 bottom-2 line-clamp-1 text-left text-[10.5px] sm:text-xs font-bold text-white">
                    {video.caption || `Video #${idx + 2}`}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      {activeVideo && <VideoModal embedUrl={activeVideo} onClose={() => setActiveVideo(null)} />}
    </section>
  );
};

// ─────────────────────────────────────────────
// Renderer: Image Grid — Bento / Masonry
// ─────────────────────────────────────────────

const ImageGridSection: React.FC<{ section: PageSection; photos: ResolvedItem[] }> = ({ section, photos }) => {
  const [lightbox, setLightbox] = useState<number | null>(null);
  const list = photos.slice(0, section.maxItems || 12);

  return (
    <section className="py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="mb-8 text-2xl font-black text-slate-900">{section.title}</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {list.map((photo, i) => (
            <div
              key={photo.id}
              className="group relative aspect-square cursor-pointer overflow-hidden rounded-xl bg-slate-100"
              onClick={() => setLightbox(i)}
            >
              <img
                src={photo.url}
                alt={photo.caption || ''}
                className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 flex items-center justify-center transition-all">
                <ZoomIn size={24} className="text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Lightbox */}
      {lightbox !== null && (
        <div
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/95 p-4"
          onClick={() => setLightbox(null)}
        >
          <button
            onClick={() => setLightbox(l => l !== null && l > 0 ? l - 1 : l)}
            className="absolute left-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
          >
            <ChevronLeft size={24} />
          </button>
          <img
            src={list[lightbox]?.url}
            alt=""
            className="max-h-[90vh] max-w-[90vw] rounded-xl object-contain"
            onClick={e => e.stopPropagation()}
          />
          <button
            onClick={() => setLightbox(l => l !== null && l < list.length - 1 ? l + 1 : l)}
            className="absolute right-4 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
          >
            <ChevronRight size={24} />
          </button>
          <button
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
          >
            <X size={20} />
          </button>
        </div>
      )}
    </section>
  );
};

// ─────────────────────────────────────────────
// MAIN EXPORT — PageSectionRenderer
// ─────────────────────────────────────────────

/**
 * Resolves media from a PageSection and renders the appropriate component.
 * Handles null/undefined gracefully — no silent failures.
 */
export const PageSectionRenderer: React.FC<{
  section: PageSection | null | undefined;
  className?: string;
}> = ({ section, className = '' }) => {
  const { items, loading } = useResolvedMedia(section ?? null);

  if (!section) return null;

  const hasTabsOrFeatured = (section.playlistStyle === 'tabs' && section.tabs && section.tabs.length > 0) || (section.featuredUrls && section.featuredUrls.length > 0);

  if (loading && !items.length && !hasTabsOrFeatured) {
    return (
      <div
        className={`w-full rounded-2xl bg-slate-100 animate-pulse ${className}`}
        style={{ minHeight: section.type === 'video_gallery' ? '400px' : '200px' }}
        aria-hidden="true"
      />
    );
  }

  if (!items.length && !hasTabsOrFeatured) return null;

  const rawVideos = items.filter(i => i.type === 'video');
  const seenVideoUrls = new Set(rawVideos.map(v => v.url));
  const extraFeaturedVideos: ResolvedItem[] = (section.featuredUrls || [])
    .map(url => url.trim())
    .filter(url => url && !seenVideoUrls.has(url))
    .map((url, idx) => ({ id: `featured-fallback-${idx}`, url, type: 'video', caption: '' }));
  const videos = rawVideos.length > 0 ? rawVideos : extraFeaturedVideos;
  const photos = items.filter(i => i.type === 'photo');

  return (
    <div className={className}>
      {section.type === 'video_gallery' && section.style === 'cinematic-grid' && (
        <VideoCinematicGrid section={section} videos={videos} />
      )}
      {section.type === 'video_gallery' && section.style === 'horizontal-reel' && (
        <VideoHorizontalReel section={section} videos={videos} />
      )}
      {section.type === 'video_gallery' && section.style === 'bento-showcase' && (
        <VideoBentoShowcase section={section} videos={videos} />
      )}
      {section.type === 'video_gallery' && section.style === '3d-cinema-stage' && (
        <VideoCinemaStage section={section} videos={videos} />
      )}
      {section.type === 'video_gallery' && section.style === 'video-collage-mosaic' && (
        <VideoCollageMosaic section={section} videos={videos} />
      )}
      {section.type === 'video_gallery' && !['cinematic-grid', 'horizontal-reel', 'bento-showcase', '3d-cinema-stage', 'video-collage-mosaic'].includes(section.style || '') && (
        <VideoPlaylist section={section} videos={videos} />
      )}
      {section.type === 'image_grid' && (
        <ImageGridSection section={section} photos={photos} />
      )}
    </div>
  );
};
