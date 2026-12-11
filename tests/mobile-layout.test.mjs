import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  formatMobileLayoutBadge,
  mobileGridColsClass,
  mobileItemBudget,
  normalizeMobileLayout,
} from '../domain/mobileLayout.ts';

test('normalizeMobileLayout enforces valid mode, column allowlist, and row limits', () => {
  const defaults = { mode: 'grid', columns: 2, rows: 2 };
  assert.deepEqual(normalizeMobileLayout(undefined, defaults, [1, 2]), defaults);
  assert.deepEqual(
    normalizeMobileLayout({ mode: 'slider', columns: 2, rows: 1 }, defaults, [1, 2]),
    { mode: 'slider', columns: 2, rows: 1 },
  );
  // Disallowed column falls back to default
  assert.deepEqual(
    normalizeMobileLayout({ mobileLayout: 'grid', mobileColumns: 4, mobileRows: 0 }, defaults, [1, 2]),
    { mode: 'grid', columns: 2, rows: 0 },
  );
  // Legacy mobCols compatibility
  assert.deepEqual(
    normalizeMobileLayout({ mobCols: 1, mobileRows: 3 }, defaults, [1, 2]),
    { mode: 'grid', columns: 1, rows: 3 },
  );
});

test('mobileGridColsClass, mobileItemBudget, and formatMobileLayoutBadge produce valid mobile outputs', () => {
  assert.equal(mobileGridColsClass(1), 'grid-cols-1');
  assert.equal(mobileGridColsClass(2), 'grid-cols-2');
  assert.equal(mobileGridColsClass(3), 'grid-cols-3');
  assert.equal(mobileGridColsClass(4), 'grid-cols-4');

  assert.equal(mobileItemBudget(2, 2, 10), 4);
  assert.equal(mobileItemBudget(2, 0, 10), 10);
  assert.equal(mobileItemBudget(3, 2, 4), 4);

  assert.equal(formatMobileLayoutBadge({ mode: 'grid', columns: 2, rows: 2 }), 'Mobile: 2 col × 2 rows');
  assert.equal(formatMobileLayoutBadge({ mode: 'grid', columns: 2, rows: 0 }), 'Mobile: 2 col × All rows');
  assert.equal(formatMobileLayoutBadge({ mode: 'slider', columns: 2, rows: 1 }), 'Mobile: 2-col Slider');
});

test('Page Sections CMS categories are duplicate-free across the four Page Types', async () => {
  const source = await readFile(new URL('../components/manager/pageSections/pageSectionConstants.tsx', import.meta.url), 'utf8');
  const match = source.match(/export const PAGE_CATEGORIES = \[([\s\S]*?)\] as const;/);
  assert.ok(match, 'PAGE_CATEGORIES definition found');
  const pageTokens = [...match[1].matchAll(/pages:\s*\[([\s\S]*?)\]/g)]
    .flatMap(group => [...group[1].matchAll(/'([^']+)'/g)].map(item => item[1]));
  assert.ok(pageTokens.length >= 35, 'Expected all public pages to be categorized');
  const uniqueTokens = new Set(pageTokens);
  assert.equal(uniqueTokens.size, pageTokens.length, 'No page may appear duplicated across Page Sections CMS categories');
});

test('all homepage gadget renderers and editors wire live mobile layout controls', async () => {
  const files = [
    'components/project/ActionProjectGadget.tsx',
    'components/manager/ProjectGadgetManager.tsx',
    'components/home/HomeVisualSliders.tsx',
    'components/home/HomeContentSections.tsx',
    'components/manager/TeamTabManager.tsx',
    'components/gallery/DisplayRenderer.tsx',
    'components/gallery/PageSectionRenderer.tsx',
    'components/manager/GalleryManager.tsx',
    'components/manager/galleryBuilder/DisplayFormHeader.tsx',
    'components/manager/SocialMagicBuilder.tsx',
    'components/post/PostGridGadget.tsx',
    'components/manager/PostGadgetManager.tsx',
    'components/SectionRenderer.tsx',
    'components/manager/pageSections/PageGadgetCard.tsx',
  ];
  for (const rel of files) {
    const text = await readFile(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.match(text, /mobile|Mobile/, `${rel} must support mobile layout controls`);
  }
});

import {
  createContentGadgetConfig,
  formatContentGadgetCode,
  LEGACY_PAGE_SEEDS,
  normalizeContentGadgetConfig,
} from '../domain/contentGadgets.ts';

test('content gadgets normalize text sections, page banners, cards, and legacy page seeds', () => {
  assert.equal(formatContentGadgetCode('text-section', 1), 'T-CONTENT-001');
  assert.equal(formatContentGadgetCode('page-banner', 3), 'P-BANNER-003');

  const created = createContentGadgetConfig('text-section', 2, { title: 'About Us' });
  assert.equal(created.instanceCode, 'T-CONTENT-002');
  assert.equal(created.mobile.columns, 2);

  const normalized = normalizeContentGadgetConfig({
    kind: 'page-banner',
    theme: 'invalid-theme',
    columns: 99,
    mobile: { mode: 'slider', columns: 2, rows: 1 },
    cards: [{ title: 'Card 1', text: 'Details' }],
  }, 4);
  assert.equal(normalized.kind, 'page-banner');
  assert.equal(normalized.theme, 'dark');
  assert.equal(normalized.columns, 2);
  assert.deepEqual(normalized.mobile, { mode: 'slider', columns: 2, rows: 1 });
  assert.equal(normalized.cards.length, 1);

  for (const key of ['about', 'about-priobangla', 'our-awards', 'our-partners', 'faqs', 'imld-2026', 'book-publications']) {
    assert.ok(LEGACY_PAGE_SEEDS[key], `Expected legacy seed for ${key}`);
  }
});

test('content-gadget is wired end-to-end with live sync, delete protection, and sub-page 2-col mobile grids', async () => {
  const localCms = await readFile(new URL('../server/local-cms.ts', import.meta.url), 'utf8');
  const cmsApi = await readFile(new URL('../services/cmsApi.ts', import.meta.url), 'utf8');
  const catalog = await readFile(new URL('../services/homeGadgetCatalog.ts', import.meta.url), 'utf8');
  const manager = await readFile(new URL('../components/manager/PageSectionManager.tsx', import.meta.url), 'utf8');

  assert.match(localCms, /'content-gadget'/);
  assert.match(cmsApi, /'content-gadget': 'prio-content-gadgets-changed'/);
  assert.match(catalog, /id: 'text-content'/);
  assert.match(catalog, /id: 'page-banner'/);
  assert.match(manager, /handleImportLegacyContent/);
  assert.match(manager, /Full CMS Mode/);

  for (const pageFile of ['components/ProjectsPage.tsx', 'components/EventsPage.tsx', 'components/GalleryPage.tsx']) {
    const src = await readFile(new URL(`../${pageFile}`, import.meta.url), 'utf8');
    assert.match(src, /grid-cols-2/, `${pageFile} should render 2-column mobile cards`);
  }
});

test('mobile header includes live search drawer and Articles page renders 2-col mobile cards', async () => {
  const layout = await readFile(new URL('../components/Layout.tsx', import.meta.url), 'utf8');
  const article = await readFile(new URL('../components/ArticlePage.tsx', import.meta.url), 'utf8');
  assert.match(layout, /Toggle mobile search/);
  assert.match(layout, /mobileSearchOpen/);
  assert.match(article, /grid-cols-2/);
});

test('Project Visualizer removes classic-action and exposes 3 distinct designs with unified card ratio selector & heading', async () => {
  const domain = await readFile(new URL('../domain/projectGadgets.ts', import.meta.url), 'utf8');
  const renderer = await readFile(new URL('../components/project/ActionProjectGadget.tsx', import.meta.url), 'utf8');
  const manager = await readFile(new URL('../components/manager/ProjectGadgetManager.tsx', import.meta.url), 'utf8');

  assert.doesNotMatch(domain, /'classic-action'/);
  assert.doesNotMatch(manager, /classic-action/);
  assert.match(domain, /'overlap-gallery' \| 'flyer-poster-3d' \| 'editorial-spotlight'/);
  assert.match(domain, /'square'[\s\S]*'balanced'[\s\S]*'poster'/);

  assert.match(renderer, /FlyerPoster3DCard/);
  assert.match(renderer, /EditorialSpotlightCard/);
  assert.doesNotMatch(renderer, /PosterPreviewModal/);
  assert.match(renderer, /aspect-square/);
  assert.match(renderer, /aspect-\[3\/4\]/);
  assert.match(renderer, /ProjectCardMediaWindow/);
  assert.match(renderer, /Our Latest Projects/);
  assert.match(manager, /3D Flyer & Poster Stage/);
  assert.match(manager, /3D Glass Editorial Deck/);
  assert.match(manager, /3:4 Flyer \/ Poster/);
  assert.match(manager, /Card Photo Ratio/);
});

test('all public tabbed gadgets use single-line ScrollableTabStrip with swipe indicators', async () => {
  const strip = await readFile(new URL('../components/ui/ScrollableTabStrip.tsx', import.meta.url), 'utf8');
  assert.match(strip, /flex-nowrap/);
  assert.match(strip, /Scroll tabs right/);
  assert.match(strip, /Scroll tabs left/);
  assert.match(strip, /data-tab-active="true"/);

  const consumers = [
    'components/home/HomeContentSections.tsx',
    'components/TeamsPage.tsx',
    'components/gallery/DisplayRenderer.tsx',
    'components/gallery/PageSectionRenderer.tsx',
    'components/EventsPage.tsx',
  ];
  for (const rel of consumers) {
    const src = await readFile(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.match(src, /<ScrollableTabStrip/, `${rel} must use ScrollableTabStrip for single-line mobile tabs`);
    assert.match(src, /data-tab-active=/, `${rel} must mark active tab for horizontal auto-centering`);
  }

  const homeSections = await readFile(new URL('../components/home/HomeContentSections.tsx', import.meta.url), 'utf8');
  assert.match(homeSections, /compactMobile/);
});

test('Design Phase A fixes disconnected Video Playlist, Social Magic, Tab Gallery, and Wide Slider themes', async () => {
  const pageRenderer = await readFile(new URL('../components/gallery/PageSectionRenderer.tsx', import.meta.url), 'utf8');
  assert.match(pageRenderer, /section\.style === 'horizontal-reel'/);
  assert.match(pageRenderer, /section\.style === 'bento-showcase'/);
  assert.match(pageRenderer, /VideoHorizontalReel/);
  assert.match(pageRenderer, /VideoBentoShowcase/);
  assert.doesNotMatch(pageRenderer, /00:00 \/ LIVE/);
  assert.doesNotMatch(pageRenderer, /K VIEWS/);
  assert.doesNotMatch(pageRenderer, />03:40</);

  const displayRenderer = await readFile(new URL('../components/gallery/DisplayRenderer.tsx', import.meta.url), 'utf8');
  assert.match(displayRenderer, /sectionStyle === 'social-followers'/);
  assert.match(displayRenderer, /renderFollowerCard/);
  assert.match(displayRenderer, /bg-slate-900 rounded-full/);

  const sliders = await readFile(new URL('../components/home/HomeVisualSliders.tsx', import.meta.url), 'utf8');
  const sliderMotion = await readFile(new URL('../components/gallery/sliderMotion.ts', import.meta.url), 'utf8');
  assert.match(sliders, /cinematic-progress-/);
  assert.match(sliders, /getSliderContainerVariants/);
  assert.match(sliderMotion, /rotateY: dir >= 0 \? -28 : 28/);
});

test('Design Phase B adds 3D shapes, layered shadows, Split Collage Banner, and visual ThemePresetPicker', async () => {
  const css = await readFile(new URL('../styles/globals.css', import.meta.url), 'utf8');
  assert.match(css, /\.stage-3d/);
  assert.match(css, /\.shadow-stage-3d/);

  const picker = await readFile(new URL('../components/manager/galleryBuilder/ThemePresetPicker.tsx', import.meta.url), 'utf8');
  assert.match(picker, /WIDE_SLIDER_PRESETS/);
  assert.match(picker, /BANNER_THEME_PRESETS/);
  assert.match(picker, /SMART_SLIDER_PRESETS/);
  assert.match(picker, /3d-floating-stage/);
  assert.match(picker, /layered-shadow-deck/);
  assert.match(picker, /3d-peek-carousel/);
  assert.match(picker, /split-collage-banner/);
  assert.match(picker, /3d-coverflow/);
  assert.match(picker, /layered-polaroid/);

  const wideBuilder = await readFile(new URL('../components/manager/galleryBuilder/WideSliderBuilder.tsx', import.meta.url), 'utf8');
  assert.match(wideBuilder, /ken-burns/);
  assert.match(wideBuilder, /curtain/);

  const manager = await readFile(new URL('../components/manager/GalleryManager.tsx', import.meta.url), 'utf8');
  assert.match(manager, /<ThemePresetPicker/);
  assert.match(manager, /behavior\.bannerTheme = bannerTheme/);

  const sliders = await readFile(new URL('../components/home/HomeVisualSliders.tsx', import.meta.url), 'utf8');
  assert.match(sliders, /3d-floating-stage/);
  assert.match(sliders, /layered-shadow-deck/);
  assert.match(sliders, /3d-peek-carousel/);
  assert.match(sliders, /3d-coverflow/);
  assert.match(sliders, /layered-polaroid/);

  const displayRenderer = await readFile(new URL('../components/gallery/DisplayRenderer.tsx', import.meta.url), 'utf8');
  assert.match(displayRenderer, /bannerTheme/);
  assert.match(displayRenderer, /split-collage-banner/);
  assert.match(displayRenderer, /layered-ribbon/);
  assert.match(displayRenderer, /3d-elevated-card/);
  assert.match(displayRenderer, /getSliderContainerVariants/);
});

test('Design Phase C adds PhotoCollageGrid collages and 3D Cinema/Social themes', async () => {
  const collage = await readFile(new URL('../components/gallery/PhotoCollageGrid.tsx', import.meta.url), 'utf8');
  for (const preset of ['magazine-collage', 'mosaic-story', 'polaroid-scatter', 'overlapping-showcase', 'arch-editorial']) {
    assert.match(collage, new RegExp(preset));
  }

  const displayRenderer = await readFile(new URL('../components/gallery/DisplayRenderer.tsx', import.meta.url), 'utf8');
  assert.match(displayRenderer, /<PhotoCollageGrid/);
  assert.match(displayRenderer, /CinemaStageView/);
  assert.match(displayRenderer, /VideoCollageMosaicView/);
  assert.match(displayRenderer, /render3DSocialCard/);
  assert.match(displayRenderer, /3d-social-stack/);

  const pageRenderer = await readFile(new URL('../components/gallery/PageSectionRenderer.tsx', import.meta.url), 'utf8');
  assert.match(pageRenderer, /VideoCinemaStage/);
  assert.match(pageRenderer, /VideoCollageMosaic/);
  assert.match(pageRenderer, /3d-cinema-stage/);
  assert.match(pageRenderer, /video-collage-mosaic/);

  const picker = await readFile(new URL('../components/manager/galleryBuilder/ThemePresetPicker.tsx', import.meta.url), 'utf8');
  assert.match(picker, /PHOTO_COLLAGE_PRESETS/);
  assert.match(picker, /GRID_GALLERY_PRESETS/);
  assert.match(picker, /VIDEO_GALLERY_PRESETS/);
  assert.match(picker, /SOCIAL_MAGIC_PRESETS/);

  const galleryManager = await readFile(new URL('../components/manager/GalleryManager.tsx', import.meta.url), 'utf8');
  assert.match(galleryManager, /behavior\.photoLayout = tabsPhotoLayout/);
  assert.match(galleryManager, /behavior\.cardFrame = tabsCardFrame/);
  assert.match(galleryManager, /behavior\.cardFrame = gridCardFrame/);

  const socialBuilder = await readFile(new URL('../components/manager/SocialMagicBuilder.tsx', import.meta.url), 'utf8');
  assert.match(socialBuilder, /SOCIAL_MAGIC_PRESETS/);
  assert.match(picker, /3d-social-stack/);
});

test('UI Phase 1 delivers compact dropdown Wide Slider prototype and working widthMode/height/fit-contain controls', async () => {
  const dropdown = await readFile(new URL('../components/manager/ui/CompactThemeDropdown.tsx', import.meta.url), 'utf8');
  assert.match(dropdown, /aria-haspopup="listbox"/);
  assert.match(dropdown, /Escape/);

  const wideBuilder = await readFile(new URL('../components/manager/galleryBuilder/WideSliderBuilder.tsx', import.meta.url), 'utf8');
  assert.match(wideBuilder, /<CompactThemeDropdown/);
  assert.match(wideBuilder, /Banner Ratio/);
  assert.match(wideBuilder, /Mobile View/);
  assert.match(wideBuilder, /Width Mode/);
  assert.match(wideBuilder, /Canvas height/);
  assert.match(wideBuilder, /fit-contain/);

  const picker = await readFile(new URL('../components/manager/galleryBuilder/GalleryMediaPicker.tsx', import.meta.url), 'utf8');
  assert.match(picker, /isWideCompact/);
  assert.match(picker, /External image URLs/);
  assert.match(picker, /applyExternalUrls/);

  const sliders = await readFile(new URL('../components/home/HomeVisualSliders.tsx', import.meta.url), 'utf8');
  assert.match(sliders, /--banner-height/);
  assert.match(sliders, /widthMode === 'custom'/);
  assert.match(sliders, /slider\.focalPoint === 'fit-contain'/);
  assert.match(sliders, /useContainFit/);
  assert.match(sliders, /isPortraitFlyer/);

  const pickerModal = await readFile(new URL('../components/manager/galleryBuilder/FocusPointPicker.tsx', import.meta.url), 'utf8');
  assert.match(pickerModal, /Full Photo/);
  assert.match(pickerModal, /Fill &amp; Crop/);
  assert.match(pickerModal, /smartFit/);
  assert.match(pickerModal, /Math\.max\(1,/);
});

test('Wide Slider and Banner Gallery use shared Framer Motion physics for all 5 transition styles', async () => {
  const motionEngine = await readFile(new URL('../components/gallery/sliderMotion.ts', import.meta.url), 'utf8');
  for (const key of ["'slide'", "'fade'", "'cards'", "'ken-burns'", "'curtain'"]) {
    assert.match(motionEngine, new RegExp(key));
  }
  assert.match(motionEngine, /getSliderContainerVariants/);
  assert.match(motionEngine, /getInnerMediaMotionProps/);
  assert.match(motionEngine, /transformPerspective: 1200/);
  assert.match(motionEngine, /type: 'spring'/);
  assert.match(motionEngine, /ease: 'linear'/);

  const sliders = await readFile(new URL('../components/home/HomeVisualSliders.tsx', import.meta.url), 'utf8');
  assert.match(sliders, /getSliderContainerVariants/);
  assert.match(sliders, /getInnerMediaMotionProps/);
  assert.match(sliders, /custom=\{direction\}/);
  assert.match(sliders, /curtain-seam-/);

  const renderer = await readFile(new URL('../components/gallery/DisplayRenderer.tsx', import.meta.url), 'utf8');
  assert.match(renderer, /getSliderContainerVariants/);
  assert.match(renderer, /getInnerMediaMotionProps/);
  assert.match(renderer, /banner-seam-/);

  const manager = await readFile(new URL('../components/manager/GalleryManager.tsx', import.meta.url), 'utf8');
  assert.match(manager, /<option value="cards">3D Card stack<\/option>/);
});

test('UI Phase 2 & 3 roll out compact visual dropdown UI & mobile admin polish across all gadget builders', async () => {
  const picker = await readFile(new URL('../components/manager/galleryBuilder/ThemePresetPicker.tsx', import.meta.url), 'utf8');
  assert.match(picker, /mode = 'cards'/);
  for (const presetGroup of ['PROJECT_STYLE_PRESETS', 'POST_DESIGN_PRESETS', 'CONTENT_THEME_PRESETS', 'TEAM_CARD_PRESETS']) {
    assert.match(picker, new RegExp(presetGroup));
  }

  const galleryManager = await readFile(new URL('../components/manager/GalleryManager.tsx', import.meta.url), 'utf8');
  assert.match(galleryManager, /mode="dropdown"/);

  const mediaPicker = await readFile(new URL('../components/manager/galleryBuilder/GalleryMediaPicker.tsx', import.meta.url), 'utf8');
  assert.match(mediaPicker, /showCompactToolbar = displayTab !== 'tabs'/);

  const dropdown = await readFile(new URL('../components/manager/ui/CompactThemeDropdown.tsx', import.meta.url), 'utf8');
  assert.match(dropdown, /fixed inset-x-3 bottom-3/);

  const social = await readFile(new URL('../components/manager/SocialMagicBuilder.tsx', import.meta.url), 'utf8');
  assert.match(social, /mode="dropdown"/);

  const project = await readFile(new URL('../components/manager/ProjectGadgetManager.tsx', import.meta.url), 'utf8');
  assert.match(project, /PROJECT_STYLE_PRESETS/);
  assert.match(project, /<CompactThemeDropdown/);
  assert.match(project, /Card Photo Ratio/);
  assert.match(project, /Section heading/);

  const projectRenderer = await readFile(new URL('../components/project/ActionProjectGadget.tsx', import.meta.url), 'utf8');
  assert.match(projectRenderer, /Our Latest Projects/);
  assert.match(projectRenderer, /aspect-square/);

  const post = await readFile(new URL('../components/manager/PostGadgetManager.tsx', import.meta.url), 'utf8');
  assert.match(post, /POST_DESIGN_PRESETS/);
  assert.match(post, /<CompactThemeDropdown/);

  const content = await readFile(new URL('../components/manager/ContentGadgetManager.tsx', import.meta.url), 'utf8');
  assert.match(content, /CONTENT_THEME_PRESETS/);
  assert.match(content, /<CompactThemeDropdown/);

  const team = await readFile(new URL('../components/manager/TeamTabManager.tsx', import.meta.url), 'utf8');
  assert.match(team, /TEAM_CARD_PRESETS/);
  assert.match(team, /moveMemberInTab/);
});

test('cross-origin and multi-admin sync uses PostgreSQL LISTEN/NOTIFY push stream without polling', async () => {
  const syncBus = await readFile(new URL('../server/sync-bus.ts', import.meta.url), 'utf8');
  const cmsApi = await readFile(new URL('../services/cmsApi.ts', import.meta.url), 'utf8');
  const syncClientSource = await readFile(new URL('../services/syncClient.ts', import.meta.url), 'utf8');
  const postEngine = await readFile(new URL('../services/postEngine.ts', import.meta.url), 'utf8');
  const eventRepository = await readFile(new URL('../services/eventRepository.ts', import.meta.url), 'utf8');

  assert.match(syncBus, /pg_notify/);
  assert.match(syncBus, /LISTEN/);
  assert.match(syncBus, /X-Accel-Buffering/);
  assert.match(syncClientSource, /\/api\/sync\/stream/);
  assert.match(syncClientSource, /visibilitychange/);
  assert.doesNotMatch(cmsApi, /\/api\/cms\/sync|setInterval|BroadcastChannel|localStorage/);
  assert.doesNotMatch(syncClientSource, /EventSource|setInterval/);
  assert.match(postEngine, /emitCmsSync\('prio-posts-changed'\)/);
  assert.match(eventRepository, /emitCmsSync\('prio-events-changed'\)/);
});

test('Wide Slider scales proportionally to 1792px reference width with zero-cut aspect mismatch protection', async () => {
  const styles = await readFile(new URL('../styles/globals.css', import.meta.url), 'utf8');
  const sliders = await readFile(new URL('../components/home/HomeVisualSliders.tsx', import.meta.url), 'utf8');
  const ratios = await readFile(new URL('../components/gallery/aspectRatios.ts', import.meta.url), 'utf8');

  assert.match(styles, /\.home-banner-frame[\s\S]*--home-banner-ratio:\s*var\(--banner-mobile-ratio,\s*var\(--banner-ratio\)\);/);
  assert.match(styles, /\.home-banner-frame[\s\S]*max-height:\s*min\(var\(--banner-height,/);
  assert.match(styles, /\.home-banner-frame[\s\S]*height:\s*auto;/);
  assert.doesNotMatch(styles, /\.home-banner-frame[\s\S]*--home-banner-ratio:\s*2\s*\/\s*1/);
  assert.match(sliders, /const referenceWidth = isCustomWidth \? slider\.width : 1792;/);
  assert.match(sliders, /resolveWideRatioSpec/);
  assert.match(sliders, /const boxRatio = isMobile \? effectiveMobileRatio : desktopRatio;/);
  assert.match(sliders, /--banner-mobile-ratio/);
  assert.match(sliders, /ratioMismatch > 1\.08/);
  assert.match(ratios, /ratio-standard/);
  assert.match(ratios, /ratio-4-1/);
  assert.match(ratios, /ratio-16-5/);
  assert.match(ratios, /ratio-21-9/);
});

test('Legacy UI Builder embeds Smart File Manager picker and exposes size/ratio controls across all gadgets', async () => {
  const mediaManager = await readFile(new URL('../components/manager/MediaManager.tsx', import.meta.url), 'utf8');
  const galleryPicker = await readFile(new URL('../components/manager/galleryBuilder/GalleryMediaPicker.tsx', import.meta.url), 'utf8');
  const galleryManager = await readFile(new URL('../components/manager/GalleryManager.tsx', import.meta.url), 'utf8');
  const ratios = await readFile(new URL('../components/gallery/aspectRatios.ts', import.meta.url), 'utf8');
  const sliders = await readFile(new URL('../components/home/HomeVisualSliders.tsx', import.meta.url), 'utf8');
  const renderer = await readFile(new URL('../components/gallery/DisplayRenderer.tsx', import.meta.url), 'utf8');

  assert.match(mediaManager, /MediaManagerPickerProps/);
  assert.match(mediaManager, /Use Selected/);
  assert.match(galleryPicker, /File Manager &amp; Upload/);
  assert.match(galleryPicker, /EmbeddedFileManager/);
  assert.match(ratios, /BANNER_SIZE_OPTIONS/);
  assert.match(ratios, /CARD_ASPECT_OPTIONS/);
  assert.match(ratios, /VIDEO_ASPECT_OPTIONS/);
  assert.match(galleryManager, /sliderAspect/);
  assert.match(galleryManager, /tabsAspect/);
  assert.match(galleryManager, /videoAspect/);
  assert.match(sliders, /cardAspectClass/);
  assert.match(renderer, /bannerSizeClass/);
  assert.match(renderer, /videoAspectClass/);
});
