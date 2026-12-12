import type { EventGadgetConfig } from '../domain/eventGadgets';
import { cmsApi, subscribeCms } from './cmsApi';

const CHANGE_EVENT = 'prio-event-gadgets-changed';

export const eventGadgetService = {
  storageMode: 'postgresql' as const,
  list: () => cmsApi.list<EventGadgetConfig>('event-gadget', true),
  listPublished: () => cmsApi.list<EventGadgetConfig>('event-gadget'),
  subscribePublished(onChange: (items: EventGadgetConfig[]) => void, onError?: (error: Error) => void) {
    return subscribeCms(() => this.listPublished(), onChange, onError, CHANGE_EVENT);
  },
  async get(instanceId?: string): Promise<EventGadgetConfig | null> {
    return instanceId
      ? cmsApi.get<EventGadgetConfig>('event-gadget', instanceId)
      : (await cmsApi.list<EventGadgetConfig>('event-gadget'))[0] ?? null;
  },
  async save(config: EventGadgetConfig): Promise<string> {
    await cmsApi.put(
      'event-gadget',
      config.id,
      { ...config, updatedAt: new Date().toISOString() },
      config.status === 'active' ? 'publish' : 'unpublish',
    );
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return config.id;
  },
  async duplicate(id: string) {
    const config = await cmsApi.get<EventGadgetConfig>('event-gadget', id, true);
    if (!config) throw new Error('Event gadget was not found.');
    const number = (await this.list()).length + 1;
    const code = `E-SHOWCASE-${String(number).padStart(3, '0')}`;
    return this.save({
      ...config,
      id: 'event-gadget-' + crypto.randomUUID(),
      code,
      name: `${config.name} Copy`,
      status: 'draft',
    });
  },
  async remove(id: string) {
    await cmsApi.remove('event-gadget', id);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  },
};

export const eventGadgetChangeEvent = CHANGE_EVENT;
