import type { ContactSubmission } from '../types';

async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch(path, {
    method,
    cache: 'no-store',
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error(result?.error || 'The contact inbox is unavailable.');
  }
  return result as T;
}

export const contactService = {
  getSubmissions: () => request<ContactSubmission[]>('/api/contact/manage'),
  updateStatus: (submissionId: string, status: ContactSubmission['status']) =>
    request<ContactSubmission>('/api/contact/manage/' + encodeURIComponent(submissionId), 'PATCH', { status }),
};