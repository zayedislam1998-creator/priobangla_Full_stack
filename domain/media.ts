export type MediaKind = 'photo' | 'video' | 'other';
export type MediaStatus = 'active' | 'trash';
export type AlbumMediaType = 'photo' | 'video';
export type DisplayKind = 'slider' | 'banner' | 'tabs' | 'grid' | 'wide_slider' | 'video_gallery' | 'social_magic';
export type DisplayPlacement = 'home_hero' | 'home_showcase' | 'home_banner' | 'home_tabs' | 'home_grid' | 'home_video_gallery' | 'home_social_magic' | 'unassigned';
export type DisplayLoadStrategy = 'eager' | 'viewport' | 'interaction';

export interface MediaVariant {
  url: string;
  width: number;
  height: number;
  bytes?: number;
  format?: string;
}

export interface MediaFolderRecord {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  status: MediaStatus;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  fileCount?: number;
  totalFileCount?: number;
  subfolderCount?: number;
}

export interface MediaFileRecord {
  id: string;
  folderId: string;
  name: string;
  type: MediaKind;
  mime: string;
  bytes: number;
  isPublic?: boolean;
  width?: number;
  height?: number;
  checksum?: string;
  original: MediaVariant;
  variants: Record<string, MediaVariant>;
  alt: string;
  status: MediaStatus;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MediaAlbumRecord {
  id: string;
  /** Optional type-scoped identity for structured builders such as E-GALLERY-001. */
  instanceCode?: string;
  name: string;
  type: AlbumMediaType;
  coverFileId: string | null;
  itemCount: number;
  visibility: 'public' | 'private';
  status: MediaStatus;
  createdBy: string;
  albumPurpose?: 'gallery' | 'event_gallery' | 'service_project';
  eventId?: string;
  eventYear?: string;
  eventGallery?: string;
  eventCategory?: string;
  eventSubcategory?: string;
  eventRouteKey?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AlbumItemRecord {
  id: string;
  fileId: string | null;
  externalUrl?: string;
  position: number;
  caption: string;
  altOverride: string;
  createdAt?: unknown;
}

export interface GalleryDisplayBehavior extends Record<string, unknown> {
  /** When the display is allowed to mount and resolve its media. */
  loadStrategy?: DisplayLoadStrategy;
  /** Shared master switch for any automatic movement in the display. */
  autoplay?: boolean;
}

export interface GalleryDisplayRecord {
  id: string;
  /** Human-readable, type-scoped identity such as W-SLIDER-001. */
  instanceCode?: string;
  name: string;
  kind: DisplayKind;
  sourceAlbumIds: string[];
  sourceFileIds: string[];
  placement: DisplayPlacement;
  behavior: GalleryDisplayBehavior;
  status: 'active' | 'inactive';
  updatedAt?: unknown;
}

export interface ResolvedDisplayItem {
  id: string;
  fileId: string | null;
  /** @deprecated Kept for legacy renderers; use the context-specific URLs below. */
  url: string;
  thumbnailUrl?: string;
  cardUrl?: string;
  displayUrl?: string;
  width?: number;
  height?: number;
  caption: string;
  altOverride: string;
  position: number;
}

export interface ResolvedDisplaySource {
  albumId: string;
  label: string;
  items: ResolvedDisplayItem[];
}

export interface ReferenceHealth {
  healthy: boolean;
  missingAlbumIds: string[];
  missingFileIds: string[];
}

export const mediaUploadLimitMb = 512;
export const directMediaUploadLimitMb = 20;

export function effectiveMediaFileLimitMb(value: unknown) {
  const limit = Number(value);
  return Number.isInteger(limit) && limit > 0 ? Math.min(limit, mediaUploadLimitMb) : mediaUploadLimitMb;
}

export interface MediaPolicy {
  maxFileSizeMb: number;
  chunkSizeMb: number;
  defaultOptimizeQuality: number;
}

export interface MediaLibraryStats {
  storageWarning?: string | null;
  totalFiles: number;
  totalBytes: number;
  trashFiles: number;
  trashBytes: number;
  photos: number;
  videos: number;
  others: number;
  folders: number;
  policy: MediaPolicy;
}

export type OptimizeFormat = 'keep' | 'auto' | 'jpeg' | 'png' | 'webp' | 'avif';
export type OptimizeMode = 'replace' | 'copy';
export type ResizeFitMode = 'inside' | 'cover' | 'contain';

export interface OptimizeOptions {
  quality: number;
  maxWidth: number;
  maxLongEdge?: number;
  targetWidth?: number;
  targetHeight?: number;
  fit?: ResizeFitMode;
  targetSizeKb?: number;
  format: OptimizeFormat;
  stripMetadata?: boolean;
}

export interface OptimizePreviewItem {
  id: string;
  draftId?: string;
  name: string;
  currentBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  savedPercent: number;
  currentWidth: number;
  currentHeight: number;
  width: number;
  height: number;
  currentMime: string;
  targetMime: string;
  effectiveQuality?: number;
  error?: string;
}

export interface OptimizeApplyResult {
  id: string;
  newId?: string;
  name: string;
  previousBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  deletedOriginal: boolean;
  file?: MediaFileRecord;
  error?: string;
}

export interface ImageEditOptions {
  crop?: { x: number; y: number; width: number; height: number };
  rotate?: number;
  square?: boolean;
  flipX?: boolean;
  flipY?: boolean;
  resize?: { width?: number; height?: number; fit?: ResizeFitMode };
  brightness?: number;
  contrast?: number;
  saturation?: number;
  quality?: number;
  format?: 'keep' | 'jpeg' | 'png' | 'webp' | 'avif';
  stripMetadata?: boolean;
  mode?: 'copy' | 'replace';
}
