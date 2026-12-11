import React, { useEffect, useState } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { Page } from '../../types';
import { useNavigation } from '../../lib/NavigationContext';
import {
  DEFAULT_CONTENT_MOBILE_LAYOUT,
  normalizeContentGadgetConfig,
  type ContentGadgetConfig,
  type ContentGadgetKind,
  type ContentGadgetTheme,
} from '../../domain/contentGadgets';
import {
  mobileGridColsClass,
  mobileItemBudget,
  normalizeMobileLayout,
} from '../../domain/mobileLayout';
import { useIsMobileViewport } from '../../hooks/useIsMobileViewport';
import { contentGadgetChangeEvent, contentGadgetService } from '../../services/contentGadgetService';
import { MobileSwipeCarousel } from '../ui/MobileSwipeCarousel';

const isPage = (value: string): value is Page => Object.values(Page).includes(value as Page);

const desktopGridClass: Record<ContentGadgetConfig['columns'], string> = {
  1: 'md:grid-cols-1 max-w-2xl mx-auto',
  2: 'md:grid-cols-2',
  3: 'md:grid-cols-3',
  4: 'md:grid-cols-2 lg:grid-cols-4',
};

const themeShell: Record<ContentGadgetTheme, { section: string; heading: string; text: string; muted: string; card: string; badge: string; cta: string }> = {
  white: {
    section: 'bg-white text-slate-900',
    heading: 'text-slate-900',
    text: 'text-slate-600',
    muted: 'text-slate-500',
    card: 'border-slate-200/80 bg-slate-50/70 text-slate-900',
    badge: 'bg-orange-50 text-orange-700 border-orange-200/80',
    cta: 'bg-slate-900 text-white hover:bg-orange-600',
  },
  light: {
    section: 'bg-slate-50 text-slate-900',
    heading: 'text-slate-900',
    text: 'text-slate-600',
    muted: 'text-slate-500',
    card: 'border-slate-200/80 bg-white text-slate-900 shadow-sm',
    badge: 'bg-orange-50 text-orange-700 border-orange-200/80',
    cta: 'bg-orange-600 text-white hover:bg-orange-700',
  },
  dark: {
    section: 'bg-slate-900 text-white',
    heading: 'text-white',
    text: 'text-slate-300',
    muted: 'text-slate-400',
    card: 'border-white/10 bg-white/5 text-white',
    badge: 'bg-orange-500/20 text-orange-300 border-orange-400/30',
    cta: 'bg-orange-500 text-white hover:bg-orange-400',
  },
  brand: {
    section: 'bg-gradient-to-br from-orange-600 via-orange-500 to-rose-600 text-white',
    heading: 'text-white',
    text: 'text-white/90',
    muted: 'text-white/75',
    card: 'border-white/20 bg-white/10 text-white backdrop-blur-sm',
    badge: 'bg-white/15 text-white border-white/25',
    cta: 'bg-white text-slate-900 hover:bg-slate-100',
  },
};

export const ContentGadgetView: React.FC<{
  config: ContentGadgetConfig;
  onNavigate?: (page: Page) => void;
}> = ({ config, onNavigate }) => {
  const { onNavigatePath } = useNavigation();
  const isMobile = useIsMobileViewport();
  const normalized = normalizeContentGadgetConfig(config);
  const mobile = normalizeMobileLayout(normalized.mobile, DEFAULT_CONTENT_MOBILE_LAYOUT, [1, 2]);
  const palette = themeShell[normalized.theme];
  const isCentered = normalized.align === 'center';

  const openLink = (link?: string, newTab = false) => {
    const value = (link || '').trim();
    if (!value) return;
    if (isPage(value)) {
      onNavigate?.(value);
      return;
    }
    if (value.startsWith('/') && !newTab) {
      onNavigatePath(value);
      return;
    }
    if (newTab) window.open(value, '_blank', 'noopener,noreferrer');
    else window.location.assign(value);
  };

  if (normalized.kind === 'page-banner') {
    return (
      <section
        className={`relative w-full overflow-hidden py-8 sm:py-12 md:py-14 ${palette.section}`}
        aria-label={normalized.title || normalized.name}
      >
        {normalized.bgImageUrl && (
          <div className="pointer-events-none absolute inset-0">
            <img
              src={normalized.bgImageUrl}
              alt=""
              className="h-full w-full object-cover opacity-25"
              loading="eager"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-slate-950/75 via-slate-900/55 to-slate-950/85" />
          </div>
        )}
        <div
          className={`relative z-10 mx-auto max-w-5xl px-4 sm:px-6 ${
            isCentered ? 'text-center' : 'text-left'
          }`}
        >
          {normalized.eyebrow && (
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-[0.18em] ${palette.badge}`}>
              <Sparkles size={11} />
              {normalized.eyebrow}
            </span>
          )}
          <h1 className={`mt-2.5 font-heading text-2xl font-black tracking-tight sm:text-4xl md:text-5xl ${palette.heading}`}>
            {normalized.title}
          </h1>
          {normalized.subtitle && (
            <p className={`mt-2.5 max-w-2xl text-sm leading-relaxed sm:text-base md:text-lg ${palette.text} ${isCentered ? 'mx-auto' : ''}`}>
              {normalized.subtitle}
            </p>
          )}
          {normalized.ctaLabel && normalized.ctaLink && (
            <div className={`mt-5 flex ${isCentered ? 'justify-center' : 'justify-start'}`}>
              <button
                type="button"
                onClick={() => openLink(normalized.ctaLink, normalized.ctaNewTab)}
                className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-black tracking-wide shadow-lg transition hover:-translate-y-0.5 sm:px-6 sm:py-3 sm:text-sm ${palette.cta}`}
              >
                <span>{normalized.ctaLabel}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          )}
        </div>
      </section>
    );
  }

  // Text & Content Section
  const paragraphs = normalized.body
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(Boolean);
  const cards = normalized.cards.filter(c => c.title.trim() || c.text.trim());
  const useMobileSlider = isMobile && mobile.mode === 'slider' && cards.length > 1;
  const visibleCards = isMobile && !useMobileSlider
    ? cards.slice(0, mobileItemBudget(mobile.columns, mobile.rows, cards.length))
    : cards;

  const renderCard = (card: ContentGadgetConfig['cards'][number], idx: number) => (
    <article
      key={card.id || idx}
      className={`flex h-full flex-col rounded-2xl border p-3.5 sm:p-5 text-left transition hover:shadow-md ${palette.card}`}
    >
      {card.badge && (
        <span className={`mb-2 w-fit rounded-full border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${palette.badge}`}>
          {card.badge}
        </span>
      )}
      {card.title && (
        <h3 className={`text-sm sm:text-lg font-black leading-snug tracking-tight ${palette.heading}`}>
          {card.title}
        </h3>
      )}
      {card.text && (
        <p className={`mt-1.5 text-xs sm:text-sm leading-relaxed ${palette.muted}`}>
          {card.text}
        </p>
      )}
      {card.ctaLabel && card.ctaLink && (
        <button
          type="button"
          onClick={() => openLink(card.ctaLink, false)}
          className="mt-auto inline-flex items-center gap-1 pt-3 text-xs font-extrabold text-orange-600 hover:underline"
        >
          <span>{card.ctaLabel}</span>
          <ArrowRight size={13} />
        </button>
      )}
    </article>
  );

  return (
    <section
      className={`w-full py-6 sm:py-10 ${palette.section}`}
      aria-label={normalized.title || normalized.name}
    >
      <div className="mx-auto max-w-6xl px-3.5 sm:px-6 lg:px-8">
        <div className={`${isCentered ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl text-left'}`}>
          {normalized.eyebrow && (
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] ${palette.badge}`}>
              {normalized.eyebrow}
            </span>
          )}
          {normalized.title && (
            <h2 className={`mt-2.5 font-heading text-xl font-black tracking-tight sm:text-3xl ${palette.heading}`}>
              {normalized.title}
            </h2>
          )}
          {normalized.subtitle && (
            <p className={`mt-2 text-sm sm:text-lg leading-relaxed ${palette.text}`}>
              {normalized.subtitle}
            </p>
          )}
          {paragraphs.length > 0 && (
            <div className={`mt-3 space-y-2.5 text-xs sm:text-sm leading-relaxed ${palette.muted}`}>
              {paragraphs.map((para, idx) => (
                <p key={idx}>{para}</p>
              ))}
            </div>
          )}
          {normalized.ctaLabel && normalized.ctaLink && (
            <div className={`mt-5 flex ${isCentered ? 'justify-center' : 'justify-start'}`}>
              <button
                type="button"
                onClick={() => openLink(normalized.ctaLink, normalized.ctaNewTab)}
                className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-black shadow-sm transition hover:-translate-y-0.5 sm:text-sm ${palette.cta}`}
              >
                <span>{normalized.ctaLabel}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          )}
        </div>

        {cards.length > 0 && (
          <div className="mt-5 sm:mt-8">
            {useMobileSlider ? (
              <MobileSwipeCarousel columns={mobile.columns} gapClass="gap-2.5" ariaLabel={normalized.title || normalized.name}>
                {cards.map((card, idx) => renderCard(card, idx))}
              </MobileSwipeCarousel>
            ) : (
              <div className={`grid ${mobileGridColsClass(mobile.columns)} gap-2.5 sm:gap-5 ${desktopGridClass[normalized.columns]}`}>
                {visibleCards.map((card, idx) => renderCard(card, idx))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export const HomeContentGadget: React.FC<{
  kind: ContentGadgetKind;
  instanceId?: string;
  config?: ContentGadgetConfig | null;
  onNavigate?: (page: Page) => void;
}> = ({ kind, instanceId, config: providedConfig, onNavigate }) => {
  const [fetched, setFetched] = useState<ContentGadgetConfig | null>(null);

  useEffect(() => {
    if (providedConfig !== undefined) return;
    let mounted = true;
    const load = () => {
      contentGadgetService
        .get(instanceId, kind)
        .then(value => {
          if (mounted) setFetched(value && value.status === 'active' ? value : null);
        })
        .catch(() => {
          if (mounted) setFetched(null);
        });
    };
    load();
    window.addEventListener(contentGadgetChangeEvent, load);
    return () => {
      mounted = false;
      window.removeEventListener(contentGadgetChangeEvent, load);
    };
  }, [instanceId, kind, providedConfig]);

  const active = providedConfig !== undefined ? providedConfig : fetched;
  if (!active || active.status !== 'active') return null;
  return <ContentGadgetView config={active} onNavigate={onNavigate} />;
};
