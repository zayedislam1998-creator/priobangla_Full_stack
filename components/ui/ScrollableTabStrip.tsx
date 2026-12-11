import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface ScrollableTabStripProps {
  children: React.ReactNode;
  /** Changes trigger smooth horizontal centering of `[data-tab-active="true"]` without vertical page scroll. */
  activeKey?: string | number;
  ariaLabel?: string;
  /** Desktop alignment when tabs fit without overflowing. */
  desktopAlign?: 'center' | 'start';
  /** Outer pill/track wrapper classes applied around the scrolling row. */
  surfaceClassName?: string;
  /** Classes applied directly to the flex track holding the tab buttons. */
  trackClassName?: string;
  /** Edge fade backdrop tint matching the underlying surface. */
  fadeTone?: 'white' | 'slate' | 'dark';
  className?: string;
}

const FADE_CLASSES: Record<NonNullable<ScrollableTabStripProps['fadeTone']>, { left: string; right: string; btn: string }> = {
  white: {
    left: 'from-white via-white/90 to-transparent',
    right: 'from-white via-white/90 to-transparent',
    btn: 'bg-white/95 text-slate-700 border-slate-200/90 hover:border-orange-300 hover:text-orange-600 shadow-[0_2px_10px_rgba(15,23,42,0.12)]',
  },
  slate: {
    left: 'from-slate-100 via-slate-100/90 to-transparent',
    right: 'from-slate-100 via-slate-100/90 to-transparent',
    btn: 'bg-white/95 text-slate-700 border-slate-200 hover:border-orange-300 hover:text-orange-600 shadow-[0_2px_10px_rgba(15,23,42,0.12)]',
  },
  dark: {
    left: 'from-slate-900 via-slate-900/90 to-transparent',
    right: 'from-slate-900 via-slate-900/90 to-transparent',
    btn: 'bg-slate-800/95 text-white border-white/15 hover:border-orange-400 hover:text-orange-300 shadow-[0_2px_10px_rgba(0,0,0,0.45)]',
  },
};

/**
 * Single-line horizontal touch-scrollable tab bar for mobile & desktop.
 * - Keeps all tabs on ONE clean line (never stacks vertically on mobile)
 * - Displays crisp left/right fade + clickable chevron indicators whenever tabs overflow
 * - Smoothly auto-centers the active tab horizontally without jumping vertical scroll
 */
export const ScrollableTabStrip: React.FC<ScrollableTabStripProps> = ({
  children,
  activeKey,
  ariaLabel = 'Tabs',
  desktopAlign = 'center',
  surfaceClassName = '',
  trackClassName = 'gap-1 sm:gap-1.5',
  fadeTone = 'white',
  className = '',
}) => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const measure = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setCanLeft(el.scrollLeft > 6);
    setCanRight(maxScroll - el.scrollLeft > 6);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    measure();

    const onScroll = () => measure();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(measure);
      ro.observe(el);
      if (el.firstElementChild) ro.observe(el.firstElementChild);
    }

    const rafId = window.requestAnimationFrame(measure);
    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [measure, children]);

  // Smoothly keep the active tab comfortably inside view (horizontal scroll ONLY — zero vertical jump)
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const activeEl = el.querySelector<HTMLElement>('[data-tab-active="true"]');
    if (!activeEl) return;

    const maxScroll = el.scrollWidth - el.clientWidth;
    if (maxScroll <= 4) return;

    const targetLeft = activeEl.offsetLeft - (el.clientWidth - activeEl.offsetWidth) / 2;
    const clamped = Math.max(0, Math.min(maxScroll, targetLeft));
    el.scrollTo({ left: clamped, behavior: 'smooth' });
  }, [activeKey]);

  const nudge = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(150, Math.round(el.clientWidth * 0.68));
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const palette = FADE_CLASSES[fadeTone];
  const outerAlign = desktopAlign === 'center' ? 'sm:flex sm:justify-center' : '';

  return (
    <div className={`w-full ${outerAlign} ${className}`}>
      <div className={`relative max-w-full overflow-hidden ${surfaceClassName}`}>
        {/* Scrollable single-line track */}
        <div
          ref={scrollerRef}
          role="tablist"
          aria-label={ariaLabel}
          className={`flex flex-nowrap items-center overflow-x-auto no-scrollbar scroll-smooth touch-pan-x ${trackClassName}`}
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {children}
          {(canLeft || canRight) && <span aria-hidden="true" className="w-6 shrink-0" />}
        </div>

        {/* Left edge fade + swipe indicator */}
        {canLeft && (
          <div className={`pointer-events-none absolute inset-y-0 left-0 z-20 flex w-10 items-center justify-start bg-gradient-to-r pl-1 ${palette.left}`}>
            <button
              type="button"
              aria-label="Scroll tabs left"
              onClick={() => nudge(-1)}
              className={`pointer-events-auto flex h-6 w-6 items-center justify-center rounded-full border transition active:scale-95 ${palette.btn}`}
            >
              <ChevronLeft size={14} strokeWidth={2.5} />
            </button>
          </div>
        )}

        {/* Right edge fade + swipe indicator (signals horizontal scroll availability) */}
        {canRight && (
          <div className={`pointer-events-none absolute inset-y-0 right-0 z-20 flex w-11 items-center justify-end bg-gradient-to-l pr-1 ${palette.right}`}>
            <button
              type="button"
              aria-label="Scroll tabs right"
              onClick={() => nudge(1)}
              className={`pointer-events-auto flex h-6 w-6 items-center justify-center rounded-full border transition active:scale-95 ${palette.btn}`}
            >
              <ChevronRight size={14} strokeWidth={2.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
