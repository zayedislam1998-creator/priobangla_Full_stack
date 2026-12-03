import type { ApplicationStatus, ProjectApplicationInput, ProjectApplicationRecord } from '../domain/projects';
import { libraryQuery, localRequest } from './libraryApi';
import type { ProjectPage } from './projectRepository';

export const projectApplicationService = {
  submit(slug: string, input: ProjectApplicationInput): Promise<{ id: string; status: ApplicationStatus }> {
    return localRequest('/api/projects/' + encodeURIComponent(slug) + '/apply', 'POST', input);
  },
  status(reference: string, email: string): Promise<{ status: ApplicationStatus }> {
    return localRequest('/api/projects/status', 'POST', { reference, email });
  },
  list(status?: ApplicationStatus, cursor?: string, signal?: AbortSignal): Promise<ProjectPage<ProjectApplicationRecord>> {
    return localRequest('/api/projects/applications' + libraryQuery({ status, cursor, limit: 24 }), 'GET', undefined, signal);
  },
  review(id: string, from: ApplicationStatus, status: ApplicationStatus): Promise<ProjectApplicationRecord> {
    return localRequest('/api/projects/applications/' + id, 'PATCH', { from, status });
  },
};
