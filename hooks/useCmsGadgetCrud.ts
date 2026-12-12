import { useCallback, useEffect, useRef, useState } from 'react';

export interface CmsGadgetCrudOptions<T extends { id: string }> {
  list: () => Promise<T[]>;
  changeEvent: string;
  loadErrorMessage: string;
  notify?: (message: string, type?: 'success' | 'error') => void;
  autoSelectFirst?: boolean;
}

/** Shared list/draft/sync-event state management for CMS gadget managers. */
export function useCmsGadgetCrud<T extends { id: string }>({
  list,
  changeEvent,
  loadErrorMessage,
  notify,
  autoSelectFirst = false,
}: CmsGadgetCrudOptions<T>) {
  const [items, setItems] = useState<T[]>([]);
  const [draft, setDraft] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const listRef = useRef(list);
  listRef.current = list;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const draftIdRef = useRef<string>('');
  draftIdRef.current = draft?.id ?? '';

  const refresh = useCallback(async (preferredId?: string) => {
    try {
      const all = await listRef.current();
      setItems(all);
      const targetId = preferredId ?? draftIdRef.current;
      if (targetId) {
        const matched = all.find(item => item.id === targetId);
        if (matched) setDraft(structuredClone(matched));
        else if (autoSelectFirst) setDraft(all[0] ? structuredClone(all[0]) : null);
      } else if (autoSelectFirst) {
        setDraft(all[0] ? structuredClone(all[0]) : null);
      }
    } catch (error) {
      notifyRef.current?.(error instanceof Error ? error.message : loadErrorMessage, 'error');
    } finally {
      setLoading(false);
    }
  }, [autoSelectFirst, loadErrorMessage]);

  useEffect(() => {
    void refresh();
    const onChanged = () => { void refresh(); };
    window.addEventListener(changeEvent, onChanged);
    return () => window.removeEventListener(changeEvent, onChanged);
  }, [changeEvent, refresh]);

  return { items, setItems, draft, setDraft, loading, busy, setBusy, refresh };
}
