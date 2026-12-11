import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import {
  buildCdnUpgradeCandidate,
  evaluateItems,
  extractUrlDimensionHint,
  getAssetDedupeKey,
  unwrapProxyAndCdnUrl,
} from '../tools/smart-photo-extractor/filter-engine.js';

const extDir = path.resolve('tools/smart-photo-extractor');

test('extension manifest, assets, and script syntax are valid and English-only', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.side_panel.default_path, 'sidepanel.html');
  assert.ok(fs.existsSync(path.join(extDir, 'icons/icon16.png')));
  assert.ok(fs.existsSync(path.join(extDir, 'icons/icon128.png')));

  for (const file of [
    'manifest.json',
    'background.js',
    'filter-engine.js',
    'main-world-hook.js',
    'page-scanner.js',
    'sidepanel.html',
    'sidepanel.css',
    'sidepanel.js',
  ]) {
    const content = fs.readFileSync(path.join(extDir, file), 'utf8');
    assert.equal(/[\u0980-\u09FF]/.test(content), false, `${file} should not contain Bengali characters`);
  }

  // Verify classic injected scripts parse cleanly without syntax errors
  for (const classicScript of ['background.js', 'main-world-hook.js', 'page-scanner.js']) {
    const code = fs.readFileSync(path.join(extDir, classicScript), 'utf8');
    assert.doesNotThrow(() => new vm.Script(code, { filename: classicScript }));
  }
});

test('smart filter keeps real HD album photos and excludes grid crops, 552x414 previews, covers, avatars, UI, and duplicates', () => {
  const raw = [
    {
      url: 'https://scontent.fdac24-1.fna.fbcdn.net/v/t39.30808-6/472910234_1023456789_987654321_n.jpg?stp=dst-jpg_s417x417&_nc_cat=1&oh=abc&oe=123',
      naturalWidth: 417,
      naturalHeight: 417,
      renderWidth: 200,
      renderHeight: 200,
      alt: 'Stage performance crop',
      isCircular: false,
      inAvatarContext: false,
      inNavOrChrome: false,
      isPageCover: false,
      photoPageUrl: 'https://www.facebook.com/photo/?fbid=1023456789&set=a.1460637459431253',
    },
    {
      url: 'https://scontent.fdac24-1.fna.fbcdn.net/v/t39.30808-6/472910235_1023456790_987654322_n.jpg?stp=dst-jpg_s552x414&_nc_cat=1&oh=abc&oe=123',
      naturalWidth: 552,
      naturalHeight: 414,
      renderWidth: 320,
      renderHeight: 240,
      alt: 'Unresolved 552x414 preview',
      isCircular: false,
      inAvatarContext: false,
      inNavOrChrome: false,
      isPageCover: false,
      photoPageUrl: 'https://www.facebook.com/photo/?fbid=1023456790&set=a.1460637459431253',
      fbid: '1023456790',
    },
    {
      url: 'https://scontent.fdac24-1.fna.fbcdn.net/v/t39.30808-6/472910234_1023456789_987654321_n.jpg?_nc_cat=1&oh=abc&oe=123',
      naturalWidth: 1440,
      naturalHeight: 1080,
      renderWidth: 720,
      renderHeight: 540,
      alt: 'Stage performance photo',
      isCircular: false,
      inAvatarContext: false,
      inNavOrChrome: false,
      isPageCover: false,
      hdResolved: true,
    },
    {
      url: 'https://scontent.fdac24-1.fna.fbcdn.net/v/t39.30808-6/481476572_10484051539_111_n.jpg',
      naturalWidth: 960,
      naturalHeight: 960,
      renderWidth: 960,
      renderHeight: 400,
      alt: 'Page cover banner',
      isCircular: false,
      inAvatarContext: false,
      inNavOrChrome: false,
      isPageCover: true,
    },
    {
      url: 'https://scontent.fdac24-1.fna.fbcdn.net/v/t39.30808-1/999999_111111_222222_n.jpg?stp=cp0_dst-jpg_p60x60',
      naturalWidth: 60,
      naturalHeight: 60,
      renderWidth: 40,
      renderHeight: 40,
      alt: 'Profile photo',
      isCircular: true,
      inAvatarContext: true,
      inNavOrChrome: false,
      isPageCover: false,
    },
    {
      url: 'https://static.xx.fbcdn.net/rsrc.php/v3/y4/r/emoji_sprite.png',
      naturalWidth: 300,
      naturalHeight: 300,
      renderWidth: 24,
      renderHeight: 24,
      alt: 'Like',
      isCircular: false,
      inAvatarContext: false,
      inNavOrChrome: false,
      isPageCover: false,
    },
    {
      url: 'https://example.com/pixel.gif',
      naturalWidth: 1,
      naturalHeight: 1,
      renderWidth: 1,
      renderHeight: 1,
      alt: '',
      isCircular: false,
      inAvatarContext: false,
      inNavOrChrome: false,
      isPageCover: false,
    },
  ];

  const evaluated = evaluateItems(raw, {
    preset: 'balanced',
    hideUiAndAvatars: true,
    hideGridCrops: true,
    deduplicate: true,
  });

  const real = evaluated.filter(item => item.isReal);
  assert.equal(real.length, 1);
  assert.equal(real[0].effectiveWidth, 1440);

  const preview552 = evaluated.find(item => item.fbid === '1023456790');
  assert.equal(preview552.isReal, false);
  assert.equal(preview552.isPendingHd, true);
  assert.ok(preview552.reasons.includes('Grid Crop'));

  const cover = evaluated.find(item => item.isPageCover);
  assert.ok(cover.reasons.includes('Page Cover / Header'));
  assert.equal(getAssetDedupeKey(raw[0].url), getAssetDedupeKey(raw[2].url));
  assert.deepEqual(extractUrlDimensionHint(raw[4].url), { width: 60, height: 60 });
});

test('universal proxy unwrapping, CDN candidate building, and aspect ratio filtering work accurately', () => {
  assert.equal(
    unwrapProxyAndCdnUrl('https://priobangla.org/_next/image?url=%2Fuploads%2Fhero.jpg&w=640&q=75'),
    'https://priobangla.org/uploads/hero.jpg',
  );
  assert.equal(
    unwrapProxyAndCdnUrl('https://images.unsplash.com/photo-123?auto=format&w=400&h=300'),
    'https://images.unsplash.com/photo-123?auto=format&w=2400',
  );

  assert.equal(
    buildCdnUpgradeCandidate('https://blog.example.com/wp-content/uploads/2026/05/event-300x200.jpg'),
    'https://blog.example.com/wp-content/uploads/2026/05/event.jpg',
  );
  assert.equal(
    buildCdnUpgradeCandidate('https://cdn.shopify.com/s/files/1/photo_medium.webp?v=123'),
    'https://cdn.shopify.com/s/files/1/photo.webp?v=123',
  );
  assert.equal(
    buildCdnUpgradeCandidate('https://scontent.fdac24-1.fna.fbcdn.net/v/t39/123_n.jpg?oh=abc&oe=456'),
    '',
  );

  const items = [
    { url: 'https://example.com/wide.jpg', naturalWidth: 1920, naturalHeight: 1080 },
    { url: 'https://example.com/tall.jpg', naturalWidth: 1080, naturalHeight: 1920 },
    { url: 'https://example.com/square.jpg', naturalWidth: 1200, naturalHeight: 1200 },
  ];
  assert.deepEqual(
    evaluateItems(items, { aspectFilter: 'landscape' }).filter(i => i.isReal).map(i => i.url),
    ['https://example.com/wide.jpg'],
  );
  assert.deepEqual(
    evaluateItems(items, { aspectFilter: 'portrait' }).filter(i => i.isReal).map(i => i.url),
    ['https://example.com/tall.jpg'],
  );
  assert.deepEqual(
    evaluateItems(items, { aspectFilter: 'square' }).filter(i => i.isReal).map(i => i.url),
    ['https://example.com/square.jpg'],
  );
});
