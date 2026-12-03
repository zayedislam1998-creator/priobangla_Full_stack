import { cmsApi } from './cmsApi';
import { createPostGadgetConfig, type PostGadgetConfig } from '../domain/postGadgets';

export interface PostGadgetAdapter {
  readonly storageMode: string;
  list(): Promise<PostGadgetConfig[]>;
  get(instanceId?: string): Promise<PostGadgetConfig | null>;
  save(config: PostGadgetConfig): Promise<string>;
  duplicate(instanceId: string): Promise<string>;
  remove(instanceId: string): Promise<void>;
}

const CHANGE_EVENT = 'prio-post-gadgets-changed';
const fallback = () => createPostGadgetConfig(1);
const defaultId = 'post-grid-default';
const managed = (id: string) => cmsApi.get<PostGadgetConfig>('post-gadget', id, true);
const revive = (item: PostGadgetConfig) => ({...item, updatedAt:new Date(item.updatedAt)});

export const postGadgetEngine: PostGadgetAdapter = {
  storageMode: 'postgresql',
  async list() {
    const entries = (await cmsApi.list<PostGadgetConfig>('post-gadget', true)).map(revive);
    return entries.some(item => item.id === defaultId) ? entries : [fallback(), ...entries];
  },
  async get(id = defaultId) {
    const value = await cmsApi.get<PostGadgetConfig>('post-gadget', id);
    return value ? revive(value) : null;
  },
  async save(config) {
    await cmsApi.put('post-gadget', config.id, {...config, updatedAt:new Date()}, config.status === 'active' ? 'publish' : 'unpublish');
    window.dispatchEvent(new Event(CHANGE_EVENT));
    return config.id;
  },
  async duplicate(id) {
    const config = await managed(id) ?? (id === defaultId ? fallback() : null);
    if (!config) throw new Error('Gadget instance not found.');
    const sequence = (await this.list()).length + 1;
    return this.save({...config, id:'post-grid-' + crypto.randomUUID(), instanceCode:'P-GRID-' + String(sequence).padStart(3, '0'), name:config.name + ' Copy', status:'inactive'});
  },
  async remove(id) {
    if (id === defaultId) throw new Error('The default Post Grid instance cannot be deleted.');
    await cmsApi.remove('post-gadget', id);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  },
};

export const postGadgetChangeEvent = CHANGE_EVENT;
