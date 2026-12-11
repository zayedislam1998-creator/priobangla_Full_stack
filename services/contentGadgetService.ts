import {
  normalizeContentGadgetConfig,
  type ContentGadgetConfig,
  type ContentGadgetKind,
  formatContentGadgetCode,
} from '../domain/contentGadgets';
import { cmsApi, subscribeCms } from './cmsApi';

const CHANGE_EVENT = 'prio-content-gadgets-changed';

export const contentGadgetService = {
  storageMode: 'postgresql' as const,
  async list(): Promise<ContentGadgetConfig[]> {
    const items = await cmsApi.list<ContentGadgetConfig>('content-gadget', true);
    return items.map((item, idx) => normalizeContentGadgetConfig(item, idx + 1));
  },
  async listPublished(): Promise<ContentGadgetConfig[]> {
    const items = await cmsApi.list<ContentGadgetConfig>('content-gadget');
    return items.map((item, idx) => normalizeContentGadgetConfig(item, idx + 1));
  },
  subscribePublished(
    onChange: (items: ContentGadgetConfig[]) => void,
    onError?: (error: Error) => void,
  ) {
    return subscribeCms(() => this.listPublished(), onChange, onError, CHANGE_EVENT);
  },
  async get(instanceId?: string, kind?: ContentGadgetKind): Promise<ContentGadgetConfig | null> {
    if (instanceId) {
      const value = await cmsApi.get<ContentGadgetConfig>('content-gadget', instanceId);
      return value ? normalizeContentGadgetConfig(value, 1) : null;
    }
    const items = await this.listPublished();
    const matched = kind ? items.find(item => item.kind === kind) : items[0];
    return matched ?? null;
  },
  async save(config: ContentGadgetConfig): Promise<string> {
    const normalized = normalizeContentGadgetConfig({ ...config, updatedAt: new Date().toISOString() }, 1);
    await cmsApi.put(
      'content-gadget',
      normalized.id,
      normalized,
      normalized.status === 'active' ? 'publish' : 'unpublish',
    );
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return normalized.id;
  },
  async duplicate(id: string): Promise<string> {
    const existing = await cmsApi.get<ContentGadgetConfig>('content-gadget', id, true);
    if (!existing) throw new Error('Content gadget was not found.');
    const all = await this.list();
    const sameKindCount = all.filter(item => item.kind === existing.kind).length;
    const copy: ContentGadgetConfig = {
      ...normalizeContentGadgetConfig(existing, sameKindCount + 1),
      id: `${existing.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      instanceCode: formatContentGadgetCode(existing.kind, sameKindCount + 1),
      name: `${existing.name} Copy`,
      status: 'inactive',
      updatedAt: new Date().toISOString(),
    };
    return this.save(copy);
  },
  async remove(id: string): Promise<void> {
    await cmsApi.remove('content-gadget', id);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  },
};

export const contentGadgetChangeEvent = CHANGE_EVENT;
