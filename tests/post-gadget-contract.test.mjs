import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(path, 'utf8');

const galleryBuilderFiles = [
  'components/manager/GalleryManager.tsx',
  'components/manager/galleryBuilder/displayBuilderConstants.ts',
  'components/manager/galleryBuilder/RenderSettings.tsx',
  'components/manager/galleryBuilder/FocusPointPicker.tsx',
  'components/manager/galleryBuilder/DisplayKindTabs.tsx',
  'components/manager/galleryBuilder/DisplayFormHeader.tsx',
  'components/manager/galleryBuilder/WideSliderBuilder.tsx',
  'components/manager/galleryBuilder/TabSourcesBuilder.tsx',
  'components/manager/galleryBuilder/GallerySourceDetails.tsx',
  'components/manager/galleryBuilder/GalleryMediaPicker.tsx',
  'components/manager/galleryBuilder/DisplayList.tsx',
];
const readGalleryManager = async () => (await Promise.all(galleryBuilderFiles.map(read))).join(String.fromCharCode(10));

const pageSectionFiles = [
  'components/manager/PageSectionManager.tsx',
  'components/manager/pageSections/pageSectionConstants.tsx',
  'components/manager/pageSections/homeStructure.ts',
  'components/manager/pageSections/AlbumPicker.tsx',
  'components/manager/pageSections/SectionForm.tsx',
  'components/manager/pageSections/SectionCard.tsx',
  'components/manager/pageSections/PageGadgetCard.tsx',
  'components/manager/pageSections/AfterSectionControl.tsx',
];
const readPageSectionManager = async () => (await Promise.all(pageSectionFiles.map(read))).join(String.fromCharCode(10));

test('post gadget configuration covers four designs, six independent regions and a linked banner', async () => {
  const domain = await read('domain/postGadgets.ts');
  for (const design of ['newsroom', 'magazine', 'bento', 'portal']) assert.match(domain, new RegExp(`'${design}'`));
  for (const region of ['leftPrimary', 'leftSecondary', 'centerPrimary', 'centerSecondary', 'rightPrimary', 'rightSecondary']) {
    assert.match(domain, new RegExp(region));
  }
  assert.match(domain, /interface PostGadgetAd/);
  assert.match(domain, /linkUrl: string/);
});

test('post gadget builder is available in Legacy UI Builder with complete controls', async () => {
  const galleryManager = await readGalleryManager();
  const manager = await read('components/manager/PostGadgetManager.tsx');
  assert.match(galleryManager, /Post Gadgets/);
  assert.match(galleryManager, /P-GRID/);
  assert.match(galleryManager, /<PostGadgetManager notify=\{send\}\s*\/>/);
  for (const control of [
    /Design preset/, /Section sources/, /Left · Primary/, /Right · Primary/,
    /Banner \/ ad/, /Destination link/, /Live design preview/,
  ]) assert.match(manager, control);
  assert.match(manager, /Live Sync · PostgreSQL/);
  assert.match(manager, /MobileLayoutControls/);
});

test('post grid is a selectable Page Sections gadget with an exact instance', async () => {
  const catalog = await read('services/homeGadgetCatalog.ts');
  const sections = await readPageSectionManager();
  const home = await read('components/HomePage.tsx');
  assert.match(catalog, /id: 'post-grid'/);
  assert.match(catalog, /componentName: 'HomePostGrid'/);
  assert.match(sections, /gadget\.id === 'post-grid'/);
  assert.match(sections, /postGadgetInstances/);
  assert.match(home, /<HomePostGrid instanceId=\{section\.gadgetInstanceId\}\s*\/>/);
});

test('all four render presets keep side regions and banner support', async () => {
  const renderer = await read('components/post/PostGridGadget.tsx');
  for (const design of ['magazine', 'bento', 'portal']) assert.match(renderer, new RegExp(`config\\.design === '${design}'`));
  assert.match(renderer, /const sideLeft/);
  assert.match(renderer, /const sideRight/);
  assert.match(renderer, /<AdBanner config=\{config\}/);
  assert.match(renderer, /postEngine\.listPublic\(80\)/);
});

test('post gadget configuration supports distinct draft and published reads', async () => {
  const engine = await read('services/postGadgetEngine.ts');
  assert.match(engine, /storageMode: 'postgresql'/);
  assert.match(engine, /cmsApi\.list<PostGadgetConfig>\('post-gadget', true\)/);
  assert.doesNotMatch(engine, /\bfetch\(|localStorage|indexedDB/);
});
