import { libraryChanged } from './librarySync';
import { directMediaUploadLimitMb, mediaUploadLimitMb } from '../domain/media';
import type {
  ImageEditOptions,
  MediaFileRecord,
  MediaFolderRecord,
  MediaLibraryStats,
  MediaVariant,
  OptimizeApplyResult,
  OptimizeMode,
  OptimizeOptions,
  OptimizePreviewItem,
} from '../domain/media';
import { libraryQuery, libraryRequest, localRequest } from './libraryApi';
import { mediaRepository, type MediaPage } from './mediaRepository';

export interface MediaFolder {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  createdAt: string;
  fileCount?: number;
  totalFileCount?: number;
  subfolderCount?: number;
}

export interface MediaFile {
  id: string;
  name: string;
  url: string;
  type: 'photo' | 'video' | 'other';
  size: number;
  folder: string;
  folderId: string;
  uploadedAt: string;
  width?: number;
  height?: number;
  alt?: string;
  variants?: Record<string, MediaVariant>;
  isPublic?: boolean;
  mime?: string;
}

export interface MediaFilePage { items: MediaFile[]; cursor: string | null; hasMore: boolean }

function folderView(folder: MediaFolderRecord): MediaFolder {
  return { ...folder, createdAt: String(folder.createdAt ?? '') };
}

function fileView(file: MediaFileRecord): MediaFile {
  return {
    id: file.id, name: file.name, url: file.original.url, type: file.type, size: file.bytes,
    folder: file.folderId, folderId: file.folderId, uploadedAt: String(file.createdAt ?? ''),
    width: file.width, height: file.height, variants: file.variants, alt: file.alt,
    isPublic: file.isPublic, mime: file.mime,
  };
}

async function resolveFolder(value: string, create = false) {
  if (!value || value === 'all') return null;
  if (/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value)) return value;
  const existing = await mediaRepository.findFolderBySlug(value);
  if (existing) return existing.id;
  if (create) {
    try { return await mediaRepository.createFolder({ name: value, slug: value, parentId: null }); }
    catch (error) {
      const concurrent = await mediaRepository.findFolderBySlug(value);
      if (concurrent) return concurrent.id;
      throw error;
    }
  }
  throw new Error('Folder was not found.');
}

export const mediaService = {
  async getFolders(parentId: string | null = null, _force = false): Promise<MediaFolder[]> {
    return (await mediaRepository.listFolders(parentId)).map(folderView);
  },

  async allFolders(signal?: AbortSignal) { return (await mediaRepository.listFolders(undefined, signal)).map(folderView); },

  async addFolder(name: string, parentId: string | null = null): Promise<MediaFolder> {
    return folderView(await libraryRequest('folders', 'POST', { name, parentId }));
  },

  async moveFolder(id: string, parentId: string | null) {
    return libraryRequest('folders/' + id, 'PATCH', { parentId });
  },

  async copyFile(id: string, folderId: string) {
    return libraryRequest('files/' + id + '/copy', 'POST', { folderId });
  },

  async renameFolder(id: string, name: string) { return libraryRequest('folders/' + id, 'PATCH', { name }); },

  async deleteFolder(folderId: string): Promise<void> { await mediaRepository.markFolderTrash(folderId); },

  async browse(options: { folder?: string | null; q?: string; type?: string; trash?: boolean; sort?: string; limit?: number; cursor?: string }, signal?: AbortSignal): Promise<MediaFilePage> {
    const result = await libraryRequest<MediaPage<MediaFileRecord>>('files' + libraryQuery({
      ...options, trash: options.trash ? 1 : undefined,
    }), 'GET', undefined, signal);
    return { ...result, items: result.items.map(fileView) };
  },

  async getStats(signal?: AbortSignal): Promise<MediaLibraryStats> {
    return libraryRequest<MediaLibraryStats>('stats', 'GET', undefined, signal);
  },

  async listFiles(folderSlug: string, pageSize = 40, cursor?: string): Promise<MediaFilePage> {
    return this.browse({ folder: folderSlug === 'all' ? 'all' : await resolveFolder(folderSlug), limit: pageSize, cursor });
  },

  async getFiles(folderSlug?: string): Promise<MediaFile[]> {
    return (await this.listFiles(folderSlug ?? 'all', 100)).items;
  },

  async getFilesByIds(fileIds: string[]): Promise<MediaFile[]> {
    return (await mediaRepository.getFilesByIds(fileIds)).map(fileView);
  },

  async uploadFile(file: File, folderSlug?: string, onProgress?: (pct: number) => void, signal?: AbortSignal): Promise<MediaFile> {
    const mb = 1024 * 1024;
    if (file.size > mediaUploadLimitMb * mb) throw new Error(`A file cannot exceed ${mediaUploadLimitMb} MB.`);
    const folder = await resolveFolder(folderSlug ?? '', true);
    if (signal?.aborted) throw new DOMException('Upload cancelled.', 'AbortError');
    if (file.size > directMediaUploadLimitMb * mb) {
      return this.uploadFileChunked(file, folder, onProgress, signal);
    }
    const uploaded = await new Promise<MediaFile | null>((resolve, reject) => {
      const request = new XMLHttpRequest();
      const abort = () => request.abort();
      request.open('POST', '/api/library/files' + libraryQuery({ name: file.name, folder }));
      request.setRequestHeader('Content-Type', 'application/octet-stream');
      request.responseType = 'json';
      request.upload.onprogress = event => {
        if (event.lengthComputable && event.total) onProgress?.(Math.min(99, Math.floor(event.loaded * 100 / event.total)));
      };
      request.onload = () => {
        if (request.status === 201 && request.response?.id) {
          libraryChanged('files');
          resolve(fileView(request.response));
        } else if (request.status === 413 && !request.response?.error) {
          resolve(null);
        } else {
          const message = request.status === 408 || request.status === 504 ? 'The hosting request timed out. Please try the upload again.' : `Upload failed (HTTP ${request.status}).`;
          reject(new Error(request.response?.error || message));
        }
      };
      request.onerror = () => reject(new Error('Upload could not reach the server.'));
      request.onabort = () => reject(new DOMException('Upload cancelled.', 'AbortError'));
      request.onloadend = () => signal?.removeEventListener('abort', abort);
      signal?.addEventListener('abort', abort, { once: true });
      request.send(file);
    });
    if (uploaded) {
      onProgress?.(100);
      return uploaded;
    }
    onProgress?.(0);
    return this.uploadFileChunked(file, folder, onProgress, signal);
  },

  async uploadFileChunked(file: File, folderId: string | null, onProgress?: (pct: number) => void, signal?: AbortSignal): Promise<MediaFile> {
    const init = await libraryRequest<{ uploadId: string; chunkSizeBytes: number }>(
      'uploads/init',
      'POST',
      { filename: file.name, folderId, totalBytes: file.size },
      signal,
    );
    const minimumChunkSize = 1024 * 1024;
    let chunkSize = Math.max(minimumChunkSize, init.chunkSizeBytes || 8 * minimumChunkSize);
    let offset = 0;
    try {
      while (offset < file.size) {
        if (signal?.aborted) throw new DOMException('Upload cancelled.', 'AbortError');
        const end = Math.min(file.size, offset + chunkSize);
        const slice = file.slice(offset, end);
        const response = await fetch('/api/library/uploads/' + init.uploadId + '/chunk?offset=' + offset, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: slice,
          signal,
        });
        const result = await response.json().catch(() => null);
        if (response.status === 413 && !result?.error && chunkSize > minimumChunkSize) {
          chunkSize = Math.max(minimumChunkSize, Math.floor(chunkSize / 2));
          continue;
        }
        if (!response.ok) throw new Error(result?.error || `Chunk upload failed (HTTP ${response.status}).`);
        offset = end;
        onProgress?.(Math.min(99, Math.floor((offset * 100) / file.size)));
      }
      const completed = await libraryRequest<MediaFileRecord>(
        'uploads/' + init.uploadId + '/complete',
        'POST',
        {},
        signal,
      );
      onProgress?.(100);
      libraryChanged('files');
      return fileView(completed);
    } catch (error) {
      void fetch('/api/library/uploads/' + init.uploadId, { method: 'DELETE' }).catch(() => {});
      throw error;
    }
  },

  async importImage(url: string, folderId?: string | null, signal?: AbortSignal, notifySync = true) {
    const result = notifySync
      ? await libraryRequest<{file: MediaFileRecord; duplicate: boolean}>('import', 'POST', { url, folderId }, signal)
      : await localRequest<{file: MediaFileRecord; duplicate: boolean}>('/api/library/import', 'POST', { url, folderId }, signal);
    return { file: fileView(result.file), duplicate: result.duplicate };
  },

  async getDeleteImpact(fileId: string) {
    return libraryRequest<{albumItems: number; displays: number; total: number}>('files/' + fileId + '/usage');
  },

  async deleteFile(fileId: string, hardDelete = false): Promise<void> {
    if (hardDelete) await mediaRepository.hardDeleteFileMetadata(fileId);
    else await mediaRepository.markFileTrash(fileId);
  },

  async restore(fileId: string) { return libraryRequest('files/' + fileId, 'PATCH', { action: 'restore' }); },

  async renameFile(fileId: string, name: string): Promise<void> { await mediaRepository.updateFile(fileId, { name }); },

  async moveFile(fileId: string, folder: string): Promise<void> {
    await mediaRepository.moveFile(fileId, await resolveFolder(folder) ?? '');
  },

  async updateDetails(fileId: string, alt: string, isPublic: boolean) {
    return fileView(await libraryRequest('files/' + fileId, 'PATCH', { alt, isPublic }));
  },

  async editImage(fileId: string, rotate: number, square: boolean) {
    return fileView(await libraryRequest('files/' + fileId + '/edit', 'POST', { rotate, square }));
  },

  async editImageAdvanced(fileId: string, options: ImageEditOptions) {
    const updated = await libraryRequest<MediaFileRecord>('files/' + fileId + '/edit', 'POST', options);
    libraryChanged('files');
    return fileView(updated);
  },

  async previewOptimize(ids: string[], options: OptimizeOptions, signal?: AbortSignal) {
    return localRequest<{ items: OptimizePreviewItem[] }>('/api/library/files/optimize-preview', 'POST', { ids, ...options }, signal);
  },

  async optimizeFiles(
    ids: string[],
    options: OptimizeOptions,
    mode: OptimizeMode,
    deleteOriginals = false,
    draftIds?: Record<string, string>,
  ) {
    const result = await libraryRequest<{ results: OptimizeApplyResult[] }>(
      'files/optimize',
      'POST',
      { ids, ...options, mode, deleteOriginals, ...(draftIds && { draftIds }) },
    );
    libraryChanged('files');
    return result;
  },

  async bulkAction(ids: string[], action: 'move' | 'trash' | 'restore' | 'delete', folderId?: string | null) {
    const result = await libraryRequest<{ succeeded: number; failed: Array<{ id: string; error: string }> }>(
      'files/bulk',
      'POST',
      { ids, action, ...(folderId !== undefined && { folderId }) },
    );
    libraryChanged('files');
    return result;
  },

  async downloadZip(ids: string[]) {
    const response = await fetch('/api/library/files/zip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.error || 'Could not create ZIP archive.');
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'priobangla-files.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
};
