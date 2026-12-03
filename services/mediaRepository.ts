import type { MediaFileRecord, MediaFolderRecord } from '../domain/media';
import { libraryQuery, libraryRequest } from './libraryApi';

export interface MediaPage<T> {
  items: T[];
  cursor: string | null;
  hasMore: boolean;
}

export const mediaRepository = {
  listFolders(parentId?: string | null, signal?: AbortSignal): Promise<MediaFolderRecord[]> {
    return libraryRequest('folders' + libraryQuery({ parent: parentId }), 'GET', undefined, signal);
  },

  async getFolder(folderId: string): Promise<MediaFolderRecord | null> {
    return (await this.listFolders()).find(folder => folder.id === folderId) ?? null;
  },

  async getFile(fileId: string): Promise<MediaFileRecord | null> {
    return (await this.getFilesByIds([fileId]))[0] ?? null;
  },

  async findFolderBySlug(slug: string): Promise<MediaFolderRecord | null> {
    return (await this.listFolders(null)).find(folder => folder.slug === slug) ?? null;
  },

  async createFolder(input: Pick<MediaFolderRecord, 'name' | 'slug' | 'parentId'>): Promise<string> {
    return (await libraryRequest<MediaFolderRecord>('folders', 'POST', input)).id;
  },

  async markFolderTrash(folderId: string): Promise<void> {
    await libraryRequest('folders/' + folderId, 'DELETE');
  },

  async listFiles(folderId: string | string[] | null, pageSize = 40, cursor?: string): Promise<MediaPage<MediaFileRecord>> {
    const ids = Array.isArray(folderId) ? folderId : [folderId];
    if (ids.length === 1) return libraryRequest('files' + libraryQuery({ folder: ids[0], limit: pageSize, cursor }));
    const results = await Promise.all(ids.map(folder => this.listFiles(folder, pageSize)));
    return { items: results.flatMap(result => result.items), cursor: null, hasMore: results.some(result => result.hasMore) };
  },

  async getFilesByIds(fileIds: string[]): Promise<MediaFileRecord[]> {
    const unique = Array.from(new Set(fileIds.filter(Boolean)));
    const batches: Promise<MediaFileRecord[]>[] = [];
    for (let offset = 0; offset < unique.length; offset += 100) {
      batches.push(libraryRequest('files' + libraryQuery({ ids: unique.slice(offset, offset + 100).join(',') })));
    }
    return (await Promise.all(batches)).flat();
  },

  async updateFile(fileId: string, changes: Partial<Pick<MediaFileRecord, 'name' | 'folderId' | 'alt' | 'isPublic'>>): Promise<void> {
    await libraryRequest('files/' + fileId, 'PATCH', changes);
  },

  async moveFile(fileId: string, folderId: string): Promise<void> {
    await this.updateFile(fileId, { folderId });
  },

  async markFileTrash(fileId: string): Promise<void> {
    await libraryRequest('files/' + fileId, 'PATCH', { action: 'trash' });
  },

  async hardDeleteFileMetadata(fileId: string): Promise<void> {
    await libraryRequest('files/' + fileId, 'DELETE');
  },
};
