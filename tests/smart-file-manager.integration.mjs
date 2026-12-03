import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { loadEnvFile } from 'node:process';
import sharp from 'sharp';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
if (existsSync(path.join(root, '.env.local'))) loadEnvFile(path.join(root, '.env.local'));

const { databaseUrls } = await import('../server/database-env.ts');
const configured = databaseUrls();
const shadowUrl = configured.shadowDatabaseUrl;
const shadowName = shadowUrl ? decodeURIComponent(new URL(shadowUrl).pathname.split('/').pop() || '') : '';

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
    assert.equal(stats.policy.maxFileSizeMb, 0);

    // 8. Admin-configurable limit enforcement in Site Settings (set 1 MB, verify 2 MB init rejected, restore 0)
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

    await handleLocalApiRequest(jsonReq('/api/settings/site', 'PUT', {
      contentDensity: 'compact',
      defaultPublishState: 'published',
      notificationMode: 'standard',
      accentTheme: 'orange',
      mediaMaxFileSizeMb: 0,
      mediaChunkSizeMb: 8,
      mediaDefaultOptimizeQuality: 82,
    }));
  });
}
