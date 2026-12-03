export interface PerformanceSnapshot {
  navigation: Record<string, number>;
  paints: Record<string, number>;
  lcp: number;
  cls: number;
  longestInteraction: number;
  resources: { count: number; bytes: number; images: number; scripts: number };
  marks: Record<string, number>;
}

const snapshot: PerformanceSnapshot = { navigation: {}, paints: {}, lcp: 0, cls: 0, longestInteraction: 0, resources: { count: 0, bytes: 0, images: 0, scripts: 0 }, marks: {} };
const round = (value: number) => Math.round(value * 10) / 10;
const publish = () => { document.documentElement.dataset.pbPerformance = JSON.stringify(snapshot); };

export const markPerformance = (name: string): void => { snapshot.marks[name] = round(performance.now()); performance.mark(`pb:${name}`); publish(); };
export const getPerformanceSnapshot = (): PerformanceSnapshot => structuredClone(snapshot);

export const startPerformanceMonitoring = (): void => {
  if (typeof window === 'undefined' || (window as any).__PB_PERFORMANCE__) return;
  (window as any).__PB_PERFORMANCE__ = { snapshot: getPerformanceSnapshot, mark: markPerformance };
  const observe = (type: string, callback: (entry: PerformanceEntry) => void) => {
    try { const observer = new PerformanceObserver(list => list.getEntries().forEach(callback)); observer.observe({ type, buffered: true } as PerformanceObserverInit); }
    catch { /* Unsupported metric must not affect application startup. */ }
  };
  observe('paint', entry => { snapshot.paints[entry.name] = round(entry.startTime); publish(); });
  observe('largest-contentful-paint', entry => { snapshot.lcp = round(entry.startTime); publish(); });
  observe('layout-shift', entry => { const value = entry as PerformanceEntry & { value: number; hadRecentInput: boolean }; if (!value.hadRecentInput) snapshot.cls = round(snapshot.cls + value.value); publish(); });
  observe('event', entry => { const value = entry as PerformanceEntry & { duration: number }; snapshot.longestInteraction = Math.max(snapshot.longestInteraction, round(value.duration)); publish(); });
  const recordLoad = () => {
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    if (navigation) snapshot.navigation = { ttfb: round(navigation.responseStart), domInteractive: round(navigation.domInteractive), load: round(navigation.loadEventEnd) };
    const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
    snapshot.resources = { count: resources.length, bytes: resources.reduce((sum, item) => sum + (item.transferSize || 0), 0), images: resources.filter(item => item.initiatorType === 'img').length, scripts: resources.filter(item => item.initiatorType === 'script').length };
    publish();
  };
  if (document.readyState === 'complete') recordLoad();
  else window.addEventListener('load', recordLoad, { once: true });
  publish();
};
