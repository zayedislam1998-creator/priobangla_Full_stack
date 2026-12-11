import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('file library exposes search, folders, transfers, trash and local previews', async () => {
  const source = (await Promise.all([
    'components/manager/MediaManager.tsx',
    'components/manager/media/MediaManagerHeader.tsx',
    'components/manager/media/MediaManagerToolbar.tsx',
    'components/manager/media/MediaSelectionBar.tsx',
    'components/manager/media/FileInspector.tsx',
    'components/manager/media/MediaCards.tsx',
    'components/manager/media/MediaPreviewModal.tsx',
  ].map(read))).join('\n');
  const queue = await read('components/manager/media/SmartUploadQueue.tsx');
  for (const label of ['Search library', 'Load more', 'Remote Import', 'Restore', 'Edit image']) {
    assert.ok(source.includes(label), label);
  }
  assert.ok(queue.includes('Cancel batch'));
  assert.match(source, /transferFolder === folder/);
  assert.ok(source.indexOf('<SmartUploadQueue') > source.indexOf('space-y-4 p-4'));
  assert.match(queue, /aria-label="Uploading into this folder"/);
  assert.doesNotMatch(source, /Virtual Drive|Cloud media assets/);
  // No manual sync/refresh step and no spinning loading indicators in the file manager.
  assert.doesNotMatch(source, /Sync storage|animate-spin|Loading files/);
  assert.doesNotMatch(queue, /animate-spin/);
  const modals = (await Promise.all([
    'components/manager/media/ImageOptimizerModal.tsx',
    'components/manager/media/PhotoEditorModal.tsx',
  ].map(read))).join('\n');
  assert.doesNotMatch(modals, /animate-spin/);
  const hook = await read('hooks/useMediaLibrary.tsx');
  assert.match(hook, /placeholderData: keepPreviousData/);
});

test('authenticated file operations share the same-origin library API', async () => {
  const source = await read('server/local-library.ts');
  assert.match(source, /requireLocalPermission/);
  assert.match(source, /sameLocalOrigin/);
  assert.match(source, /storeUpload\(remote\.stream/);
  assert.match(source, /editAlbumItems/);
  assert.match(source, /inventory/);
});

test('unified File Manager picker, preview close, single-encode optimizer, and single-env contracts hold', async () => {
  const picker = await read('components/ui/MediaPicker.tsx');
  assert.match(picker, /UnifiedFileManager/);
  assert.doesNotMatch(picker, /animate-spin|RefreshCw/);

  const preview = await read('components/manager/media/MediaPreviewModal.tsx');
  assert.match(preview, /onClick=\{onClose\}/);
  assert.doesNotMatch(preview, /onClick=\{\(\)\s*=>\s*onClose\}/);

  const optimizer = await read('components/manager/media/ImageOptimizerModal.tsx');
  assert.match(optimizer, /Smart Auto/);
  assert.match(optimizer, /Target Max Size/);
  assert.match(optimizer, /batchDraftIds/);

  const editor = await read('components/manager/media/PhotoEditorModal.tsx');
  assert.match(editor, /avif/i);
  assert.match(editor, /Resize fit mode/);
  assert.match(editor, /stripMetadata/);

  const dbEnv = await read('server/database-env.ts');
  assert.doesNotMatch(dbEnv, /\.env\.local|DB_PASSWORD|priobangla_dev/);
});
