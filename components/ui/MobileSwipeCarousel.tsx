import React, { useEffect, useRef, useState } from 'react';
import type { MobileColumns } from '../../domain/mobileLayout';

interface MobileSwipeCarouselProps {
  children: React.ReactNode;
  columns?: MobileColumns;
  gapClass?: string;
  showDots?: boolean;
  ariaLabel?: string;
  className?: string;
}

const slideWidthClass: Record<MobileColumns, string> = {
  1: 'w-[86%]',
  2: 'w-[47.5%]',
  3: 'w-[31.5%]',
  4: 'w-[24%]',
};

/**
 * Lightweight native touch-swipe horizontal carousel for mobile viewports.
 * Uses CSS scroll-snap with subtle next-card peeking so users immediately
 * perceive swipeability like a dedicated mobile app.
 */
export const MobileSwipeCarousel: React.FC<MobileSwipeCarouselProps> = ({
  children,
  columns = 2,
  gapClass = 'gap-2.5',
  showDots = true,
  ariaLabel = 'Swipeable items',
  className = '',
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const items = React.Children.toArray(children);
  const pageCount = Math.max(1, Math.ceil(items.length / Math.max(1, columns)));
  const [activePage, setActivePage] = useState(0);

  useEffect(() => {
    setActivePage(0);
    if (trackRef.current) trackRef.current.scrollLeft = 0;
  }, [items.length, columns]);

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || pageCount <= 1) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 0) return;
    const ratio = el.scrollLeft / maxScroll;
    const next = Math.min(pageCount - 1, Math.max(0, Math.round(ratio * (pageCount - 1))));
    setActivePage(current => (current === next ? current : next));
  };

  const scrollToPage = (pageIndex: number) => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const target = pageCount <= 1 ? 0 : (pageIndex / (pageCount - 1)) * maxScroll;
    el.scrollTo({ left: target, behavior: 'smooth' });
    setActivePage(pageIndex);
  };

  if (!items.length) return null;

  return (
    <div className={`w-full ${className}`} aria-label={ariaLabel}>
      <div
        ref={trackRef}
        onScroll={handleScroll}
        className={`flex ${gapClass} overflow-x-auto no-scrollbar pb-1.5 -mx-1 px-1`}
        style={{ scrollSnapType: 'x mandatory', WebkitOverflowScrolling: 'touch' }}
      >
        {items.map((child, index) => (
          <div
            key={index}
            className={`${slideWidthClass[columns]} shrink-0`}
            style={{ scrollSnapAlign: 'start' }}
          >
            {child}
          </div>
        ))}
      </div>

      {showDots && pageCount > 1 && (
        <div className="mt-2.5 flex items-center justify-center gap-1.5" aria-label="Carousel pages">
          {Array.from({ length: Math.min(pageCount, 8) }, (_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollToPage(idx)}
              aria-label={`Slide group ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                idx === activePage ? 'w-5 bg-orange-500' : 'w-1.5 bg-slate-300'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
};
