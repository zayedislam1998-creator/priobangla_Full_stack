import type { EventDraft, EventMode, EventRecord } from '../domain/events';
import { libraryQuery, localRequest } from './libraryApi';

export interface EventPage { items: EventRecord[]; cursor: string | null; hasMore: boolean }

export const eventRepository = {
  list(filters: { mode?: EventMode; year?: string; limit?: number; cursor?: string } = {}, signal?: AbortSignal): Promise<EventPage> {
    return localRequest('/api/events' + libraryQuery(filters), 'GET', undefined, signal);
  },

  listManaged(q = '', cursor?: string, signal?: AbortSignal): Promise<EventPage> {
    return localRequest('/api/events/manage' + libraryQuery({ q, cursor, limit: 30 }), 'GET', undefined, signal);
  },

  save(id: string | null, draft: EventDraft): Promise<EventRecord> {
    return localRequest('/api/events/manage' + (id ? '/' + id : ''), id ? 'PUT' : 'POST', draft);
  },
};
