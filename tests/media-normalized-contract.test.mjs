import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('file library exposes search, folders, transfers, trash and local previews', async () => {
  const source = await read('components/manager/MediaManager.tsx');
  for (const label of ['Search library', 'Load more', 'Remote Import', 'Cancel batch', 'Restore', 'Edit image']) {
    assert.ok(source.includes(label), label);
  }
  assert.doesNotMatch(source, /Virtual Drive|Cloud media assets/);
});

test('authenticated file operations share the same-origin library API', async () => {
  const source = await read('server/local-library.ts');
  assert.match(source, /requireLocalPermission/);
  assert.match(source, /sameLocalOrigin/);
  assert.match(source, /storeUpload\(remote\.stream/);
  assert.match(source, /editAlbumItems/);
});
