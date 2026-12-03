import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(path, 'utf8');

test('post engine uses a same-origin persistence adapter', async () => {
  const engine = await read('services/postEngine.ts');
  assert.match(engine, /storageMode: 'postgresql'/);
  assert.match(engine, /\/api\/posts\/manage/);
  assert.doesNotMatch(engine, /\b(?:localStorage|sessionStorage|indexedDB)\.(?:getItem|setItem|open)/);
  assert.doesNotMatch(engine, /\bfetch\(/);
  assert.doesNotMatch(engine, /writeFile|appendFile/);
});

test('post CMS includes editorial, taxonomy, media, SEO and revision workflows', async () => {
  const manager = await read('components/manager/PostManager.tsx');
  for (const contract of [
    /New post/,
    /Save draft/,
    /Schedule/,
    /Publish/,
    /Categories/,
    /Tags/,
    /Search & social metadata/,
    /Revision history/,
    /Choose from Media Manager/,
    /Duplicate/,
    /Archive/,
    /Delete permanently/,
    /Post preview/,
    /PostgreSQL/,
  ]) assert.match(manager, contract);
  assert.match(manager, /<MediaPicker kind="photo"/);
  assert.match(manager, /postEngine\.save/);
  assert.doesNotMatch(manager, /postRepository/);
});

test('dashboard lazy-loads the post engine behind its own permission area', async () => {
  const dashboard = await read('components/ManagerDashboard.tsx');
  const settings = await read('services/adminSettingsService.ts');
  assert.match(dashboard, /import\('\.\/manager\/PostManager'\)/);
  assert.match(dashboard, /case 'posts': return <PostManager user=\{user\} notify=\{notify\}\/>/);
  assert.match(dashboard, /navButton\('posts','Post Engine'/);
  assert.match(settings, /Post authoring, editorial workflow, taxonomies, SEO and revisions/);
});

test('public article experience consumes only the engine contract and contains no placeholder media', async () => {
  const article = await read('components/ArticlePage.tsx');
  assert.match(article, /postEngine\.listPublic\(36\)/);
  assert.match(article, /PostBlocks/);
  assert.match(article, /No published posts yet/);
  assert.doesNotMatch(article, /picsum\.photos/);
});
