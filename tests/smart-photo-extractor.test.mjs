import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { evaluateItems, extractUrlDimensionHint, getAssetDedupeKey } from '../tools/smart-photo-extractor/filter-engine.js';

const extDir = path.resolve('tools/smart-photo-extractor');

test('extension manifest and assets are valid and English-only', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(extDir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.side_panel.default_path, 'sidepanel.html');
  assert.ok(fs.existsSync(path.join(extDir, 'icons/icon16.png')));
  assert.ok(fs.existsSync(path.join(extDir, 'icons/icon128.png')));

  for (const file of ['manifest.json', 'background.js', 'filter-engine.js', 'page-scanner.js', 'sidepanel.html', 'sidepanel.css', 'sidepanel.js']) {
    const content = fs.readFileSync(path.join(extDir, file), 'utf8');
    assert.equal(/[\u0980-\u09FF]/.test(content), false, `${file} should not contain Bengali characters`);
  }
});

test('smart filter keeps real album photos and excludes avatars, UI, small thumbs, and duplicates', () => {
  const raw = [
    {
      url: 'https://scontent.fdac24-1.fna.fbcdn.net/v/t39.30808-6/472910234_1023456789_987654321_n.jpg?stp=dst-jpg_p480x480&_nc_cat=1&oh=abc&oe=123',
      naturalWidth: 480,
      naturalHeight: 360,
      renderWidth: 240,
      renderHeight: 180,
      alt: 'Stage performance photo',
      isCircular: false,
      inAvatarContext: false,
      inNavOrChrome: false,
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
    },
  ];

  const evaluated = evaluateItems(raw, {
    preset: 'balanced',
    hideUiAndAvatars: true,
    deduplicate: true,
  });

  const real = evaluated.filter(item => item.isReal);
  assert.equal(real.length, 1);
  assert.equal(real[0].effectiveWidth, 1440);
  assert.equal(
    getAssetDedupeKey(raw[0].url),
    getAssetDedupeKey(raw[1].url),
  );
  assert.deepEqual(extractUrlDimensionHint(raw[2].url), { width: 60, height: 60 });
});
