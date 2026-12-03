import React, { lazy, Suspense, useEffect, useState } from 'react';
import { pages, inspectCanvas, type Canvas } from '../domain/visual';
import { localRequest } from '../services/libraryApi';
const CanvasView = lazy(() => import('./VisualBlocks').then((m) => ({ default: m.VisualCanvas })));

export function VisualPage({ page, children }: { page: string; children: React.ReactNode }) {
  const [canvas, set] = useState<Canvas | null>(null);
  useEffect(() => {
    if (!pages.includes(page)) return;
    let active = true;
    let currentAbort: AbortController | null = null;
    const load = () => {
      currentAbort?.abort();
      const abort = new AbortController();
      currentAbort = abort;
      localRequest<Canvas | null>('/api/cms/visual/' + page.toLowerCase(), 'GET', undefined, abort.signal)
        .then((value) => {
          if (value) inspectCanvas(value, true);
          if (active && !abort.signal.aborted) set(value);
        })
        .catch(() => {
          if (active && !abort.signal.aborted) set(null);
        });
    };
    load();
    window.addEventListener('prio-visual-changed', load);
    return () => {
      active = false;
      currentAbort?.abort();
      window.removeEventListener('prio-visual-changed', load);
    };
  }, [page]);
  return canvas ? (
    <Suspense fallback={children}>
      <CanvasView canvas={canvas} original={children} />
    </Suspense>
  ) : (
    <>{children}</>
  );
}
