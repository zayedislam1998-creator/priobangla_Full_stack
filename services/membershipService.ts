import type { User } from '../types';
import { libraryQuery, localRequest } from './libraryApi';
import type { ProjectPage } from './projectRepository';

export interface MembershipRequest {
  id: string;
  accountId: string;
  kind: 'NEW' | 'RENEWAL';
  status: 'SUBMITTED' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  submittedAt: string;
  plan: { name: string };
  account?: { email: string; profile: { displayName: string } | null };
}

export interface MemberDocument {
  id: string;
  name: string;
  byteSize: number;
  url: string;
}

const request = <T>(route: string, method = 'GET', body?: unknown) => localRequest<T>('/api/membership/' + route, method, body);
export const membershipService = {
  current: () => request<{member: User; requests: MembershipRequest[]}>('me'),
  apply: (planId: string) => request<MembershipRequest>('requests', 'POST', { planId, consent: true }),
  listRequests: (cursor?: string) => request<ProjectPage<MembershipRequest>>('requests' + libraryQuery({ cursor })),
  decide: (id: string, status: 'APPROVED' | 'REJECTED') => request<MembershipRequest>('requests/' + id, 'PATCH', { status }),
  documents: (account?: string) => request<MemberDocument[]>('documents' + libraryQuery({ account })),
  async upload(file: File): Promise<MemberDocument> {
    const response = await fetch('/api/membership/documents' + libraryQuery({ name: file.name }), {
      method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Document upload failed.');
    return data;
  },
};
