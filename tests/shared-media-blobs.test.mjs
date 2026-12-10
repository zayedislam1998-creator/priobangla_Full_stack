import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { BLOB_CHUNK_SIZE, resolveByteRange } from '../server/media-blobs.ts';
import { diskName, legacyMediaRoot } from '../server/media-tree.ts';

test('PostgreSQL-native media storage never resolves to or creates .media-data', async t => {
  const previous = Object.fromEntries(
    ['NODE_ENV', 'DATABASE_URL', 'MEDIA_STORAGE_DIR'].map(key => [key, process.env[key]]),
  );
  const externalFixture = await mkdtemp(path.join(tmpdir(), 'prio-legacy-fixture-'));
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await rm(externalFixture, { recursive: true, force: true }).catch(() => {});
  });

  process.env.NODE_ENV = 'development';
  process.env.DATABASE_URL = 'postgresql://media@187.77.128.244:5432/priobangla_db';
  delete process.env.MEDIA_STORAGE_DIR;

  assert.equal(BLOB_CHUNK_SIZE, 1024 * 1024);
  assert.equal(legacyMediaRoot(), null);
  assert.equal(existsSync(path.resolve('.media-data')), false);

  // Directories inside the application workspace are rejected even if explicitly configured.
  process.env.MEDIA_STORAGE_DIR = path.resolve('.media-data');
  assert.equal(legacyMediaRoot(), null);

  // Only an existing external directory is accepted for one-way legacy disk adoption.
  process.env.MEDIA_STORAGE_DIR = externalFixture;
  assert.equal(legacyMediaRoot(), externalFixture);
  assert.equal(existsSync(path.resolve('.media-data')), false);
});

test('PostgreSQL byte-range streaming resolves full, partial, suffix, and invalid ranges accurately', () => {
  assert.deepEqual(resolveByteRange(2_500_000, null), { status: 200, start: 0, end: 2_499_999 });
  assert.deepEqual(resolveByteRange(2_500_000, 'bytes=0-1023'), { status: 206, start: 0, end: 1023 });
  assert.deepEqual(resolveByteRange(2_500_000, 'bytes=1048576-2097151'), {
    status: 206,
    start: 1_048_576,
    end: 2_097_151,
  });
  assert.deepEqual(resolveByteRange(2_500_000, 'bytes=2000000-'), {
    status: 206,
    start: 2_000_000,
    end: 2_499_999,
  });
  assert.deepEqual(resolveByteRange(2_500_000, 'bytes=-512'), {
    status: 206,
    start: 2_499_488,
    end: 2_499_999,
  });
  assert.deepEqual(resolveByteRange(2_500_000, 'bytes=2500000-2500100'), { status: 416 });
  assert.deepEqual(resolveByteRange(2_500_000, 'bytes=500-100'), { status: 416 });
  assert.deepEqual(resolveByteRange(2_500_000, 'bytes=-'), { status: 416 });
  assert.deepEqual(resolveByteRange(0, 'bytes=0-10'), { status: 416 });
});

test('virtual media names reject traversal, hidden prefixes, and Windows device names', () => {
  assert.equal(diskName('IMLD 2026 Banner.jpg'), 'IMLD 2026 Banner.jpg');
  for (const invalid of ['', '.media-data', '../escape', 'a/b.jpg', 'a\\b.jpg', 'CON.txt', 'trailing.']) {
    assert.throws(() => diskName(invalid));
  }
});
