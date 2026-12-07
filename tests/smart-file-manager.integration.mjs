import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { loadEnvFile } from 'node:process';
import sharp from 'sharp';
import { hostingerMediaDirectory, writableStorageRoot } from '../server/media-tree.ts';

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

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
if (existsSync(path.join(root, '.env.local'))) loadEnvFile(path.join(root, '.env.local'));

const { databaseUrls } = await import('../server/database-env.ts');
const configured = databaseUrls();
const shadowUrl = configured.shadowDatabaseUrl;
const shadowName = shadowUrl ? decodeURIComponent(new URL(shadowUrl).pathname.split('/').pop() || '') : '';

test('development media writes require a shared volume when configured with a remote database', t => {
  const previous = Object.fromEntries(['NODE_ENV', 'DATABASE_URL', 'MEDIA_STORAGE_DIR'].map(key => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.NODE_ENV = 'development';
  process.env.DATABASE_URL = 'postgresql://media@example.invalid/media';
  delete process.env.MEDIA_STORAGE_DIR;
  assert.throws(writableStorageRoot, /remote database.*shared media volume/);
  process.env.MEDIA_STORAGE_DIR = path.join(tmpdir(), 'shared-volume-example');
  assert.equal(writableStorageRoot(), process.env.MEDIA_STORAGE_DIR);
});

if (!shadowUrl || !/shadow/i.test(shadowName) || shadowUrl === configured.url) {
  test('smart file manager integration (dedicated shadow database required)', { skip: 'Set SHADOW_DATABASE_URL to a dedicated shadow database.' }, () => {});
} else {
  process.env.DATABASE_URL = shadowUrl;
  delete process.env.SHADOW_DATABASE_URL;

  let db;
  let handleLocalApiRequest;
  let temporaryStorage;
  let adminAccount;
  let adminCookie = '';
  const createdAssetIds = [];
  const createdFolderIds = [];
  delete process.env.APP_ORIGIN;

  before(async () => {
    temporaryStorage = await mkdtemp(path.join(tmpdir(), 'priobangla-sfm-'));
    process.env.MEDIA_STORAGE_DIR = temporaryStorage;
    db = (await import('../server/database.ts')).getDatabase();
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
      await db?.$disconnect();
    } finally {
      if (temporaryStorage) await rm(temporaryStorage, { recursive: true, force: true }).catch(() => {});
    }
  });

  function jsonReq(urlPath, method = 'GET', body) {
    const headers = new Headers({ host: '127.0.0.1', cookie: adminCookie });
    if (method !== 'GET' && method !== 'HEAD') headers.set('origin', 'http://127.0.0.1');
    if (body !== undefined) headers.set('content-type', 'application/json');
    return new Request('http://127.0.0.1' + urlPath, {
      method,
      headers,
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  }

  test('chunked upload, smart optimizer (keep JPEG), photo editor, zip download, and admin media policy', async () => {
    // 1. Create a large uncompressed-ish noisy JPEG (400x300)
    const rawPixels = randomBytes(400 * 300 * 3);
    const largeJpeg = await sharp(rawPixels, { raw: { width: 400, height: 300, channels: 3 } })
      .jpeg({ quality: 100 })
      .toBuffer();

    // 2. Chunked upload in 2 halves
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

    const library = path.join(temporaryStorage, 'library');
    assert.deepEqual(await readdir(library), ['festival-photo.jpg']);
    assert.deepEqual(await readFile(path.join(library, uploaded.name)), largeJpeg);

    // 3. Optimize Preview keeping JPEG format
    const previewRes = await handleLocalApiRequest(jsonReq('/api/library/files/optimize-preview', 'POST', {
      ids: [uploaded.id],
      quality: 65,
      maxWidth: 300,
      format: 'keep',
    }));
    assert.equal(previewRes.status, 200);
    const previewData = await previewRes.json();
    assert.equal(previewData.items.length, 1);
    assert.equal(previewData.items[0].targetMime, 'image/jpeg');
    assert.ok(previewData.items[0].optimizedBytes < largeJpeg.byteLength);
    assert.deepEqual(await readFile(path.join(library, uploaded.name)), largeJpeg);

    // 4. Apply optimize in-place (keeps same file ID!)
    const optRes = await handleLocalApiRequest(jsonReq('/api/library/files/optimize', 'POST', {
      ids: [uploaded.id],
      quality: 65,
      maxWidth: 300,
      format: 'keep',
      mode: 'replace',
    }));
    assert.equal(optRes.status, 200);
    const optData = await optRes.json();
    assert.equal(optData.results[0].id, uploaded.id);
    assert.equal(optData.results[0].file.mime, 'image/jpeg');
    assert.ok(optData.results[0].optimizedBytes < largeJpeg.byteLength);

    assert.deepEqual(await readdir(library), ['festival-photo.jpg']);
    assert.deepEqual(await readdir(path.join(temporaryStorage, '.tmp')), []);
    assert.equal(await db.mediaVariant.count({ where: { assetId: uploaded.id } }), 0);
    assert.equal((await readFile(path.join(library, uploaded.name))).length, optData.results[0].optimizedBytes);

    // 5. Pro Photo Editor (crop + rotate + save as copy)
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

    // 6. Bulk ZIP Download
    const zipRes = await handleLocalApiRequest(jsonReq('/api/library/files/zip', 'POST', {
      ids: [uploaded.id, edited.id],
    }));
    assert.equal(zipRes.status, 200);
    assert.equal(zipRes.headers.get('content-type'), 'application/zip');
    const zipBuf = Buffer.from(await zipRes.arrayBuffer());
    assert.equal(zipBuf.subarray(0, 2).toString('utf8'), 'PK');

    // 7. Stats endpoint
    const statsRes = await handleLocalApiRequest(jsonReq('/api/library/stats', 'GET'));
    assert.equal(statsRes.status, 200);
    const stats = await statsRes.json();
    assert.ok(stats.totalFiles >= 2);
    assert.equal(stats.policy.maxFileSizeMb, 512);

    // Lower per-file limits still apply, while a legacy Unlimited value maps to 512 MB.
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

  test('direct uploads preserve 5, 10 and 20 MB JPEGs and reject files above the hard cap', async () => {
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
      assert.deepEqual(await readFile(path.join(temporaryStorage, 'library', file.name)), original);
    }
    const rejected = await handleLocalApiRequest(jsonReq('/api/library/uploads/init', 'POST', {
      filename: 'too-big.mp4', totalBytes: 512 * mb + 1,
    }));
    assert.equal(rejected.status, 413);
  });

  test('named folders, legacy migration, sync, conflicts, trash, replace and stable URLs', async () => {
    const api = async (route, method, value, status = 200) => {
      const response = await handleLocalApiRequest(jsonReq('/api/library/' + route, method, value));
      const data = await response.json();
      assert.equal(response.status, status, JSON.stringify(data));
      return data;
    };
    const library = path.join(temporaryStorage, 'library');
    const name = 'Festival_' + randomUUID();
    const folder = await api('folders', 'POST', { name }, 201);
    createdFolderIds.push(folder.id);
    const child = await api('folders', 'POST', { name: 'Photos', parentId: folder.id }, 201);
    createdFolderIds.push(child.id);
    await api('folders', 'POST', { name: '../escape' }, 400);
    await api('folders/' + folder.id, 'PATCH', { parentId: child.id }, 409);
    const photo = await sharp({ create: { width: 60, height: 60, channels: 3, background: 'blue' } }).jpeg().toBuffer();
    const disk = path.join(library, name, 'Photos');
    await writeFile(path.join(disk, 'stage.jpg'), photo);
    const oldId = randomUUID();
    const legacy = path.join(temporaryStorage, oldId);
    await mkdir(legacy);
    await writeFile(path.join(legacy, 'original'), photo);
    await writeFile(path.join(legacy, 'w320.webp'), photo);
    await db.mediaAsset.create({ data: {
      id: oldId, ownerId: adminAccount.id, folderId: child.id, filename: 'legacy.jpg', storageKey: oldId + '/original',
      contentType: 'image/jpeg', kind: 'IMAGE', state: 'READY', byteSize: BigInt(photo.length),
      variants: { create: { name: 'w320', storageKey: oldId + '/w320.webp', contentType: 'image/webp', byteSize: BigInt(photo.length) } },
    } });
    createdAssetIds.push(oldId);
    const report = await api('sync', 'POST', {});
    assert.equal(report.organized, 1);
    assert.equal(report.imported, 1);
    assert.equal(existsSync(legacy), false);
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
    const renamed = path.join(library, name + '_new', 'Photos');
    assert.deepEqual(await readFile(path.join(renamed, 'Concert.jpg')), photo);
    await api('folders/' + child.id, 'PATCH', { parentId: null });
    assert.deepEqual(await readFile(path.join(library, 'Photos', 'Concert.jpg')), photo);
    await api('folders/' + child.id, 'PATCH', { parentId: folder.id });
    const content = await handleLocalApiRequest(jsonReq('/api/library/' + route + '/content?variant=w320'));
    assert.equal(content.status, 200);
    assert.deepEqual(Buffer.from(await content.arrayBuffer()), photo);
    await api(route, 'PATCH', { folderId: null });
    await api(route, 'PATCH', { action: 'trash' });
    assert.equal(existsSync(path.join(library, 'Concert.jpg')), false);
    assert.deepEqual(await readFile(path.join(temporaryStorage, '.trash', file.id, 'Concert.jpg')), photo);
    await api(route, 'PATCH', { action: 'restore' });
    const optimize = () => api('files/optimize', 'POST', { ids: [file.id], mode: 'replace', format: 'webp', quality: 75 });
    await writeFile(path.join(library, 'Concert.webp'), 'keep');
    await optimize();
    assert.deepEqual(await readFile(path.join(library, 'Concert.jpg')), photo);
    assert.equal(await readFile(path.join(library, 'Concert.webp'), 'utf8'), 'keep');
    await rm(path.join(library, 'Concert.webp'));
    await optimize();
    assert.deepEqual((await readdir(library)).filter(item => item.startsWith('Concert')), ['Concert.webp']);
    assert.equal((await sharp(path.join(library, 'Concert.webp')).metadata()).format, 'webp');
    await api('files/' + duplicate.id, 'PATCH', { action: 'trash' });
    await api('files/' + duplicate.id, 'DELETE');
    assert.deepEqual(await readdir(renamed), ['legacy.jpg']);
    await api('files/' + oldId, 'PATCH', { folderId: null });
    await api('folders/' + child.id, 'DELETE');
    assert.equal(existsSync(renamed), false);
    await api('folders/' + folder.id, 'DELETE');
    assert.equal(existsSync(path.dirname(renamed)), false);
    assert.deepEqual(await readdir(path.join(temporaryStorage, '.tmp')), []);
  });
}
