import type { MobileLayoutConfig } from './mobileLayout.ts';
import { normalizeMobileLayout } from './mobileLayout.ts';

export type EventGadgetType = 'event-showcase';
export type EventGadgetDisplayMode = 'single' | 'tabbed';
export type EventGadgetDesignStyle = 'compact-overhang-booking' | 'cinema-banner-ticket-bar';
export type EventGadgetStatus = 'active' | 'draft' | 'archived';

export interface EventGadgetTabItem {
  id: string;
  eventId: string;
  tabLabel: string;
}

export interface EventGadgetConfig {
  id: string;
  code: string;
  name: string;
  type: EventGadgetType;
  displayMode: EventGadgetDisplayMode;
  status: EventGadgetStatus;
  designStyle: EventGadgetDesignStyle;
  targetEventId: string | null;
  sectionTitle: string;
  tabs: EventGadgetTabItem[];
  badgeText: string;
  ctaLabel: string;
  showCountdown: boolean;
  showRemainingCount: boolean;
  showDirections: boolean;
  showAddToCalendar: boolean;
  showQrButton: boolean;
  showHostedBy: boolean;
  mobile: MobileLayoutConfig;
  updatedAt: string;
}

export const EVENT_STYLE_PRESETS: ReadonlyArray<{
  value: EventGadgetDesignStyle;
  label: string;
  summary: string;
}> = [
  {
    value: 'compact-overhang-booking',
    label: 'Theme 1 · Compact Overhang',
    summary: 'Light horizontal card with 3D poster & overhanging right booking card.',
  },
  {
    value: 'cinema-banner-ticket-bar',
    label: 'Theme 2 · 3D Widescreen Spotlight',
    summary: 'Dark-glass 3D showcase with overhanging left poster & floating ticket dock.',
  },
];

export const DEFAULT_EVENT_GADGET_ID = 'event-showcase-default';

export const createEventGadgetConfig = (
  sequence = 1,
  overrides: Partial<EventGadgetConfig> = {},
): EventGadgetConfig => {
  const code = `E-SHOWCASE-${String(Math.max(1, Math.trunc(sequence))).padStart(3, '0')}`;
  return {
    id: sequence === 1 ? DEFAULT_EVENT_GADGET_ID : `event-showcase-${Date.now()}-${sequence}`,
    code,
    name: overrides.name ?? (sequence === 1 ? 'Event Showcase' : `Event Showcase ${sequence}`),
    type: 'event-showcase',
    displayMode: 'single',
    status: 'active',
    designStyle: 'compact-overhang-booking',
    targetEventId: null,
    sectionTitle: 'Featured Events & Programs',
    tabs: [],
    badgeText: 'UPCOMING EVENT',
    ctaLabel: 'Reserve Your Spot',
    showCountdown: true,
    showRemainingCount: true,
    showDirections: true,
    showAddToCalendar: true,
    showQrButton: true,
    showHostedBy: true,
    mobile: normalizeMobileLayout(overrides.mobile, { mode: 'grid', columns: 1, rows: 1 }),
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
};

export const normalizeEventGadgetConfig = (
  raw: Partial<EventGadgetConfig> | null | undefined,
  sequence = 1,
): EventGadgetConfig => {
  const base = createEventGadgetConfig(sequence, raw ?? {});
  const designStyle: EventGadgetDesignStyle =
    raw?.designStyle === 'cinema-banner-ticket-bar' ? 'cinema-banner-ticket-bar' : 'compact-overhang-booking';
  const displayMode: EventGadgetDisplayMode =
    raw?.displayMode === 'tabbed' ? 'tabbed' : 'single';
  const tabs = Array.isArray(raw?.tabs)
    ? raw.tabs
        .filter((t): t is EventGadgetTabItem => Boolean(t && typeof t.eventId === 'string'))
        .map((t, idx) => ({
          id: typeof t.id === 'string' && t.id ? t.id : `tab-${idx + 1}`,
          eventId: t.eventId,
          tabLabel: typeof t.tabLabel === 'string' ? t.tabLabel : '',
        }))
    : [];
  return {
    ...base,
    displayMode,
    designStyle,
    sectionTitle: typeof raw?.sectionTitle === 'string' && raw.sectionTitle.trim() ? raw.sectionTitle : base.sectionTitle,
    tabs,
    mobile: normalizeMobileLayout(raw?.mobile, { mode: 'grid', columns: 1, rows: 1 }),
  };
};
