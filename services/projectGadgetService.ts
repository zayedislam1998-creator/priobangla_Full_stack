import type { ProjectGadgetConfig } from '../domain/projectGadgets';
import { cmsApi, subscribeCms } from './cmsApi';

const CHANGE_EVENT = 'prio-project-gadgets-changed';

export const projectGadgetService = {
  storageMode: 'postgresql' as const,
  async initialize(_force = false): Promise<void> {},
  startRealtime(): void {},
  stopRealtime(): void {},
  list: () => cmsApi.list<ProjectGadgetConfig>('project-gadget', true),
  listPublished: () => cmsApi.list<ProjectGadgetConfig>('project-gadget'),
  subscribePublished(onChange: (items: ProjectGadgetConfig[]) => void, onError?: (error: Error) => void) {
    return subscribeCms(() => this.listPublished(), onChange, onError, CHANGE_EVENT);
  },
  async get(instanceId?: string): Promise<ProjectGadgetConfig | null> {
    return instanceId ? cmsApi.get('project-gadget', instanceId) : (await cmsApi.list<ProjectGadgetConfig>('project-gadget'))[0] ?? null;
  },
  async getCardByDestination(destination: string) {
    const items = await cmsApi.list<ProjectGadgetConfig>('project-gadget');
    return items.flatMap(item=>item.cards).find(card=>card.enabled && card.buttonLink === destination) ?? null;
  },
  async save(config: ProjectGadgetConfig): Promise<string> {
    await cmsApi.put('project-gadget', config.id, {...config,updatedAt:new Date().toISOString()}, config.status === 'active' ? 'publish' : 'unpublish');
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return config.id;
  },
  async duplicate(id: string) {
    const config = await cmsApi.get<ProjectGadgetConfig>('project-gadget', id, true);
    if (!config) throw new Error('Project gadget was not found.');
    const number = (await this.list()).length + 1;
    return this.save({...config, id:'project-gadget-' + crypto.randomUUID(), instanceCode:'P-ACTION-' + String(number).padStart(3,'0'), name:config.name+' Copy',status:'inactive'});
  },
  async remove(id: string) {
    await cmsApi.remove('project-gadget', id);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  },
};

export const projectGadgetChangeEvent = CHANGE_EVENT;
