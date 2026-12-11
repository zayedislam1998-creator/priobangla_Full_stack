import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { hostingerMediaDirectory, legacyMediaRoot } from '../server/media-tree.ts';

test('Hostinger media directory is stable across releases and scoped to the installed site', () => {
  const site = '/home/u123/domains/sample.example';
  assert.equal(hostingerMediaDirectory(`${site}/hbuilds/current/nodejs`), `${site}/media`);
  assert.equal(hostingerMediaDirectory(`${site}/hbuilds/versions/build-a/nodejs`), `${site}/media`);
  assert.equal(hostingerMediaDirectory(`${site}/hbuilds/versions/build-b/nodejs/app`), `${site}/media`);
  assert.equal(hostingerMediaDirectory(`${site}/nodejs`), `${site}/media`);
  assert.equal(hostingerMediaDirectory('/home/u123/domains/other.example/hbuilds/current/nodejs'), '/home/u123/domains/other.example/media');
  assert.equal(hostingerMediaDirectory('/srv/apps/sample/current'), undefined);
  assert.equal(hostingerMediaDirectory(`${site}/public_html/nodejs`), undefined);
});

const { databaseUrls } = await import('../server/database-env.ts');
const configured = databaseUrls();
const shadowUrl = configured.shadowDatabaseUrl;
const shadowName = shadowUrl ? decodeURIComponent(new URL(shadowUrl).pathname.split('/').pop() || '') : '';

test('PostgreSQL-native media storage never creates .media-data and only reads external legacy paths if present', async t => {
  const previous = Object.fromEntries(['NODE_ENV', 'DATABASE_URL', 'MEDIA_STORAGE_DIR'].map(key => [key, process.env[key]]));
  const externalDir = await mkdtemp(path.join(tmpdir(), 'prio-sfm-legacy-'));
  t.after(async () => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    await rm(externalDir, { recursive: true, force: true }).catch(() => {});
  });
  process.env.NODE_ENV = 'development';
  process.env.DATABASE_URL = 'postgresql://media@example.invalid/media';
  delete process.env.MEDIA_STORAGE_DIR;
  assert.equal(legacyMediaRoot(), null);
  assert.equal(existsSync(path.resolve('.media-data')), false);

  process.env.MEDIA_STORAGE_DIR = externalDir;
  assert.equal(legacyMediaRoot(), externalDir);
});

if (!shadowUrl || !/shadow/i.test(shadowName) || shadowUrl === configured.url) {
  test('smart file manager integration (dedicated shadow database required)', { skip: 'Set SHADOW_DATABASE_URL to a dedicated shadow database.' }, () => {});
} else {
  process.env.DATABASE_URL = shadowUrl;
  delete process.env.SHADOW_DATABASE_URL;

  let db;
  let handleLocalApiRequest;
  let legacyFixtureDir;
  let adminAccount;
  let adminCookie = '';
  const createdAssetIds = [];
  const createdFolderIds = [];
  delete process.env.APP_ORIGIN;

  before(async () => {
    legacyFixtureDir = await mkdtemp(path.join(tmpdir(), 'priobangla-sfm-'));
    process.env.MEDIA_STORAGE_DIR = legacyFixtureDir;
    const { getDatabase, resetDatabase } = await import('../server/database.ts');
    db = getDatabase();
    void resetDatabase;
    handleLocalApiRequest = (await import('../server/local-api.ts')).handleLocalApiRequest;

    let role = await db.role.findUnique({ where: { key: 'administrator' } });
    if (!role) role = await db.role.create({ data: { key: 'administrator', label: 'Administrator' } });
    adminAccount = await db.account.create({
      data: { email: `sfm-${randomUUID()}@example.invalid`, passwordHash: 'integration-only' },
    });
    await db.profile.create({ data: { accountId: adminAccount.id, displayName: 'SFM Admin' } });
    await db.accountRole.create({ data: { accountId: adminAccount.id, roleId: role.id } });
    const token = randomBytes(32).toString('base64url');
    await db.session.create({
      data: {
        accountId: adminAccount.id,
        tokenHash: createHash('sha256').update(token).digest('hex'),
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    adminCookie = `priobangla_session=${token}`;
  });

  after(async () => {
    try {
      if (createdAssetIds.length) {
        await db.mediaAsset.deleteMany({ where: { id: { in: createdAssetIds } } }).catch(() => {});
      }
      for (const id of createdFolderIds.reverse()) await db.mediaFolder.deleteMany({ where: { id } });
      if (adminAccount) {
        await db.account.delete({ where: { id: adminAccount.id } }).catch(() => {});
      }
      const { resetDatabase } = await import('../server/database.ts');
      await resetDatabase();
    } finally {
      if (legacyFixtureDir) await rm(legacyFixtureDir, { recursive: true, force: true }).catch(() => {});
    }
  });

  function jsonReq(urlPath, method = 'GET', body, extraHeaders = {}) {
    const headers = new Headers({ host: '127.0.0.1', cookie: adminCookie, ...extraHeaders });
    if (method !== 'GET' && method !== 'HEAD') headers.set('origin', 'http://127.0.0.1');
    if (body !== undefined) headers.set('content-type', 'application/json');
    return new Request('http://127.0.0.1' + urlPath, {
      method,
      headers,
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  }

  test('PostgreSQL chunked upload, ETag/Range delivery, smart optimizer, photo editor, zip download, and policy', async () => {
    const rawPixels = randomBytes(400 * 300 * 3);
    const largeJpeg = await sharp(rawPixels, { raw: { width: 400, height: 300, channels: 3 } })
      .jpeg({ quality: 100 })
      .toBuffer();

    const initRes = await handleLocalApiRequest(jsonReq('/api/library/uploads/init', 'POST', {
      filename: 'festival-photo.jpg',
      folderId: null,
      totalBytes: largeJpeg.byteLength,
    }));
    assert.equal(initRes.status, 201);
    const { uploadId } = await initRes.json();

    const mid = Math.floor(largeJpeg.byteLength / 2);
    for (const [offset, slice] of [[0, largeJpeg.subarray(0, mid)], [mid, largeJpeg.subarray(mid)]]) {
      const chunkRes = await handleLocalApiRequest(new Request(
        `http://127.0.0.1/api/library/uploads/${uploadId}/chunk?offset=${offset}`,
        {
          method: 'PUT',
          headers: {
            host: '127.0.0.1',
            origin: 'http://127.0.0.1',
            cookie: adminCookie,
            'content-type': 'application/octet-stream',
          },
          body: slice,
        },
      ));
      assert.equal(chunkRes.status, 200);
    }

    const completeRes = await handleLocalApiRequest(jsonReq(`/api/library/uploads/${uploadId}/complete`, 'POST', {}));
    assert.equal(completeRes.status, 201);
    const uploaded = await completeRes.json();
    createdAssetIds.push(uploaded.id);
    assert.equal(uploaded.mime, 'image/jpeg');
    assert.equal(uploaded.bytes, largeJpeg.byteLength);
    assert.equal(existsSync(path.resolve('.media-data')), false);

    // Verify direct PostgreSQL streaming, ETag 304, and Range 206
    const fullContent = await handleLocalApiRequest(jsonReq(`/api/library/files/${uploaded.id}/content`));
    assert.equal(fullContent.status, 200);
    const etag = fullContent.headers.get('etag');
    assert.ok(etag);
    assert.deepEqual(Buffer.from(await fullContent.arrayBuffer()), largeJpeg);

    const notModified = await handleLocalApiRequest(jsonReq(`/api/library/files/${uploaded.id}/content`, 'GET', undefined, { 'if-none-match': etag }));
    assert.equal(notModified.status, 304);

    const partialContent = await handleLocalApiRequest(jsonReq(`/api/library/files/${uploaded.id}/content`, 'GET', undefined, { range: 'bytes=10-49' }));
    assert.equal(partialContent.status, 206);
    assert.deepEqual(Buffer.from(await partialContent.arrayBuffer()), largeJpeg.subarray(10, 50));

    // Optimize Preview keeping JPEG format
    const previewRes = await handleLocalApiRequest(jsonReq('/api/library/files/optimize-preview', 'POST', {
      ids: [uploaded.id],
      quality: 65,
      maxWidth: 300,
      format: 'keep',
    }));
    assert.equal(previewRes.status, 200);
    const previewData = await previewRes.json();
    assert.equal(previewData.items.length, 1);
    assert.ok(previewData.items[0].draftId);
    assert.equal(previewData.items[0].targetMime, 'image/jpeg');
    assert.ok(previewData.items[0].optimizedBytes < largeJpeg.byteLength);

    // Apply optimize in-place using staged preview draft (single Sharp encode)
    const optRes = await handleLocalApiRequest(jsonReq('/api/library/files/optimize', 'POST', {
      ids: [uploaded.id],
      quality: 65,
      maxWidth: 300,
      format: 'keep',
      mode: 'replace',
      draftIds: { [uploaded.id]: previewData.items[0].draftId },
    }));
    assert.equal(optRes.status, 200);
    const optData = await optRes.json();
    assert.equal(optData.results[0].id, uploaded.id);
    assert.equal(optData.results[0].file.mime, 'image/jpeg');
    assert.ok(optData.results[0].optimizedBytes < largeJpeg.byteLength);
    assert.equal(await db.mediaVariant.count({ where: { assetId: uploaded.id } }), 0);

    const afterOpt = await handleLocalApiRequest(jsonReq(`/api/library/files/${uploaded.id}/content`));
    assert.equal((await afterOpt.arrayBuffer()).byteLength, optData.results[0].optimizedBytes);

    // Pro Photo Editor (crop + rotate + save as copy)
    const editRes = await handleLocalApiRequest(jsonReq(`/api/library/files/${uploaded.id}/edit`, 'POST', {
      crop: { x: 10, y: 10, width: 120, height: 120 },
      rotate: 90,
      brightness: 1.1,
      quality: 85,
      format: 'keep',
      mode: 'copy',
    }));
    assert.equal(editRes.status, 201);
    const edited = await editRes.json();
    createdAssetIds.push(edited.id);
    assert.notEqual(edited.id, uploaded.id);
    assert.equal(edited.mime, 'image/jpeg');

    // Bulk ZIP Download streamed directly from PostgreSQL chunks
    const zipRes = await handleLocalApiRequest(jsonReq('/api/library/files/zip', 'POST', {
      ids: [uploaded.id, edited.id],
    }));
    assert.equal(zipRes.status, 200);
    assert.equal(zipRes.headers.get('content-type'), 'application/zip');
    const zipBuf = Buffer.from(await zipRes.arrayBuffer());
    assert.equal(zipBuf.subarray(0, 2).toString('utf8'), 'PK');

    // Stats endpoint & upload limit policy
    const statsRes = await handleLocalApiRequest(jsonReq('/api/library/stats', 'GET'));
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.ok(stats.totalFiles >= 2);
    assert.equal(stats.policy.maxFileSizeMb, 512);

    const setLimit = await handleLocalApiRequest(jsonReq('/api/settings/site', 'PUT', {
      contentDensity: 'compact',
      defaultPublishState: 'published',
      notificationMode: 'standard',
      accentTheme: 'orange',
      mediaMaxFileSizeMb: 1,
      mediaChunkSizeMb: 8,
      mediaDefaultOptimizeQuality: 82,
    }));
    assert.equal(setLimit.status, 200);

    const rejectedInit = await handleLocalApiRequest(jsonReq('/api/library/uploads/init', 'POST', {
      filename: 'too-big.mp4',
      folderId: null,
      totalBytes: 2 * 1024 * 1024,
    }));
    assert.equal(rejectedInit.status, 413);

    const restored = await handleLocalApiRequest(jsonReq('/api/settings/site', 'PUT', {
      contentDensity: 'compact',
      defaultPublishState: 'published',
      notificationMode: 'standard',
      accentTheme: 'orange',
      mediaMaxFileSizeMb: 0,
      mediaChunkSizeMb: 8,
      mediaDefaultOptimizeQuality: 82,
    }));
    assert.equal((await restored.json()).mediaMaxFileSizeMb, 512);
  });

  test('direct uploads store 5, 10 and 20 MB JPEGs across PostgreSQL chunks and reject files above hard cap', async () => {
    const photo = await sharp({ create: { width: 128, height: 128, channels: 3, background: 'orange' } }).jpeg().toBuffer();
    const mb = 1024 * 1024;
    for (const size of [5, 10, 20]) {
      const original = Buffer.alloc(size * mb);
      photo.copy(original);
      const response = await handleLocalApiRequest(new Request(`http://127.0.0.1/api/library/files?name=original-${size}.jpg`, {
        method: 'POST',
        headers: { host: '127.0.0.1', origin: 'http://127.0.0.1', cookie: adminCookie, 'content-type': 'application/octet-stream' },
        body: original,
      }));
      assert.equal(response.status, 201);
      const file = await response.json();
      createdAssetIds.push(file.id);
      assert.equal(file.bytes, original.byteLength);
      assert.equal(await db.mediaBlobChunk.count({ where: { assetId: file.id } }), size);
    }
    const rejected = await handleLocalApiRequest(jsonReq('/api/library/uploads/init', 'POST', {
      filename: 'too-big.mp4', totalBytes: 512 * mb + 1,
    }));
    assert.equal(rejected.status, 413);
  });

  test('virtual folders, legacy disk adoption via sync, conflicts, trash, replace and stable URLs', async () => {
    const api = async (route, method, value, status = 200) => {
      const response = await handleLocalApiRequest(jsonReq('/api/library/' + route, method, value));
      const data = await response.json();
      assert.equal(response.status, status, JSON.stringify(data));
      return data;
    };
    const name = 'Festival_' + randomUUID();
    const folder = await api('folders', 'POST', { name }, 201);
    createdFolderIds.push(folder.id);
    const child = await api('folders', 'POST', { name: 'Photos', parentId: folder.id }, 201);
    createdFolderIds.push(child.id);
    await api('folders', 'POST', { name: '../escape' }, 400);
    await api('folders/' + folder.id, 'PATCH', { parentId: child.id }, 409);

    const photo = await sharp({ create: { width: 60, height: 60, channels: 3, background: 'blue' } }).jpeg().toBuffer();
    const legacyDiskPath = path.join(legacyFixtureDir, 'library', name, 'Photos');
    await mkdir(legacyDiskPath, { recursive: true });
    await writeFile(path.join(legacyDiskPath, 'stage.jpg'), photo);

    const oldId = randomUUID();
    const legacyUuidDir = path.join(legacyFixtureDir, oldId);
    await mkdir(legacyUuidDir, { recursive: true });
    await writeFile(path.join(legacyUuidDir, 'original'), photo);
    await writeFile(path.join(legacyUuidDir, 'w320.webp'), photo);
    await db.mediaAsset.create({
      data: {
        id: oldId,
        ownerId: adminAccount.id,
        folderId: child.id,
        filename: 'legacy.jpg',
        storageKey: oldId + '/original',
        contentType: 'image/jpeg',
        kind: 'IMAGE',
        state: 'READY',
        byteSize: BigInt(photo.length),
        variants: { create: { name: 'w320', storageKey: oldId + '/w320.webp', contentType: 'image/webp', byteSize: BigInt(photo.length) } },
      },
    });
    createdAssetIds.push(oldId);

    const report = await api('sync', 'POST', {});
    assert.equal(report.organized, 1);
    assert.equal(report.imported, 1);
    assert.equal(existsSync(legacyUuidDir), false);

    const file = await db.mediaAsset.findFirstOrThrow({ where: { folderId: child.id, filename: 'stage.jpg' } });
    createdAssetIds.push(file.id);
    assert.equal(file.isPublic, false);
    assert.equal((await api('sync', 'POST', {})).imported, 0);

    const route = 'files/' + file.id;
    const duplicate = await api(route + '/copy', 'POST', { folderId: child.id }, 201);
    createdAssetIds.push(duplicate.id);
    assert.equal(duplicate.name, 'stage (1).jpg');
    await api(route, 'PATCH', { name: 'legacy.jpg' }, 409);
    await api(route, 'PATCH', { name: 'Concert.jpg' });
    await api('folders/' + folder.id, 'PATCH', { name: name + '_new' });
    await api('folders/' + child.id, 'PATCH', { parentId: null });
    await api('folders/' + child.id, 'PATCH', { parentId: folder.id });

    const content = await handleLocalApiRequest(jsonReq('/api/library/' + route + '/content?variant=w320'));
    assert.equal(content.status, 200);
    assert.deepEqual(Buffer.from(await content.arrayBuffer()), photo);

    await api(route, 'PATCH', { folderId: null });
    await api(route, 'PATCH', { action: 'trash' });
    await api(route, 'PATCH', { action: 'restore' });

    const optimize = () => api('files/optimize', 'POST', { ids: [file.id], mode: 'replace', format: 'webp', quality: 75 });
    const blockerRes = await handleLocalApiRequest(new Request('http://127.0.0.1/api/library/files?name=Concert.webp', {
      method: 'POST',
      headers: { host: '127.0.0.1', origin: 'http://127.0.0.1', cookie: adminCookie, 'content-type': 'application/octet-stream' },
      body: await sharp({ create: { width: 10, height: 10, channels: 3, background: 'green' } }).webp().toBuffer(),
    }));
    const blocker = await blockerRes.json();
    createdAssetIds.push(blocker.id);

    const blockedOpt = await optimize();
    assert.ok(blockedOpt.results[0].error);
    await api('files/' + blocker.id, 'PATCH', { action: 'trash' });
    await api('files/' + blocker.id, 'DELETE');

    const succeededOpt = await optimize();
    assert.equal(succeededOpt.results[0].name, 'Concert.webp');

    await api('files/' + duplicate.id, 'PATCH', { action: 'trash' });
    await api('files/' + duplicate.id, 'DELETE');
    assert.equal(await db.mediaBlobChunk.count({ where: { assetId: duplicate.id } }), 0);

    await api('files/' + oldId, 'PATCH', { folderId: null });
    await api('folders/' + child.id, 'DELETE');
    await api('folders/' + folder.id, 'DELETE');
    assert.equal(existsSync(path.resolve('.media-data')), false);
  });
}
