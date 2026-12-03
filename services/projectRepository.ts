import type { ProjectDraft, ProjectRecord } from '../domain/projects';
import { emitCmsSync } from './cmsApi';
import { libraryQuery, localRequest } from './libraryApi';

export interface ProjectPage<T> { items: T[]; cursor: string | null; hasMore: boolean }

export const projectRepository = {
  list(cursor?: string, signal?: AbortSignal): Promise<ProjectPage<ProjectRecord>> {
    return localRequest('/api/projects' + libraryQuery({ cursor, limit: 18 }), 'GET', undefined, signal);
  },
  listManaged(q = '', cursor?: string, signal?: AbortSignal): Promise<ProjectPage<ProjectRecord>> {
    return localRequest('/api/projects/manage' + libraryQuery({ q, cursor, limit: 24 }), 'GET', undefined, signal);
  },
  get(slug: string, signal?: AbortSignal): Promise<ProjectRecord | null> {
    return fetch('/api/projects/' + encodeURIComponent(slug), { cache: 'no-store', signal }).then(async response => {
      if (response.status === 404) return null;
      if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) throw new Error('The project could not be loaded.');
      return response.json();
    });
  },
  async save(id: string | null, draft: ProjectDraft): Promise<ProjectRecord> {
    const saved = await localRequest<ProjectRecord>('/api/projects/manage' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', draft);
    emitCmsSync('prio-projects-changed');
    return saved;
  },
};
