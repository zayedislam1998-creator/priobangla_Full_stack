import React, { useEffect, useRef, useState } from 'react';
import type { DisplayLoadStrategy, GalleryDisplayRecord } from '../../domain/media';

const VIEWPORT_PRELOAD_MARGIN = '320px 0px';

interface AutoplayParticipant {
  element: Element;
  enabled: boolean;
  threshold: number;
  ratio: number;
  hovered: boolean;
  focused: boolean;
  order: number;
  notify: () => void;
}

const autoplayParticipants = new Map<Element, AutoplayParticipant>();
let activeAutoplayElement: Element | null = null;
let autoplayParticipantOrder = 0;

const publishAutoplayState = () => {
  const viewportHeight = typeof window === 'undefined' ? 1 : Math.max(1, window.innerHeight);
  const viewportCenter = viewportHeight / 2;
  let nextActive: AutoplayParticipant | null = null;
  let nextScore = Number.NEGATIVE_INFINITY;

  for (const participant of autoplayParticipants.values()) {
    if (!participant.enabled || participant.ratio < participant.threshold) continue;
    const rect = participant.element.getBoundingClientRect();
    const centerDistance = Math.abs((rect.top + rect.bottom) / 2 - viewportCenter) / viewportHeight;
    const score = participant.ratio * 1000 - centerDistance - participant.order * 0.000001;
    if (score > nextScore) {
      nextScore = score;
      nextActive = participant;
    }
  }

  activeAutoplayElement = nextActive?.element ?? null;
  autoplayParticipants.forEach(participant => participant.notify());
};

export const getDisplayLoadStrategy = (display?: GalleryDisplayRecord | null): DisplayLoadStrategy => {
  const value = display?.behavior?.loadStrategy;
  if (value === 'eager' || value === 'viewport' || value === 'interaction') return value;
  return display?.placement === 'home_hero' ? 'eager' : 'viewport';
};

export const isDisplayAutoplayEnabled = (display?: GalleryDisplayRecord | null) =>
  display?.behavior?.autoplay !== false;

export const useDocumentVisibility = () => {
  const [isDocumentVisible, setIsDocumentVisible] = useState(
    () => typeof document === 'undefined' || document.visibilityState === 'visible',
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const updateVisibility = () => setIsDocumentVisible(document.visibilityState === 'visible');
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  return isDocumentVisible;
};

const usePrefersReducedMotion = () => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () => typeof window !== 'undefined'
      && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);
    updatePreference();

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', updatePreference);
      return () => mediaQuery.removeEventListener('change', updatePreference);
    }

    mediaQuery.addListener(updatePreference);
    return () => mediaQuery.removeListener(updatePreference);
  }, []);

  return prefersReducedMotion;
};

/**
 * Coordinates every automatic visual on the page. Only the most visible
 * eligible section may move, and it pauses while hovered or keyboard-focused.
 * Background tabs and reduced-motion visitors never receive autoplay.
 */
export const useAutoplayPermission = (
  enabled: boolean,
  targetRef: React.RefObject<Element | null>,
  threshold = 0.1,
) => {
  const [, setRevision] = useState(0);
  const isDocumentVisible = useDocumentVisibility();
  const prefersReducedMotion = usePrefersReducedMotion();
  const visibilityThreshold = Math.min(1, Math.max(0, threshold));

  useEffect(() => {
    const node = targetRef.current;
    if (!node) return;
    const participant: AutoplayParticipant = {
      element: node,
      enabled,
      threshold: visibilityThreshold,
      ratio: typeof IntersectionObserver === 'undefined' ? 1 : 0,
      hovered: false,
      focused: false,
      order: autoplayParticipantOrder++,
      notify: () => setRevision(value => value + 1),
    };

    const setHovered = (hovered: boolean) => {
      participant.hovered = hovered;
      publishAutoplayState();
    };
    const handleFocusIn = () => {
      participant.focused = true;
      publishAutoplayState();
    };
    const handleFocusOut = (event: Event) => {
      const nextTarget = (event as FocusEvent).relatedTarget;
      if (nextTarget instanceof Node && node.contains(nextTarget)) return;
      participant.focused = false;
      publishAutoplayState();
    };

    autoplayParticipants.set(node, participant);
    node.addEventListener('focusin', handleFocusIn);
    node.addEventListener('focusout', handleFocusOut);

    const handlePointerEnter = () => setHovered(true);
    const handlePointerLeave = () => setHovered(false);
    node.addEventListener('pointerenter', handlePointerEnter);
    node.addEventListener('pointerleave', handlePointerLeave);

    if (typeof IntersectionObserver === 'undefined') {
      publishAutoplayState();
      return () => {
        node.removeEventListener('pointerenter', handlePointerEnter);
        node.removeEventListener('pointerleave', handlePointerLeave);
        node.removeEventListener('focusin', handleFocusIn);
        node.removeEventListener('focusout', handleFocusOut);
        autoplayParticipants.delete(node);
        publishAutoplayState();
      };
    }

    const thresholds = Array.from(new Set([0, visibilityThreshold, 0.25, 0.5, 0.75, 1])).sort((a, b) => a - b);
    const observer = new IntersectionObserver(
      ([entry]) => {
        participant.ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
        publishAutoplayState();
      },
      { threshold: thresholds },
    );
    observer.observe(node);
    publishAutoplayState();
    return () => {
      observer.disconnect();
      node.removeEventListener('pointerenter', handlePointerEnter);
      node.removeEventListener('pointerleave', handlePointerLeave);
      node.removeEventListener('focusin', handleFocusIn);
      node.removeEventListener('focusout', handleFocusOut);
      autoplayParticipants.delete(node);
      publishAutoplayState();
    };
  }, [enabled, targetRef, visibilityThreshold]);

  const participant = targetRef.current ? autoplayParticipants.get(targetRef.current) : undefined;
  return enabled
    && participant?.element === activeAutoplayElement
    && !participant.hovered
    && !participant.focused
    && isDocumentVisible
    && !prefersReducedMotion;
};

/**
 * A single policy for visual components: automatic motion runs only while the
 * component owns the viewport, is not being inspected by the visitor, and the
 * browser tab is active.
 */
export const useDisplayAutoplay = (
  display: GalleryDisplayRecord | null | undefined,
  targetRef: React.RefObject<Element | null>,
) => useAutoplayPermission(isDisplayAutoplayEnabled(display), targetRef);

interface DeferredDisplayProps {
  display?: GalleryDisplayRecord | null;
  loadStrategy?: DisplayLoadStrategy;
  children: React.ReactNode;
  id?: string;
  className?: string;
  reserveHeight?: number;
}

/**
 * Keeps the page anchor and layout space available while withholding the
 * expensive renderer (and therefore its data requests) until it is needed.
 */
export const DeferredDisplay: React.FC<DeferredDisplayProps> = ({
  display,
  loadStrategy,
  children,
  id,
  className = '',
  reserveHeight = 260,
}) => {
  const strategy = loadStrategy ?? getDisplayLoadStrategy(display);
  const hostRef = useRef<HTMLDivElement>(null);
  const [activated, setActivated] = useState(() => strategy === 'eager');

  useEffect(() => {
    if (strategy === 'eager') {
      setActivated(true);
      return;
    }

    setActivated(false);
    if (strategy === 'interaction') return;

    const node = hostRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setActivated(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setActivated(true);
        observer.disconnect();
      },
      { rootMargin: VIEWPORT_PRELOAD_MARGIN, threshold: 0.01 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [display?.id, strategy]);

  const placeholderStyle = activated ? undefined : { minHeight: `${reserveHeight}px` };

  return (
    <div
      ref={hostRef}
      id={id}
      data-section-id={id}
      data-load-strategy={strategy}
      className={`deferred-display scroll-mt-32 ${className}`.trim()}
      style={placeholderStyle}
      aria-busy={!activated}
    >
      {activated ? children : strategy === 'interaction' ? (
        <div className="flex h-full min-h-[inherit] items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 px-5 py-10">
          <button
            type="button"
            onClick={() => setActivated(true)}
            className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-black text-white transition-colors hover:bg-slate-700"
          >
            Load gallery
          </button>
        </div>
      ) : (
        <div className="h-full min-h-[inherit] rounded-2xl bg-slate-100/80 animate-pulse" aria-hidden="true" />
      )}
    </div>
  );
};
