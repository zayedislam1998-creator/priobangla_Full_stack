export const pages = ['Home', 'Events', 'Projects', 'Gallery'];
const theme = ['paper', 'forest', 'sunset', 'ink'];
const columns = ['1', '2', '3', '4'];
const spacing = ['0', '8', '16', '24', '40', '64'];
const layout = {
  theme,
  padding: spacing,
  gap: spacing,
  radius: ['0', '12', '24'],
  border: ['none', 'line'],
  motion: ['none', 'lift'],
  items: 'slot',
};
export const definitions: Record<string, Record<string, string | string[]>> = {
  Container: layout,
  Grid: { ...layout, columns, mobile: ['1', '2'] },
  Banner: { title: 'text', description: 'textarea', theme, align: ['left', 'center'], mediaId: 'photo' },
  Heading: { text: 'text', size: ['24', '32', '44'], align: ['left', 'center', 'right'] },
  Text: { text: 'textarea', size: ['16', '18', '20'], align: ['left', 'center', 'right'] },
  Image: { mediaId: 'photo', alt: 'text' },
  Button: { label: 'text', href: 'link', theme },
  Events: {
    title: 'text',
    mode: ['upcoming', 'recent', 'all'],
    limit: ['3', '6', '9', '12'],
    columns,
    mobile: ['1', '2'],
  },
  Posts: { source: 'post-gadget' },
  Projects: { source: 'project-gadget' },
  Gallery: { source: 'display' },
  Original: {},
};
export type Block = { type: string; props: { id: string; items?: Block[]; [key: string]: unknown } };
export type Canvas = { content: Block[] };
export type Studio = { version: 1; revision: number; draft: Canvas; live: Canvas | null; previous: Canvas | null };
export const emptyStudio = (): Studio => ({
  version: 1,
  revision: 0,
  draft: { content: [{ type: 'Original', props: { id: 'Original-main' } }] },
  live: null,
  previous: null,
});

export function validLink(value: string) {
  if (/^\/(?!\/)/.test(value) && !/[\\\s\x00-\x1f]/.test(value)) return true;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
}

export function inspectCanvas(data: Canvas, publish = false) {
  const ids = new Set<string>(),
    images = new Set<string>();
  let original = false;
  function inspect(blocks: Block[], depth: number) {
    if (!Array.isArray(blocks) || depth > 6) throw Error('Use at most six nested levels.');
    for (const block of blocks) {
      const type = block?.type,
        p = block?.props;
      if (
        typeof type !== 'string' ||
        !Object.hasOwn(definitions, type) ||
        !p ||
        typeof p.id !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,100}$/.test(p.id) ||
        ids.has(p.id) ||
        ids.size >= 120 ||
        Object.keys(block).some((k) => k !== 'type' && k !== 'props') ||
        Object.keys(p).some((k) => k !== 'id' && !Object.hasOwn(definitions[type], k))
      )
        throw Error('Unknown or duplicate block, or more than 120 blocks.');
      ids.add(p.id);
      if (type === 'Original') {
        if (original || depth) throw Error('Use Original once, at page level.');
        original = true;
      }
      for (const [key, field] of Object.entries(definitions[type])) {
        const v = p[key];
        if (field === 'slot') {
          inspect(v as Block[], depth + 1);
          continue;
        }
        if (
          typeof v !== 'string' ||
          v.length > (field === 'textarea' ? 5000 : 512) ||
          (Array.isArray(field) && !field.includes(v))
        )
          throw Error('Invalid ' + type + ' ' + key);
        if (field === 'link' && !validLink(v)) throw Error('Choose a local path or HTTPS link.');
        if (field === 'photo' && v) {
          if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v))
            throw Error('Choose an image from the library.');
          images.add(v);
        }
        if (key === 'source' && v && !/^[a-z0-9][a-z0-9_-]{0,149}$/i.test(v))
          throw Error('Invalid gadget reference.');
        if (
          publish &&
          !v.trim() &&
          (type === 'Image' || key === 'source' || ['label', 'title', 'text'].includes(key))
        )
          throw Error('Complete ' + type + ' ' + key + ' before publishing.');
      }
    }
  }
  if (!data || Object.keys(data).some((k) => k !== 'content')) throw Error('Invalid layout.');
  inspect(data.content, 0);
  if (publish && !ids.size) throw Error('Add a block before publishing.');
  return [...images];
}
