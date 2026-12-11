import assert from 'node:assert/strict';
import test from 'node:test';
import { libraryChanged, watchLibrary } from '../services/librarySync.ts';

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

test('library updates notify subscribed listeners without browser storage or file payloads', async () => {
  const seen = [];
  const stop = watchLibrary(area => {
    seen.push(area);
  });
  try {
    libraryChanged('files/private-file-id/edit', { files: 2 });
    libraryChanged('folders/private-folder-id', { folders: 3 });
    await flush();
    libraryChanged('import', { files: 4 });
    libraryChanged('albums/private-album-id/items', { albums: 5 });
    await flush();
    assert.deepEqual(seen, ['files', 'folders', 'files', 'albums']);
    stop();
    libraryChanged('files/after-stop', { files: 6 });
    await flush();
    assert.equal(seen.length, 4);
  } finally {
    stop();
  }
});
