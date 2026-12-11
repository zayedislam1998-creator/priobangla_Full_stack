import type { EventDraft, EventMode, EventRecord } from '../domain/events';
import { emitCmsSync } from './cmsApi';
import { libraryQuery, localRequest } from './libraryApi';

export interface EventPage { items: EventRecord[]; cursor: string | null; hasMore: boolean }

export const eventRepository = {
  list(filters: { mode?: EventMode; year?: string; limit?: number; cursor?: string } = {}, signal?: AbortSignal): Promise<EventPage> {
    return localRequest('/api/events' + libraryQuery(filters), 'GET', undefined, signal);
  },

  listManaged(q = '', cursor?: string, signal?: AbortSignal): Promise<EventPage> {
    return localRequest('/api/events/manage' + libraryQuery({ q, cursor, limit: 30 }), 'GET', undefined, signal);
  },

  async save(id: string | null, draft: EventDraft): Promise<EventRecord> {
    const saved = await localRequest<EventRecord>('/api/events/manage' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', draft);
    emitCmsSync('prio-events-changed');
    return saved;
  },
};
