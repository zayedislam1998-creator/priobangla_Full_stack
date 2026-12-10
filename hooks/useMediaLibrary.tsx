import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { keepPreviousData, QueryClient, QueryClientProvider, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { mediaService } from '../services/mediaService';
import { watchLibrary, type LibraryArea } from '../services/librarySync';

export function LibraryProvider({ children }: { children: ReactNode }) {
  // This cache lives only for the current signed-in dashboard.
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: {
    staleTime: Infinity, gcTime: 300_000, refetchInterval: false,
    refetchOnMount: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    retry: (count, error) => {
      const status = (error as Error & {status?:number}).status;
      return count < 2 && (!status || status >= 500 || status === 429 || status === 408);
    },
    retryDelay: attempt => 450 * (attempt + 1),
  } } }));
  useEffect(() => {
    const pending = new Set<LibraryArea>();
    let timer: number | undefined;
    const stop = watchLibrary(area => {
      pending.add(area);
      if (area === 'folders') pending.add('files');
      if (area === 'files') pending.add('albums');
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        for (const key of pending) {
          const filter = { queryKey: ['library', key] };
          // A read started before an upload must not overwrite the new result.
          void client.cancelQueries(filter).then(() => client.invalidateQueries(filter));
        }
        pending.clear();
      }, 120);
    });
    return () => { stop(); window.clearTimeout(timer); };
  }, [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export function useMediaLibrary(folder: string | null, search = '', type = '', trash = false, enabled = true, sort = 'newest') {
  const [q, setQuery] = useState(search.trim());
  useEffect(() => {
    if (!search.trim()) { setQuery(''); return; }
    const timer = window.setTimeout(() => setQuery(search.trim()), 180);
    return () => window.clearTimeout(timer);
  }, [search]);
  const directories = useQuery({
    queryKey: ['library','folders'],
    queryFn: ({signal}) => mediaService.allFolders(signal), enabled,
  });
  const scope = {folder, q, type, trash, sort};
  const listing = useInfiniteQuery({
    queryKey: ['library','files',scope],
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam,signal}) => mediaService.browse({...scope,cursor:pageParam},signal),
    getNextPageParam: page => page.cursor ?? undefined, enabled,
    placeholderData: keepPreviousData,
  });
  const files = useMemo(() => [...new Map((listing.data?.pages ?? []).flatMap(page => page.items.map(file => [file.id,file] as const))).values()], [listing.data]);
  const error = directories.error ?? listing.error;
  const forbidden = [401,403].includes((error as Error & {status?:number})?.status ?? 0);
  return {
    files: forbidden ? [] : files, folders: forbidden ? [] : directories.data ?? [],
    folderMissing: Boolean(enabled && folder && folder !== 'all' && directories.isSuccess && !directories.isFetching &&
      !directories.data.some(item => item.id === folder)),
    loading: enabled && (directories.isLoading || listing.isLoading || listing.isFetchingNextPage || q !== search.trim()),
    refreshing: listing.isFetching || directories.isFetching,
    loadError: error?.message ?? (listing.isPaused || directories.isPaused ? 'Offline. The library will retry when connected.' : undefined), cursor: listing.hasNextPage,
    refresh: () => { void directories.refetch(); void listing.refetch(); },
    loadMore: () => { if (!listing.isFetching) void listing.fetchNextPage(); },
  };
}
