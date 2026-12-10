import type { MediaFolder } from '../../../services/mediaService';

export type Destination = string | null;

export const compactControl =
  'rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:border-orange-500 focus:outline-none';

export function buildFolderOptions(folders: MediaFolder[]): Array<{ id: string; label: string }> {
  const byParent = new Map<string | null, MediaFolder[]>();
  for (const folder of folders) {
    const key = folder.parentId ?? null;
    const list = byParent.get(key) ?? [];
    list.push(folder);
    byParent.set(key, list);
  }
  const result: Array<{ id: string; label: string }> = [];
  const walk = (parentId: string | null, prefix: string) => {
    for (const item of byParent.get(parentId) ?? []) {
      const label = prefix ? `${prefix} / ${item.name}` : item.name;
      result.push({ id: item.id, label });
      walk(item.id, label);
    }
  };
  walk(null, '');
  return result;
}

export function parseImageLinks(value: string) {
  const links = value.match(/https?:\/\/[^\s"'<>]+/gi) ?? [];
  return [...new Set(links.map(link => link.replace(/&amp;/g, '&').replace(/[),;]+$/, '')))];
}
