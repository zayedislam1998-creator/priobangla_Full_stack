import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export interface ScrollSpySection {
  id: string;
  title: string;
  visible?: boolean;
}

interface PageScrollSpyProps {
  sections: ScrollSpySection[];
  position?: 'left' | 'right';
}

export const PageScrollSpy: React.FC<PageScrollSpyProps> = ({ sections, position = 'left' }) => {
  const [activeSectionId, setActiveSectionId] = useState<string>('');
  const [isHovered, setIsHovered] = useState(false);
  const sectionKey = sections.map(section => `${section.id}:${section.visible !== false}`).join('|');

  useEffect(() => {
    let observer: IntersectionObserver | null = null;
    let sectionElements: HTMLElement[] = [];

    // A short delay lets async CMS sections finish mounting before observation.
    const timer = setTimeout(() => {
      observer = new IntersectionObserver(
        (entries) => {
          const visible = entries
            .filter(entry => entry.isIntersecting)
            .sort((a, b) => Math.abs(a.boundingClientRect.top) - Math.abs(b.boundingClientRect.top));
          if (visible[0]) setActiveSectionId(visible[0].target.id);
        },
        {
          rootMargin: '-18% 0px -62% 0px',
          threshold: [0, 0.08, 0.25],
        }
      );

      sectionElements = sections
        .filter(section => section.visible !== false)
        .map(section => document.getElementById(section.id))
        .filter((element): element is HTMLElement => Boolean(element));
      sectionElements.forEach(element => observer?.observe(element));
      if (sectionElements[0]) setActiveSectionId(current => current || sectionElements[0].id);
    }, 180);

    return () => {
      clearTimeout(timer);
      observer?.disconnect();
    };
  }, [sectionKey]);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      setActiveSectionId(id);
      const yOffset = -120; // Offset for sticky header
      const y = el.getBoundingClientRect().top + window.scrollY + yOffset;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };

  const visibleSections = sections.filter((s) => s.visible !== false);
  if (visibleSections.length === 0) return null;

  return (
    <div 
      className={`fixed top-1/2 z-[100] hidden -translate-y-1/2 xl:block ${
        position === 'right' ? 'right-2' : 'left-2'
      }`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <motion.div
        layout
        transition={{ layout: { type: 'spring', stiffness: 360, damping: 32 } }}
        className={`flex max-h-[calc(100dvh-2rem)] flex-col gap-1 overflow-y-auto rounded-xl border border-white/60 bg-white/75 p-2 shadow-[0_8px_26px_rgba(0,0,0,0.09)] backdrop-blur-xl transition-all duration-300 ease-out ${
          isHovered ? 'w-40 items-start' : 'w-8 items-center'
        }`}
      >
        {visibleSections.map((section) => {
          const isActive = activeSectionId === section.id;
          return (
            <button
              key={section.id}
              onClick={() => scrollToSection(section.id)}
              className="group relative flex h-4 w-full shrink-0 items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-1"
              aria-label={`Scroll to ${section.title}`}
            >
              <motion.div
                layout
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className={`h-1.5 rounded-full transition-colors duration-300 ${
                  isActive
                    ? 'bg-brand-600 shadow-sm shadow-brand-500/50'
                    : 'bg-slate-300 hover:bg-brand-400'
                } ${isHovered ? 'w-1.5 flex-shrink-0' : isActive ? 'w-full' : 'w-1.5'}`}
              />
              
              <AnimatePresence>
                {isHovered && (
                  <motion.span
                    initial={{ opacity: 0, x: position === 'right' ? 10 : -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: position === 'right' ? 6 : -6 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    className={`whitespace-nowrap text-[9px] font-bold tracking-[0.08em] uppercase transition-colors duration-200 ${
                      position === 'right' ? 'mr-2 order-first' : 'ml-2'
                    } ${
                      isActive ? 'text-brand-700' : 'text-slate-600 hover:text-brand-600'
                    }`}
                  >
                    {section.title}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          );
        })}
      </motion.div>
    </div>
  );
};
