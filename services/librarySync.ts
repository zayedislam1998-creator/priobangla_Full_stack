// Only the resource name crosses tabs. Each dashboard fetches its own authorized data.
export type LibraryArea = 'files' | 'folders' | 'albums';
const topic = 'prio-library-change';

export function libraryChanged(route: string) {
  if (typeof window === 'undefined') return;
  const resource = route.split(/[/?]/)[0];
  const area: LibraryArea = resource === 'folders' || resource === 'albums' ? resource : 'files';
  window.dispatchEvent(new CustomEvent(topic, { detail: area }));
  try {
    localStorage.setItem(topic, area + ':' + crypto.randomUUID());
  } catch { /* Local notifications still work with browser storage disabled. */ }
}

export function watchLibrary(listener: (area: LibraryArea) => void) {
  function local(event: Event) { listener((event as CustomEvent<LibraryArea>).detail); }
  function remote(event: StorageEvent) {
    if (event.key !== topic) return;
    const area = event.newValue?.split(':')[0];
    if (area === 'files' || area === 'folders' || area === 'albums') listener(area);
  }
  window.addEventListener(topic, local);
  window.addEventListener('storage', remote);
  return () => {
    window.removeEventListener(topic, local);
    window.removeEventListener('storage', remote);
  };
}
