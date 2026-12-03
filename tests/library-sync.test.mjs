import assert from 'node:assert/strict';
import test from 'node:test';
import { libraryChanged, watchLibrary } from '../services/librarySync.ts';

test('library updates notify local and sibling windows without transferring file details', () => {
  const browser = new EventTarget();
  const writes = [];
  const seen = [];
  globalThis.window = browser;
  globalThis.localStorage = {setItem: (key, value) => writes.push({key, value})};
  const stop = watchLibrary(area => seen.push(area));
  try {
    libraryChanged('files/private-file-id/edit');
    libraryChanged('folders/private-folder-id');
    libraryChanged('import');
    libraryChanged('albums/private-album-id/items');
    assert.deepEqual(seen, ['files','folders','files','albums']);
    assert.equal(writes.length, 4);
    assert.ok(writes.every(({value}) => !value.includes('private')));
    const signal = key => browser.dispatchEvent(Object.assign(new Event('storage'), {key, newValue:writes[1].value}));
    signal('unrelated');
    signal(writes[1].key);
    assert.deepEqual(seen, ['files','folders','files','albums','folders']);
    stop();
    signal(writes[1].key);
    assert.equal(seen.length, 5);
  } finally {
    stop();
    delete globalThis.window;
    delete globalThis.localStorage;
  }
});
