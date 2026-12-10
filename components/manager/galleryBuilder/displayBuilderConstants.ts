import type { DisplayKind, DisplayPlacement } from '../../../domain/media';
import { getHomeGadgetPlacementLabel } from '../../../services/homeGadgetCatalog';

export const id = (prefix: string) => `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
export const defaultPlacement: Record<DisplayKind, DisplayPlacement> = {
  wide_slider: 'home_hero', slider: 'home_showcase', banner: 'home_banner', tabs: 'home_tabs', grid: 'home_grid', video_gallery: 'home_video_gallery', social_magic: 'home_social_magic'
};
export const placementLabels: Record<DisplayPlacement, string> = {
  home_hero: getHomeGadgetPlacementLabel('home_hero'),
  home_showcase: getHomeGadgetPlacementLabel('home_showcase'),
  home_banner: getHomeGadgetPlacementLabel('home_banner'),
  home_tabs: getHomeGadgetPlacementLabel('home_tabs'),
  home_grid: getHomeGadgetPlacementLabel('home_grid'),
  home_video_gallery: getHomeGadgetPlacementLabel('home_video_gallery'),
  home_social_magic: getHomeGadgetPlacementLabel('home_social_magic'),
  unassigned: getHomeGadgetPlacementLabel('unassigned'),
};

export type TabSourceDraft = {
  id: string;
  label: string;
  albumId?: string;
  folderId?: string;
  fileIds: string[];
};
