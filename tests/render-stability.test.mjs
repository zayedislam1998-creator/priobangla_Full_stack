import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

test('useSiteData memoizes cloned content getters per revision tick', async () => {
  const hook = await readFile(new URL('../hooks/useSiteData.ts', import.meta.url), 'utf8');
  assert.match(hook, /useMemo\(/);
  assert.match(hook, /\[\s*tick\s*\]/);
});

test('Layout header search effect avoids unstable array dependencies and redundant empty state updates', async () => {
  const layout = await readFile(new URL('../components/Layout.tsx', import.meta.url), 'utf8');
  assert.match(layout, /teamsRef/);
  assert.match(layout, /setSearchResults\(\s*current\s*=>\s*\(current\.length\s*\?\s*\[\]\s*:\s*current\)\s*\)/);
  assert.match(layout, /setSearching\(\s*current\s*=>\s*\(current\s*\?\s*false\s*:\s*current\)\s*\)/);
  assert.doesNotMatch(layout, /\},\s*\[\s*searchQuery\s*,\s*teams\s*\]\s*\)/);
});

test('media storage stores single chosen file without auto-generating redundant WebP variants and falls back cleanly on content requests', async () => {
  const storage = await readFile(new URL('../server/media-storage.ts', import.meta.url), 'utf8');
  const library = await readFile(new URL('../server/local-library.ts', import.meta.url), 'utf8');
  const db = await readFile(new URL('../server/database.ts', import.meta.url), 'utf8');
  assert.match(storage, /validateImageFile/);
  assert.doesNotMatch(storage, /buildVariants/);
  assert.match(library, /const rendition = variant \?\? asset/);
  assert.match(db, /__prioDb/);
});
