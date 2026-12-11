import { syncClient } from './syncClient.ts';

export type LibraryArea = 'files' | 'folders' | 'albums';

export function libraryChanged(route: string, revisions?: Record<string, number>) {
  const resource = route.split(/[/?]/)[0];
  const area: LibraryArea = resource === 'folders' || resource === 'albums' ? resource : 'files';
  syncClient.commitLocal(area, revisions);
}

export function watchLibrary(listener: (area: LibraryArea) => void | Promise<unknown>) {
  return syncClient.subscribeScope(['files', 'folders', 'albums'], scope => {
    if (scope === 'files' || scope === 'folders' || scope === 'albums') {
      return listener(scope);
    }
  });
}
