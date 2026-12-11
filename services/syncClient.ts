export type SyncStatus = 'idle' | 'connecting' | 'live' | 'disconnected';

type ScopeListener = (scope: string, revision: number) => void | Promise<unknown>;
type StatusListener = (status: SyncStatus) => void;

export interface SyncUpdate {
  scope: string;
  revision: number;
}

const STREAM_URL = '/api/sync/stream';

class SyncClient {
  private scopeListeners = new Map<string, Set<ScopeListener>>();
  private prefixListeners = new Map<string, Set<ScopeListener>>();
  private statusListeners = new Set<StatusListener>();
  private appliedRevisions = new Map<string, number>();
  private pendingRevisions = new Map<string, number>();
  private inFlightScopes = new Set<string>();
  private knownScopes = new Set<string>();
  private controller: AbortController | null = null;
  private status: SyncStatus = 'idle';
  private lifecycleBound = false;
  private connectScheduled = false;

  private setStatus(next: SyncStatus) {
    if (this.status === next) return;
    this.status = next;
    for (const listener of this.statusListeners) {
      try {
        listener(next);
      } catch {
        // Ignore subscriber status callback errors.
      }
    }
  }

  getStatus(): SyncStatus {
    return this.status;
  }

  getAppliedRevision(scope: string): number {
    return this.appliedRevisions.get(scope) ?? 0;
  }

  subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private hasSubscribers(): boolean {
    return this.scopeListeners.size > 0 || this.prefixListeners.size > 0;
  }

  private isEligibleToConnect(): boolean {
    if (typeof window === 'undefined' || typeof document === 'undefined' || typeof fetch !== 'function') return false;
    if (!this.hasSubscribers()) return false;
    if (document.visibilityState !== 'visible') return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    return true;
  }

  private bindLifecycle() {
    if (this.lifecycleBound || typeof window === 'undefined' || typeof document === 'undefined') return;
    this.lifecycleBound = true;

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.scheduleConnect();
      } else {
        this.disconnect('idle');
      }
    });

    window.addEventListener('pageshow', () => {
      if (document.visibilityState === 'visible') {
        this.scheduleConnect();
      }
    });

    window.addEventListener('pagehide', () => {
      this.disconnect('idle');
    });

    window.addEventListener('online', () => {
      if (document.visibilityState === 'visible') {
        this.scheduleConnect();
      }
    });

    window.addEventListener('offline', () => {
      this.disconnect('disconnected');
    });
  }

  private scheduleConnect() {
    if (!this.isEligibleToConnect() || this.controller || this.connectScheduled) return;
    this.connectScheduled = true;
    queueMicrotask(() => {
      this.connectScheduled = false;
      void this.connect();
    });
  }

  subscribeScope(scopes: string | string[], listener: ScopeListener): () => void {
    this.bindLifecycle();
    const list = Array.isArray(scopes) ? scopes : [scopes];
    for (const scope of list) {
      let set = this.scopeListeners.get(scope);
      if (!set) {
        set = new Set();
        this.scopeListeners.set(scope, set);
      }
      set.add(listener);
    }
    this.scheduleConnect();
    return () => {
      for (const scope of list) {
        const set = this.scopeListeners.get(scope);
        if (!set) continue;
        set.delete(listener);
        if (!set.size) this.scopeListeners.delete(scope);
      }
      if (!this.hasSubscribers()) this.disconnect('idle');
    };
  }

  subscribePrefix(prefixes: string | string[], listener: ScopeListener): () => void {
    this.bindLifecycle();
    const list = Array.isArray(prefixes) ? prefixes : [prefixes];
    for (const prefix of list) {
      let set = this.prefixListeners.get(prefix);
      if (!set) {
        set = new Set();
        this.prefixListeners.set(prefix, set);
      }
      set.add(listener);
    }
    this.scheduleConnect();
    return () => {
      for (const prefix of list) {
        const set = this.prefixListeners.get(prefix);
        if (!set) continue;
        set.delete(listener);
        if (!set.size) this.prefixListeners.delete(prefix);
      }
      if (!this.hasSubscribers()) this.disconnect('idle');
    };
  }

  /**
   * Called when an in-tab mutation already committed and updated local state.
   * Records committed revisions (if provided) so the server push echo is ignored cleanly.
   */
  commitLocal(scopes: string | string[], revisions?: Record<string, number>) {
    const list = Array.isArray(scopes) ? scopes : [scopes];
    for (const scope of list) {
      const rev = revisions?.[scope];
      if (typeof rev === 'number' && rev > (this.appliedRevisions.get(scope) ?? 0)) {
        this.appliedRevisions.set(scope, rev);
        this.knownScopes.add(scope);
      }
      const nextRev = rev ?? (this.appliedRevisions.get(scope) ?? 0);
      void this.dispatch(scope, nextRev, false);
    }
  }

  reconnect() {
    this.disconnect('idle');
    if (this.isEligibleToConnect()) {
      void this.connect();
    }
  }

  resetSession() {
    this.appliedRevisions.clear();
    this.pendingRevisions.clear();
    this.inFlightScopes.clear();
    this.knownScopes.clear();
    this.disconnect('idle');
    if (this.isEligibleToConnect()) {
      void this.connect();
    }
  }

  private disconnect(nextStatus: SyncStatus) {
    if (this.controller) {
      const active = this.controller;
      this.controller = null;
      active.abort();
    }
    this.setStatus(nextStatus);
  }

  private async dispatch(scope: string, targetRevision: number, markAppliedOnSuccess = true) {
    this.pendingRevisions.set(scope, Math.max(this.pendingRevisions.get(scope) ?? 0, targetRevision));
    if (this.inFlightScopes.has(scope)) return;
    this.inFlightScopes.add(scope);

    try {
      while (true) {
        const currentTarget = this.pendingRevisions.get(scope) ?? targetRevision;
        const listeners: ScopeListener[] = [];
        const exact = this.scopeListeners.get(scope);
        if (exact) listeners.push(...exact);
        for (const [prefix, set] of this.prefixListeners) {
          if (scope.startsWith(prefix)) listeners.push(...set);
        }

        const results = await Promise.allSettled(
          listeners.map(fn => Promise.resolve().then(() => fn(scope, currentTarget))),
        );
        const anyFailed = results.some(result => result.status === 'rejected');
        if (!anyFailed && markAppliedOnSuccess) {
          const prev = this.appliedRevisions.get(scope) ?? 0;
          if (currentTarget > prev) this.appliedRevisions.set(scope, currentTarget);
        }

        const newestPending = this.pendingRevisions.get(scope) ?? 0;
        if (anyFailed || newestPending <= currentTarget) break;
      }
    } finally {
      this.inFlightScopes.delete(scope);
    }
  }

  private handleSnapshot(revisions: Record<string, number>) {
    for (const [scope, rawRevision] of Object.entries(revisions)) {
      const revision = Number(rawRevision) || 0;
      const seenBefore = this.knownScopes.has(scope);
      const applied = this.appliedRevisions.get(scope) ?? 0;
      const hasUnappliedFailure = (this.pendingRevisions.get(scope) ?? 0) > applied;
      this.knownScopes.add(scope);
      if (!seenBefore && !hasUnappliedFailure) {
        if (revision > applied) this.appliedRevisions.set(scope, revision);
        continue;
      }
      if (revision > applied || hasUnappliedFailure) {
        void this.dispatch(scope, Math.max(revision, this.pendingRevisions.get(scope) ?? 0));
      }
    }
  }

  private handleChange(updates: SyncUpdate[]) {
    for (const item of updates) {
      if (!item || typeof item.scope !== 'string') continue;
      const revision = Number(item.revision) || 0;
      const applied = this.appliedRevisions.get(item.scope) ?? 0;
      const pending = this.pendingRevisions.get(item.scope) ?? 0;
      this.knownScopes.add(item.scope);
      if (revision > applied || revision > pending) {
        void this.dispatch(item.scope, revision);
      }
    }
  }

  private async connect() {
    if (!this.isEligibleToConnect() || this.controller) return;
    const abort = new AbortController();
    this.controller = abort;
    this.setStatus('connecting');

    try {
      const response = await fetch(STREAM_URL, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'text/event-stream' },
        signal: abort.signal,
      });
      if (!response.ok || !response.body || !response.headers.get('Content-Type')?.includes('text/event-stream')) {
        throw new Error(`Sync stream unavailable (HTTP ${response.status}).`);
      }

      if (this.controller !== abort) return;
      this.setStatus('live');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let eventName = 'message';
      let dataLines: string[] = [];

      const flushBlock = () => {
        if (!dataLines.length) {
          eventName = 'message';
          return;
        }
        const rawData = dataLines.join('\n');
        const currentEvent = eventName;
        eventName = 'message';
        dataLines = [];
        try {
          const parsed = JSON.parse(rawData) as { revisions?: Record<string, number>; updates?: SyncUpdate[] };
          if (currentEvent === 'snapshot' && parsed?.revisions) {
            this.handleSnapshot(parsed.revisions);
          } else if (currentEvent === 'change' && Array.isArray(parsed?.updates)) {
            this.handleChange(parsed.updates);
          }
        } catch {
          // Ignore malformed event blocks.
        }
      };

      while (this.controller === abort) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newlineIndex = buffer.indexOf('\n');
        while (newlineIndex !== -1) {
          const rawLine = buffer.slice(0, newlineIndex);
          buffer = buffer.slice(newlineIndex + 1);
          const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
          if (!line) {
            flushBlock();
          } else if (line.startsWith('event:')) {
            eventName = line.slice(6).trim() || 'message';
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trimStart());
          }
          newlineIndex = buffer.indexOf('\n');
        }
      }

      if (this.controller === abort) {
        this.controller = null;
        this.setStatus(this.isEligibleToConnect() ? 'disconnected' : 'idle');
      }
    } catch {
      if (this.controller === abort) {
        this.controller = null;
        this.setStatus(abort.signal.aborted && !this.isEligibleToConnect() ? 'idle' : 'disconnected');
      }
    }
  }
}

export const syncClient = new SyncClient();
