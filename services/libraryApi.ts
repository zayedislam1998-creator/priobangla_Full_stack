import { libraryChanged } from './librarySync.ts';
export function libraryQuery(options: Record<string, string | number | boolean | null | undefined>) {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(options)) {
    if (value !== undefined) query.set(name, value === null ? '' : String(value));
  }
  return query.size ? '?' + query : '';
}

export async function libraryRequest<T>(route: string, method = 'GET', value?: unknown, signal?: AbortSignal): Promise<T> {
  const data = await localRequest<T>('/api/library/' + route, method, value, signal);
  if (method !== 'GET') libraryChanged(route);
  return data;
}

export async function localRequest<T>(route: string, method = 'GET', value?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(route, {
    method, signal, cache: 'no-store',
    ...(value !== undefined && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }),
  });
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('Start the local app server to access this feature.');
  }
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data?.error || 'The request failed.'), {status: response.status});
  return data as T;
}
