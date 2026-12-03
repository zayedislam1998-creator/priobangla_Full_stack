'use client';

import { Component, StrictMode, useEffect, type ReactNode } from 'react';
import App from '../App';
import { startPerformanceMonitoring } from '../services/performanceMonitor';

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Prio Bangla failed to load.', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-white px-6 text-center text-slate-800">
          <div className="max-w-md">
            <h1 className="text-2xl font-bold">Prio Bangla could not load</h1>
            <p className="mt-3 text-sm text-slate-600">Please check your connection and try again.</p>
            <button type="button" className="mt-6 rounded-lg bg-orange-600 px-5 py-3 font-semibold text-white" onClick={() => window.location.reload()}>
              Reload site
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}

export default function SiteEntry({ dashboard = false }: { dashboard?: boolean }) {
  useEffect(startPerformanceMonitoring, []);

  return <StrictMode><AppErrorBoundary><App initialDashboard={dashboard} /></AppErrorBoundary></StrictMode>;
}
