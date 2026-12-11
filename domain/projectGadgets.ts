import { Page } from '../types';
import { normalizeMobileLayout, type MobileLayoutConfig } from './mobileLayout';

export const DEFAULT_PROJECT_MOBILE_LAYOUT: MobileLayoutConfig = {
  mode: 'grid',
  columns: 2,
  rows: 2,
};

export type ProjectGadgetType = 'action-project';
export type ProjectGadgetColumns = 3 | 4 | 5 | 6;
export type ProjectGadgetSourceMode = 'live-projects' | 'manual';
export type ProjectGadgetDesignStyle = 'overlap-gallery' | 'flyer-poster-3d' | 'editorial-spotlight';
export type ProjectGadgetPhotoFraming =
  | 'square'
  | 'balanced'
  | 'photo'
  | 'wide'
  | 'widescreen'
  | 'social'
  | 'poster'
  | 'auto';
export type ProjectDetailColumns = 1 | 2 | 3 | 4;
export type ProjectDetailColumnKind = 'html' | 'images';

export interface ProjectDetailColumn {
  id: string;
  kind: ProjectDetailColumnKind;
  html: string;
  imageUrls: string[];
}

export interface ProjectDetailLayout {
  configured: boolean;
  columns: ProjectDetailColumns;
  /** Exact destination-panel height. Zero hides the panel. */
  height: number;
  items: ProjectDetailColumn[];
}

export interface ProjectGadgetCard {
  id: string;
  projectName: string;
  description: string;
  imageUrl: string;
  buttonLabel: string;
  buttonLink: string;
  openNewTab: boolean;
  enabled: boolean;
  detail: ProjectDetailLayout;
}

export interface ProjectGadgetConfig {
  id: string;
  instanceCode: string;
  name: string;
  type: ProjectGadgetType;
  status: 'active' | 'inactive';
  columns: ProjectGadgetColumns;
  mobile?: MobileLayoutConfig;
  sourceMode?: ProjectGadgetSourceMode;
  designStyle?: ProjectGadgetDesignStyle;
  photoFraming?: ProjectGadgetPhotoFraming;
  sectionHeading?: string;
  selectedProjectIds?: string[];
  maxItems?: number;
  galleryAutoplay?: boolean;
  galleryIntervalMs?: number;
  cards: ProjectGadgetCard[];
  updatedAt: string;
}

export interface LegacyQuickAction {
  id?: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  page?: string;
  enabled?: boolean;
}

const defaultCards: ProjectGadgetCard[] = [
  { id: 'project-one', projectName: 'Coming Soon', description: 'Exciting new community project in development. Full program details will be announced soon.', imageUrl: '', buttonLabel: 'Coming Soon', buttonLink: '', openNewTab: false, enabled: true, detail: { configured: false, columns: 2, height: 320, items: [] } },
  { id: 'project-two', projectName: 'Coming Soon', description: 'Exciting new community project in development. Full program details will be announced soon.', imageUrl: '', buttonLabel: 'Coming Soon', buttonLink: '', openNewTab: false, enabled: true, detail: { configured: false, columns: 2, height: 320, items: [] } },
  { id: 'project-three', projectName: 'Coming Soon', description: 'Exciting new community project in development. Full program details will be announced soon.', imageUrl: '', buttonLabel: 'Coming Soon', buttonLink: '', openNewTab: false, enabled: true, detail: { configured: false, columns: 2, height: 320, items: [] } },
  { id: 'project-four', projectName: 'Coming Soon', description: 'Exciting new community project in development. Full program details will be announced soon.', imageUrl: '', buttonLabel: 'Coming Soon', buttonLink: '', openNewTab: false, enabled: true, detail: { configured: false, columns: 2, height: 320, items: [] } },
  { id: 'medical-support', projectName: 'Free Prescription Drug', description: 'A community health initiative providing medical discount cards and healthcare support.', imageUrl: '/images/projects/medical-discount-card/modern-prio-bangla-concept-v1.png', buttonLabel: 'View Project', buttonLink: Page.MEDICAL_SUPPORT, openNewTab: false, enabled: true, detail: { configured: false, columns: 2, height: 320, items: [] } },
  { id: 'project-six', projectName: 'Coming Soon', description: 'Future community development program.', imageUrl: '', buttonLabel: 'Coming Soon', buttonLink: '', openNewTab: false, enabled: true, detail: { configured: false, columns: 2, height: 320, items: [] } },
];

const text = (value: unknown, fallback = ''): string => typeof value === 'string' ? value : fallback;
const columns = (value: unknown): ProjectGadgetColumns => {
  const numeric = Number(value);
  return numeric === 3 || numeric === 4 || numeric === 6 ? numeric : 5;
};
const detailColumns = (value: unknown): ProjectDetailColumns => {
  const numeric = Number(value);
  return numeric === 1 || numeric === 3 || numeric === 4 ? numeric : 2;
};
const defaultDetailItems = (cardId: string): ProjectDetailColumn[] => (
  Array.from({ length: 4 }, (_, index) => ({
    id: `${cardId}-detail-${index + 1}`,
    kind: index === 1 ? 'images' : 'html',
    html: '',
    imageUrls: [],
  }))
);
const normalizeDetail = (value: unknown, cardId: string): ProjectDetailLayout => {
  const source = value && typeof value === 'object' ? value as Partial<ProjectDetailLayout> : {};
  const fallbackItems = defaultDetailItems(cardId);
  const rawItems = Array.isArray(source.items) ? source.items : [];
  return {
    configured: source.configured === true,
    columns: detailColumns(source.columns),
    height: Math.max(0, Math.min(640, Number.isFinite(Number(source.height)) ? Math.round(Number(source.height)) : 320)),
    items: fallbackItems.map((fallback, index) => {
      const raw = rawItems[index] && typeof rawItems[index] === 'object'
        ? rawItems[index] as Partial<ProjectDetailColumn>
        : {};
      return {
        id: text(raw.id, fallback.id),
        kind: raw.kind === 'images' ? 'images' : 'html',
        html: text(raw.html).slice(0, 50_000),
        imageUrls: Array.isArray(raw.imageUrls)
          ? raw.imageUrls.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 20)
          : [],
      };
    }),
  };
};

const normalizeCard = (value: unknown, fallback: ProjectGadgetCard): ProjectGadgetCard => {
  const source = value && typeof value === 'object' ? value as Partial<ProjectGadgetCard> : {};
  const projectName = text(source.projectName, fallback.projectName);
  const description = text(source.description, fallback.description);
  let imageUrl = text(source.imageUrl, fallback.imageUrl);
  const buttonLabel = text(source.buttonLabel, fallback.buttonLabel);
  const buttonLink = text(source.buttonLink, fallback.buttonLink);

  const cardId = text(source.id, fallback.id);
  const isMed = cardId === 'medical-support' || /free prescription/i.test(projectName);
  if (isMed && (!imageUrl || imageUrl.includes('unsplash.com'))) {
    imageUrl = '/images/projects/medical-discount-card/modern-prio-bangla-concept-v1.png';
  }

  return {
    id: cardId,
    projectName,
    description,
    imageUrl,
    buttonLabel,
    buttonLink,
    openNewTab: source.openNewTab === true,
    enabled: source.enabled !== false,
    detail: normalizeDetail(source.detail, cardId),
  };
};

export const createProjectGadgetConfig = (
  sequence = 1,
  legacyCards?: LegacyQuickAction[],
): ProjectGadgetConfig => {
  const cards = defaultCards.map((fallback, index) => {
    const legacy = legacyCards?.[index];
    return normalizeCard(legacy ? {
      id: legacy.id || fallback.id,
      projectName: legacy.title,
      description: legacy.description,
      imageUrl: legacy.imageUrl,
      buttonLabel: fallback.buttonLabel,
      buttonLink: legacy.page,
      enabled: legacy.enabled,
    } : fallback, fallback);
  });
  return {
    id: sequence === 1 ? 'action-project-default' : `action_project_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    instanceCode: `P-ACTION-${String(sequence).padStart(3, '0')}`,
    name: sequence === 1 ? 'Homepage Action Projects' : `Project Showcase ${sequence}`,
    type: 'action-project',
    status: 'active',
    columns: sequence === 1 ? 5 : 4,
    mobile: { ...DEFAULT_PROJECT_MOBILE_LAYOUT },
    sourceMode: 'live-projects',
    designStyle: 'overlap-gallery',
    photoFraming: 'square',
    sectionHeading: 'Our Latest Projects',
    selectedProjectIds: [],
    maxItems: sequence === 1 ? 5 : 4,
    galleryAutoplay: true,
    galleryIntervalMs: 3500,
    cards,
    updatedAt: new Date().toISOString(),
  };
};

export const normalizeProjectGadgetDesignStyle = (value: unknown): ProjectGadgetDesignStyle => {
  if (value === 'flyer-poster-3d' || value === 'editorial-spotlight' || value === 'overlap-gallery') {
    return value;
  }
  return 'overlap-gallery';
};

export const normalizeProjectGadgetPhotoFraming = (value: unknown): ProjectGadgetPhotoFraming => {
  if (
    value === 'square' ||
    value === 'balanced' ||
    value === 'photo' ||
    value === 'wide' ||
    value === 'widescreen' ||
    value === 'social' ||
    value === 'poster' ||
    value === 'auto'
  ) {
    return value;
  }
  return 'square';
};

export const normalizeProjectGadgetConfig = (
  value: unknown,
  sequence = 1,
): ProjectGadgetConfig => {
  const fallback = createProjectGadgetConfig(sequence);
  const source = value && typeof value === 'object' ? value as Partial<ProjectGadgetConfig> : {};
  const rawCards = Array.isArray(source.cards) ? source.cards : [];
  const hasSelectedProjects = Array.isArray(source.selectedProjectIds) && source.selectedProjectIds.length > 0;
  const sourceMode: ProjectGadgetSourceMode = source.sourceMode === 'manual'
    ? 'manual'
    : source.sourceMode === 'live-projects'
      ? 'live-projects'
      : hasSelectedProjects || rawCards.length === 0
        ? 'live-projects'
        : 'manual';
  const designStyle = normalizeProjectGadgetDesignStyle(source.designStyle);
  const photoFraming = normalizeProjectGadgetPhotoFraming(source.photoFraming);
  return {
    ...fallback,
    ...source,
    id: text(source.id, fallback.id),
    instanceCode: text(source.instanceCode, fallback.instanceCode),
    name: text(source.name, fallback.name),
    type: 'action-project',
    status: source.status === 'inactive' ? 'inactive' : 'active',
    columns: columns(source.columns),
    mobile: normalizeMobileLayout(source.mobile, DEFAULT_PROJECT_MOBILE_LAYOUT, [1, 2]),
    sourceMode,
    designStyle,
    photoFraming,
    sectionHeading: typeof source.sectionHeading === 'string' ? source.sectionHeading.trim() : fallback.sectionHeading,
    selectedProjectIds: Array.isArray(source.selectedProjectIds)
      ? source.selectedProjectIds.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      : [],
    maxItems: Math.max(1, Math.min(24, Number(source.maxItems) || 4)),
    galleryAutoplay: source.galleryAutoplay !== false,
    galleryIntervalMs: Math.max(1500, Math.min(15000, Number(source.galleryIntervalMs) || 3500)),
    cards: defaultCards.map((card, index) => normalizeCard(rawCards[index], card)),
    updatedAt: text(source.updatedAt, fallback.updatedAt),
  };
};

export const projectGadgetVisibleCards = (config: ProjectGadgetConfig): ProjectGadgetCard[] => (
  config.cards.slice(0, config.columns).filter(card => card.enabled)
);
