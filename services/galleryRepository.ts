import type { AlbumItemRecord, AlbumMediaType, GalleryDisplayRecord, MediaAlbumRecord, MediaFileRecord, ReferenceHealth, ResolvedDisplayItem, ResolvedDisplaySource } from '../domain/media';

import { libraryQuery, libraryRequest } from './libraryApi';

import { cmsApi, subscribeCms } from './cmsApi';
import { mediaRepository } from './mediaRepository';
import { displayMediaUrls } from './mediaVariants';
const DISPLAY_CHANGED = 'prio-displays-changed';

async function buildResolvedSources(display: GalleryDisplayRecord): Promise<ResolvedDisplaySource[]> {
  const result: ResolvedDisplaySource[] = [];
  const labelMap = (display.behavior?.sourceLabels as Record<string, string> | undefined) || {};
  const directSourceLabel = typeof display.behavior?.directSourceLabel === 'string' && display.behavior.directSourceLabel.trim()
    ? display.behavior.directSourceLabel.trim()
    : display.kind === 'video_gallery' ? 'Featured Videos' : 'Featured gallery';

  if (display.sourceAlbumIds?.length) {
    const albumResults = await Promise.all(
      display.sourceAlbumIds.map(async (albumId, idx) => {
        const page = await galleryRepository.listItems(albumId, 40);
        const items: ResolvedDisplayItem[] = page.items.map(item => {
          const urls = item.file ? displayMediaUrls(item.file) : null;
          return {
            id: item.id,
            fileId: item.fileId,
            url: urls?.cardUrl || item.externalUrl || '',
            thumbnailUrl: urls?.thumbnailUrl,
            cardUrl: urls?.cardUrl,
            displayUrl: urls?.displayUrl,
            width: urls?.width,
            height: urls?.height,
            caption: item.caption || '',
            altOverride: item.altOverride || item.file?.alt || '',
            position: item.position,
          };
        });
        return {
          albumId,
          label: labelMap[albumId] || `Collection ${idx + 1}`,
          items,
        };
      }),
    );
    result.push(...albumResults);
  }

  if (display.sourceFileIds?.length) {
    const files = await mediaRepository.getFilesByIds(display.sourceFileIds);
    const filesById = new Map(files.map(file => [file.id, file]));
    const items: ResolvedDisplayItem[] = display.sourceFileIds.flatMap((fileId, index): ResolvedDisplayItem[] => {
      const file = filesById.get(fileId);
      if (!file) return [];
      const urls = displayMediaUrls(file);
      return [{
        id: `direct-${file.id}`,
        fileId: file.id,
        url: urls.cardUrl,
        thumbnailUrl: urls.thumbnailUrl,
        cardUrl: urls.cardUrl,
        displayUrl: urls.displayUrl,
        width: urls.width,
        height: urls.height,
        caption: '',
        altOverride: file.alt || '',
        position: index,
      }];
    });
    if (items.length) {
      result.push({ albumId: 'direct', label: directSourceLabel, items });
    }
  }

  const externalUrls = Array.isArray(display.behavior?.externalUrls)
    ? display.behavior.externalUrls.map(String).filter(url => /^https?:\/\//i.test(url))
    : [];
  if (externalUrls.length) {
    const items: ResolvedDisplayItem[] = externalUrls.map((url, index) => ({
      id: `external-${index}`,
      fileId: null,
      url,
      caption: '',
      altOverride: '',
      position: index,
    }));
    const direct = result.find(source => source.albumId === 'direct');
    if (direct) direct.items.push(...items);
    else result.push({ albumId: 'direct', label: directSourceLabel, items });
  }

  return result;
}

export interface RepositoryPage<T> {
  items: T[];
  cursor: string | null;
  hasMore: boolean;
}

export const galleryRepository = {
  fileReferenceImpact(fileId: string): Promise<{ albumItems: number; displays: number }> {
    return libraryRequest('files/' + fileId + '/usage');
  },

  listAlbums(type: AlbumMediaType, pageSize = 24, cursor?: string): Promise<RepositoryPage<MediaAlbumRecord>> {
    return libraryRequest('albums' + libraryQuery({ type, limit: pageSize, cursor }));
  },

  getAlbum(albumId: string): Promise<MediaAlbumRecord> { return libraryRequest('albums/' + albumId); },

  async createAlbum(input: Pick<MediaAlbumRecord, 'name' | 'type' | 'coverFileId' | 'visibility'> & Partial<Pick<MediaAlbumRecord, 'instanceCode' | 'albumPurpose' | 'eventYear' | 'eventGallery' | 'eventCategory' | 'eventSubcategory' | 'eventRouteKey'>>): Promise<string> {
    return (await libraryRequest<MediaAlbumRecord>('albums', 'POST', {
      title: input.name, type: input.type, coverId: input.coverFileId,
      status: input.visibility === 'public' ? 'PUBLISHED' : 'DRAFT',
    })).id;
  },

  async updateAlbum(albumId: string, changes: Partial<Pick<MediaAlbumRecord, 'instanceCode' | 'name' | 'coverFileId' | 'visibility' | 'status' | 'albumPurpose' | 'eventYear' | 'eventGallery' | 'eventCategory' | 'eventSubcategory' | 'eventRouteKey'>>): Promise<void> {
    await libraryRequest('albums/' + albumId, 'PATCH', {
      title: changes.name, coverId: changes.coverFileId,
      status: changes.status === 'trash' ? 'ARCHIVED' : changes.visibility === 'public' ? 'PUBLISHED' : changes.visibility === 'private' ? 'DRAFT' : undefined,
    });
  },

  deleteAlbum(albumId: string): Promise<null> { return libraryRequest('albums/' + albumId, 'DELETE'); },

  listItems(albumId: string, pageSize = 50, cursor?: string): Promise<RepositoryPage<AlbumItemRecord & { file: MediaFileRecord }>> {
    return libraryRequest('albums/' + albumId + '/items' + libraryQuery({ limit: pageSize, cursor }));
  },

  async addItem(albumId: string, item: Omit<AlbumItemRecord, 'id' | 'createdAt'>): Promise<string> {
    return (await libraryRequest<AlbumItemRecord>('albums/' + albumId + '/items', 'POST', {
      action: 'add', assetId: item.fileId, caption: item.caption,
    })).id;
  },

  async removeItem(albumId: string, itemId: string): Promise<void> {
    await libraryRequest('albums/' + albumId + '/items', 'POST', { action: 'remove', itemId });
  },

  async updateItem(albumId: string, itemId: string, changes: Partial<Pick<AlbumItemRecord, 'caption' | 'altOverride' | 'position'>>): Promise<void> {
    await libraryRequest('albums/' + albumId + '/items', 'POST', { action: 'caption', itemId, caption: changes.caption ?? '' });
  },

  async moveItem(albumId: string, itemId: string, direction: 'up' | 'down'): Promise<void> {
    await libraryRequest('albums/' + albumId + '/items', 'POST', { action: 'move', itemId, direction });
  },

  async replaceItemOrder(albumId: string, orderedIds: string[]): Promise<void> {
    await libraryRequest('albums/' + albumId + '/items', 'POST', { action: 'reorder', ids: orderedIds });
  },

  async saveDisplay(display: GalleryDisplayRecord) {
    let behavior = display.behavior;
    try {
      const resolvedSources = await buildResolvedSources(display);
      behavior = {
        ...display.behavior,
        resolvedSources,
        manifestVersion: 2,
      };
    } catch {
      // Fall back to saving without pre-resolved manifest if a source lookup fails
    }
    await cmsApi.put('display', display.id, { ...display, behavior, updatedAt: new Date().toISOString() }, display.status === 'active' ? 'publish' : 'unpublish');
    window.dispatchEvent(new Event(DISPLAY_CHANGED));
  },

  listDisplays: () => cmsApi.list<GalleryDisplayRecord>('display', true),
  listActiveDisplays: () => cmsApi.list<GalleryDisplayRecord>('display'),

  subscribeActiveDisplays(onChange: (items: GalleryDisplayRecord[]) => void, onError?: (error: Error) => void) {
    const stopDisplay = subscribeCms(() => this.listActiveDisplays(), onChange, onError, DISPLAY_CHANGED);
    const onPublicMedia = () => {
      void this.listActiveDisplays().then(onChange).catch(error => onError?.(error as Error));
    };
    if (typeof window !== 'undefined') window.addEventListener('prio-public-media-changed', onPublicMedia);
    return () => {
      stopDisplay();
      if (typeof window !== 'undefined') window.removeEventListener('prio-public-media-changed', onPublicMedia);
    };
  },

  subscribeDisplays(onChange: (items: GalleryDisplayRecord[]) => void, onError?: (error: Error) => void) {
    return subscribeCms(() => this.listDisplays(), onChange, onError, DISPLAY_CHANGED);
  },

  async validateDisplayReferences(display: GalleryDisplayRecord): Promise<ReferenceHealth> {
    const [files, albums] = await Promise.all([
      mediaRepository.getFilesByIds(display.sourceFileIds),
      Promise.allSettled(display.sourceAlbumIds.map(id => this.getAlbum(id))),
    ]);
    const missingFileIds = display.sourceFileIds.filter(id => !files.some(file => file.id === id));
    const missingAlbumIds = display.sourceAlbumIds.filter((_id, index) => albums[index].status === 'rejected');
    return { healthy: !missingFileIds.length && !missingAlbumIds.length, missingFileIds, missingAlbumIds };
  },

  async deleteDisplay(id: string) {
    await cmsApi.remove('display', id);
    window.dispatchEvent(new Event(DISPLAY_CHANGED));
  },
};
