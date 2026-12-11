import type { Transition, Variants } from 'framer-motion';

export type SliderMotionEffect = 'slide' | 'fade' | 'cards' | 'ken-burns' | 'curtain';

const APPLE_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];
const SILK_EASE: [number, number, number, number] = [0.4, 0, 0.2, 1];
const CINEMA_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const SHUTTER_EASE: [number, number, number, number] = [0.77, 0, 0.175, 1];

/** Normalize transition values stored by either Wide Slider or Banner Gallery. */
export function normalizeSliderMotionEffect(raw?: string | null): SliderMotionEffect {
  switch (String(raw || 'slide').trim()) {
    case 'fade':
      return 'fade';
    case 'cards':
      return 'cards';
    case 'ken-burns':
    case 'parallax':
      return 'ken-burns';
    case 'curtain':
      return 'curtain';
    case 'slide':
    case 'classic':
    default:
      return 'slide';
  }
}

/**
 * Direction-aware Framer Motion variants for each of the 5 hero transition styles.
 * All properties stay GPU-composited (`x`, `scale`, `rotateY`, `rotateZ`, `opacity`, `clipPath`).
 */
export function getSliderContainerVariants(effect: SliderMotionEffect): Variants {
  switch (effect) {
    case 'fade':
      return {
        enter: {
          opacity: 0,
          scale: 1.045,
          x: '0%',
          rotateY: 0,
          rotateZ: 0,
          zIndex: 3,
        },
        center: {
          opacity: 1,
          scale: 1,
          x: '0%',
          rotateY: 0,
          rotateZ: 0,
          zIndex: 3,
          transition: {
            opacity: { duration: 0.95, ease: SILK_EASE },
            scale: { duration: 1.25, ease: CINEMA_OUT },
          },
        },
        exit: {
          opacity: 0,
          scale: 0.985,
          x: '0%',
          rotateY: 0,
          rotateZ: 0,
          zIndex: 1,
          transition: {
            opacity: { duration: 0.95, delay: 0.08, ease: SILK_EASE },
            scale: { duration: 0.95, ease: SILK_EASE },
          },
        },
      };

    case 'cards':
      return {
        enter: (dir: number) => ({
          x: dir >= 0 ? '82%' : '-82%',
          scale: 0.8,
          rotateY: dir >= 0 ? -28 : 28,
          rotateZ: dir >= 0 ? 3 : -3,
          opacity: 0.2,
          transformPerspective: 1200,
          zIndex: 3,
        }),
        center: {
          x: '0%',
          scale: 1,
          rotateY: 0,
          rotateZ: 0,
          opacity: 1,
          transformPerspective: 1200,
          zIndex: 3,
          transition: {
            x: { type: 'spring', stiffness: 195, damping: 24, mass: 0.9 },
            scale: { type: 'spring', stiffness: 195, damping: 24, mass: 0.9 },
            rotateY: { type: 'spring', stiffness: 195, damping: 24, mass: 0.9 },
            rotateZ: { type: 'spring', stiffness: 195, damping: 24, mass: 0.9 },
            opacity: { duration: 0.32, ease: 'easeOut' },
          },
        },
        exit: (dir: number) => ({
          x: dir >= 0 ? '-46%' : '46%',
          scale: 0.82,
          rotateY: dir >= 0 ? 22 : -22,
          rotateZ: dir >= 0 ? -3 : 3,
          opacity: 0,
          transformPerspective: 1200,
          zIndex: 1,
          transition: {
            duration: 0.58,
            ease: APPLE_EASE,
          },
        }),
      };

    case 'ken-burns':
      // Crisp 0.95s cross-dissolve on the outer frame so camera glide starts immediately inside.
      return {
        enter: {
          opacity: 0,
          x: '0%',
          scale: 1,
          zIndex: 3,
        },
        center: {
          opacity: 1,
          x: '0%',
          scale: 1,
          zIndex: 3,
          transition: {
            opacity: { duration: 0.95, ease: SILK_EASE },
          },
        },
        exit: {
          opacity: 0,
          x: '0%',
          scale: 1,
          zIndex: 1,
          transition: {
            opacity: { duration: 0.95, delay: 0.05, ease: SILK_EASE },
          },
        },
      };

    case 'curtain':
      return {
        enter: (dir: number) => ({
          opacity: 1,
          x: '0%',
          scale: 1,
          clipPath: dir >= 0 ? 'inset(0 0% 0 100%)' : 'inset(0 100% 0 0%)',
          zIndex: 3,
        }),
        center: {
          opacity: 1,
          x: '0%',
          scale: 1,
          clipPath: 'inset(0 0% 0 0%)',
          zIndex: 3,
          transition: {
            clipPath: { duration: 0.92, ease: SHUTTER_EASE },
          },
        },
        exit: {
          opacity: 0.65,
          x: '0%',
          scale: 0.96,
          clipPath: 'inset(0 0% 0 0%)',
          zIndex: 1,
          transition: {
            duration: 0.92,
            ease: SHUTTER_EASE,
          },
        },
      };

    case 'slide':
    default:
      return {
        enter: (dir: number) => ({
          x: dir >= 0 ? '100%' : '-100%',
          scale: 1,
          opacity: 1,
          rotateY: 0,
          rotateZ: 0,
          zIndex: 3,
        }),
        center: {
          x: '0%',
          scale: 1,
          opacity: 1,
          rotateY: 0,
          rotateZ: 0,
          zIndex: 3,
          transition: {
            x: { type: 'spring', stiffness: 220, damping: 28, mass: 0.85 },
            opacity: { duration: 0.2 },
          },
        },
        exit: (dir: number) => ({
          x: dir >= 0 ? '-32%' : '32%',
          scale: 0.94,
          opacity: 0.35,
          rotateY: 0,
          rotateZ: 0,
          zIndex: 1,
          transition: {
            x: { duration: 0.62, ease: APPLE_EASE },
            scale: { duration: 0.62, ease: APPLE_EASE },
            opacity: { duration: 0.55, ease: 'easeOut' },
          },
        }),
      };
  }
}

interface InnerCameraMotion {
  initial: Record<string, number | string>;
  animate: Record<string, number | string>;
  transition: Transition;
}

/**
 * Secondary camera drift / shutter counter-scale layer inside each slide.
 * Separates continuous Ken Burns camera motion & Curtain parallax from slide dissolve timing.
 */
export function getInnerMediaMotionProps(
  effect: SliderMotionEffect,
  slideIndex: number,
  speedMs: number,
  preserveEdges: boolean,
): InnerCameraMotion | null {
  if (effect === 'ken-burns') {
    const holdSeconds = Math.max(3.6, Math.min(10, Number(speedMs || 5000) / 1000 + 0.4));
    if (preserveEdges) {
      return {
        initial: { scale: 1 },
        animate: { scale: 1.04 },
        transition: { duration: holdSeconds, ease: 'linear' },
      };
    }
    const mode = slideIndex % 3;
    if (mode === 0) {
      return {
        initial: { scale: 1, x: '0%', y: '0%' },
        animate: { scale: 1.11, x: '-1.5%', y: '-1%' },
        transition: { duration: holdSeconds, ease: 'linear' },
      };
    }
    if (mode === 1) {
      return {
        initial: { scale: 1.1, x: '1.4%', y: '-0.8%' },
        animate: { scale: 1.01, x: '-0.4%', y: '0.6%' },
        transition: { duration: holdSeconds, ease: 'linear' },
      };
    }
    return {
      initial: { scale: 1.01, x: '-1.5%', y: '0.6%' },
      animate: { scale: 1.11, x: '1.2%', y: '-0.8%' },
      transition: { duration: holdSeconds, ease: 'linear' },
    };
  }

  if (effect === 'curtain' && !preserveEdges) {
    return {
      initial: { scale: 1.07 },
      animate: { scale: 1 },
      transition: { duration: 1.05, ease: CINEMA_OUT },
    };
  }

  return null;
}
