export type MediaOperationStatus = 'pending' | 'completed' | 'failed' | 'compensation_required';

export interface MediaOperationRecord {
  id: string;
  action: string;
  actorUid: string;
  status: MediaOperationStatus;
  targetType: 'file' | 'folder' | 'album' | 'display';
  targetId: string;
  requestId?: string;
  errorCode?: string;
  details?: Record<string, unknown>;
  createdAt?: unknown;
}

/** @deprecated No repository callers; no history-import or migration-management workflow is provided. */
export const operationRepository = {
  async create(input: Omit<MediaOperationRecord, 'id' | 'actorUid' | 'createdAt'>): Promise<string> {
    throw new Error("This feature requires the new local backend.");
  },

  async list(pageSize = 50, cursor?: string): Promise<{
    items: MediaOperationRecord[];
    cursor: string | null;
    hasMore: boolean;
  }> {
    return { items: [], cursor: null, hasMore: false };
  },

};
