import type { AlbumItemRecord, AlbumMediaType, MediaAlbumRecord, MediaFileRecord } from '../domain/media';
import { libraryQuery, libraryRequest } from './libraryApi';
import { displayMediaUrls } from './mediaVariants';

export interface PublicAlbum extends MediaAlbumRecord { cover: MediaFileRecord | null }
export interface PublicAlbumItem extends AlbumItemRecord {
  file: MediaFileRecord | null;
  url: string;
  thumbnailUrl?: string;
  displayUrl?: string;
}
export interface PublicAlbumPage { items: PublicAlbum[]; cursor: string | null; hasMore: boolean }
export interface PublicAlbumItemPage { items: PublicAlbumItem[]; cursor: string | null; hasMore: boolean }

export const publicGalleryService = {
  async listAlbumPage(type: AlbumMediaType, pageSize = 12, cursor?: string): Promise<PublicAlbumPage> {
    return libraryRequest('albums' + libraryQuery({ type, limit: pageSize, cursor, public: 1 }));
  },

  async listAlbums(type: AlbumMediaType, pageSize = 48): Promise<PublicAlbum[]> {
    return (await this.listAlbumPage(type, pageSize)).items;
  },

  async listAlbumItemPage(albumId: string, pageSize = 40, cursor?: string): Promise<PublicAlbumItemPage> {
    const page = await libraryRequest<{items: (AlbumItemRecord & { file: MediaFileRecord })[]; cursor: string | null; hasMore: boolean}>(
      'albums/' + albumId + '/items' + libraryQuery({ limit: pageSize, cursor, public: 1 }),
    );
    const items = page.items.map(item => {
      const { file } = item;
      const urls = file ? displayMediaUrls(file) : null;
      return {
        ...item,
        file,
        url: urls?.cardUrl || item.externalUrl || '',
        thumbnailUrl: urls?.thumbnailUrl,
        displayUrl: urls?.displayUrl,
      };
    });
    return { items, cursor: page.cursor, hasMore: page.hasMore };
  },

  async listAlbumItems(albumId: string, pageSize = 40): Promise<PublicAlbumItem[]> {
    return (await this.listAlbumItemPage(albumId, pageSize)).items;
  },
};
