import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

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

test('public routes and dashboard features are lazy and intent-preloadable', async () => {
  const app = await read('App.tsx'); const nav = await read('components/NavMenu.tsx'); const dashboard = await read('components/ManagerDashboard.tsx');
  assert.match(app, /const HomePage = lazy/); assert.match(app, /const preloadPage/); assert.match(nav, /onPointerEnter/);
  assert.match(dashboard, /React\.lazy\(\(\) => import\('\.\/manager\/MediaManager'/);
  assert.match(dashboard, /React\.lazy\(\(\) => import\('\.\/manager\/GalleryManager'/);
  assert.match(dashboard, /React\.lazy\(\(\) => import\('\.\/manager\/MembersManager'/);
  assert.match(dashboard, /React\.lazy\(\(\) => import\('\.\/manager\/InboxManager'/);
  assert.match(dashboard, /React\.lazy\(\(\) => import\('\.\/manager\/SettingsManager'/);
});

test('services do not auto-initialize at module import', async () => {
  const content = await read('services/contentService.ts'); const sections = await read('services/sectionService.ts');
  assert.doesNotMatch(content, /contentService\.initialize\(\)\.catch/); assert.doesNotMatch(sections, /sectionService\.initialize\(\)\.catch/);
  assert.match(content, /initializeCritical/);
});

test('dashboard initial read model is tab-scoped', async () => {
  const source = await read('components/ManagerDashboard.tsx');
  assert.match(source, /loadTabData\(activeTab\)/); assert.match(source, /if \(tab === 'overview'\)/); assert.match(source, /if \(tab !== 'cms'\) return/);
  assert.doesNotMatch(source, /admin-zayed-main|zayedulislam33@gmail\.com/);
});

test('SmartMedia provides responsive sources, intrinsic geometry, priority and viewport queue', async () => {
  const source = await read('components/ui/SmartMedia.tsx');
  for (const marker of ['<picture>', 'srcSet', 'sizes', 'width={width}', 'height={height}', 'fetchPriority', 'IntersectionObserver', 'MAX_CONCURRENT', 'onLoad', 'cancel(']) assert.match(source, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.doesNotMatch(source, /new Image\(\)|image\.decode/);
});

test('gallery media uses responsive variants and progressive visual budgets', async () => {
  const variants = await read('services/mediaVariants.ts');
  const repository = await read('services/galleryRepository.ts');
  const home = await read('components/home/HomeVisualSliders.tsx');
  const renderer = await read('components/gallery/DisplayRenderer.tsx');
  for (const marker of ['thumbnail: 320', 'card: 640', 'display: 1280', 'displayMediaUrls']) assert.match(variants, new RegExp(marker));
  assert.match(home, /HOME_PHOTO_LIMIT = 24/);
  assert.match(renderer, /const initialItemBudget = Math\.min\(maxItems, 12\)/);
  for (const source of [repository, home, renderer]) assert.doesNotMatch(source, /w800|w1200/);
});

test('communication updates use commit-driven push sync without polling intervals or browser-local storage', async () => {
  const app = await read('App.tsx');
  const userDashboard = await read('components/UserDashboard.tsx');
  const communication = await read('services/communicationService.ts');
  const syncClientSource = await read('services/syncClient.ts');
  const inbox = await read('components/manager/InboxManagerApi.tsx');
  assert.doesNotMatch(app, /requestIdleCallback\(preload/);
  assert.match(app, /onDashboardIntent/);
  assert.match(userDashboard, /if \(activeTab !== 'support'\) return/);
  assert.match(userDashboard, /communicationService\.subscribeToTicket\(selectedTicket\.id/);
  assert.match(userDashboard, /communicationService\.subscribeToMessages\(selectedChatUser\.id/);
  assert.match(inbox, /if \(!selected\) return/);
  assert.match(inbox, /communicationService\.subscribeToTicket\(selected\.id/);
  assert.match(communication, /document\.visibilityState !== 'visible'/);
  assert.match(communication, /subscribeByPush/);
  assert.match(syncClientSource, /\/api\/sync\/stream/);
  assert.doesNotMatch(syncClientSource, /setInterval|EventSource/);
  assert.doesNotMatch(communication, /setInterval|localStorage|sessionStorage|subscribeToCalls|initiateCall|endCall/);
});

test('runtime performance probe is cache-independent and records core metrics', async () => {
  const source = await read('services/performanceMonitor.ts');
  assert.match(source, /largest-contentful-paint/); assert.match(source, /layout-shift/); assert.match(source, /auth-ready|marks/);
  assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|serviceWorker/);
});

test('public content starts without previously cached records', async () => {
  for (const file of ['services/contentService.ts', 'components/HomePage.tsx', 'components/PageBuilderPrelude.tsx', 'components/home/HomeVisualSliders.tsx']) {
    assert.doesNotMatch(await read(file), /localStorage\.getItem/);
  }
});

test('header identity and announcement are configurable in the editor and rendered on the public page', async () => {
  const content = await read('services/contentService.ts');
  const layout = await read('components/Layout.tsx');
  const config = await read('components/manager/ConfigManager.tsx');
  const manager = await read('components/manager/ContentManager.tsx');

  for (const field of ['siteName', 'siteTagline', 'announcementEnabled', 'announcementText']) {
    assert.match(content, new RegExp(field));
    assert.match(config, new RegExp(field));
  }
  assert.match(content, /siteTagline: 'Arts, Culture and Humanity'/);
  assert.match(layout, /headerFooter\.announcementEnabled/);
  assert.match(layout, /headerFooter\.announcementText/);
  assert.match(layout, /headerFooter\.siteName/);
  assert.match(layout, /headerFooter\.siteTagline/);
  assert.match(manager, /await contentService\.updateHeaderFooter\(hfData\)/);
});

test('project gadgets expose independent card and destination layouts', async () => {
  const domain = await read('domain/projectGadgets.ts');
  const service = await read('services/projectGadgetService.ts');
  const manager = await read('components/manager/ProjectGadgetManager.tsx');
  const projectsManager = await read('components/manager/ProjectsManager.tsx');
  const builder = await readGalleryManager();
  const renderer = await read('components/project/ActionProjectGadget.tsx');
  const detailRenderer = await read('components/project/ProjectDetailPanel.tsx');
  const home = await read('components/HomePage.tsx');
  const catalog = await read('services/homeGadgetCatalog.ts');
  const pageManager = await readPageSectionManager();
  const sections = await read('services/pageSectionService.ts');
  const medical = await read('components/MedicalSupportPage.tsx');

  assert.match(domain, /ProjectGadgetColumns = 3 \| 4 \| 5 \| 6/);
  assert.match(domain, /ProjectDetailColumns = 1 \| 2 \| 3 \| 4/);
  assert.match(domain, /configured: source\.configured === true/);
  assert.match(domain, /height: Math\.max\(0, Math\.min\(640/);
  assert.match(domain, /imageUrls: string\[\]/);
  assert.match(domain, /projectName:/);
  assert.match(domain, /buttonLabel:/);
  assert.match(domain, /buttonLink:/);
  assert.match(service, /storageMode: 'postgresql'/);
  assert.match(service, /getCardByDestination/);
  assert.match(projectsManager, /Project Visualizer/);
  assert.doesNotMatch(builder, />Project Gadget/);
  assert.match(manager, /<Plus size=\{12\}\/>New</);
  assert.match(manager, />Action Project</);
  assert.match(manager, /<details/);
  assert.match(manager, /3 columns/);
  assert.match(manager, /6 columns/);
  assert.match(manager, /Destination page layout/);
  assert.match(manager, /configured: true/);
  assert.match(manager, /type="range" min="0" max="640"/);
  assert.match(manager, /gridTemplateColumns: `repeat\(\$\{card\.detail\.columns\}, minmax\(150px, 1fr\)\)`/);
  assert.match(manager, /className="w-24 accent-orange-600"/);
  assert.match(manager, /xl:grid-cols-\[\.9fr_1\.15fr_\.65fr_\.8fr_1\.35fr_auto\]/);
  assert.doesNotMatch(manager, /min-w-\[220px\] flex-1/);
  assert.match(manager, />Pictures</);
  assert.match(manager, /<MediaPicker kind="photo"/);
  assert.match(renderer, /card\.imageUrl &&/);
  assert.match(renderer, /card\.buttonLabel/);
  assert.match(detailRenderer, /gridTemplateColumns: `repeat\(\$\{detail\.columns\}/);
  assert.match(detailRenderer, /<SandboxedSectionCode html=\{item\.html\}/);
  assert.match(detailRenderer, /Previous image/);
  assert.match(detailRenderer, /images\.length <= 6/);
  assert.match(home, /HomeActionProject/);
  assert.doesNotMatch(home, /QuickActionsStrip/);
  assert.match(catalog, /id: 'action-project'/);
  assert.match(pageManager, /gadget\.id === 'action-project'/);
  assert.match(medical, /benefits: Array\.isArray\(section\?\.project\?\.benefits\)/);
  assert.match(medical, /getCardByDestination\(Page\.MEDICAL_SUPPORT\)/);
  assert.match(medical, /<ProjectDetailPanel card=\{linkedProjectCard\}/);
  assert.match(medical, /hasDestinationPanel && linkedProjectCard && \(\s*<section data-project-destination-section/);
  assert.doesNotMatch(medical, /This discount card is not insurance/);
  assert.doesNotMatch(medical, /Program details/);
});

test('homepage active tree excludes retired legacy implementations', async () => {
  const home = await read('components/HomePage.tsx');
  const visualSliders = await read('components/home/HomeVisualSliders.tsx');
  const contentSections = await read('components/home/HomeContentSections.tsx');
  const activeHomeSource = `${home}\n${visualSliders}\n${contentSections}`;

  for (const retiredComponent of [
    'HomeHero',
    'HomeBannerSlider',
    'HomeEvents',
    'HomeCTA',
    'HomeTabGallery',
    'HomePagePrototype',
  ]) {
    assert.doesNotMatch(activeHomeSource, new RegExp(`(?:export\\s+)?const\\s+${retiredComponent}\\b`));
  }
});

test('homepage visual media is activated near the viewport and autoplay pauses responsibly', async () => {
  const app = await read('App.tsx');
  const home = await read('components/HomePage.tsx');
  const sectionService = await read('services/sectionService.ts');
  const sectionManager = await readPageSectionManager();
  const runtime = await read('components/gallery/DisplayRuntime.tsx');
  const displayRenderer = await read('components/gallery/DisplayRenderer.tsx');
  const pageSectionRenderer = await read('components/gallery/PageSectionRenderer.tsx');
  assert.match(app, /const loadHomePage = \(\) => import\('\.\/components\/HomePage'\)/);
  assert.match(app, /lazy\(\(\) => loadHomePage\(\)/);
  for (const marker of ['DeferredDisplay', 'HomeSmartGallery', 'HomeBannerGallery', 'HomeSocialMagic', 'HomePhotoGalleryTabs', 'HomeGalleryGrid', 'HomeVideoGallery']) assert.match(home, new RegExp(marker));
  for (const sectionId of ['home-hero', 'home-sponsor', 'home-quick-actions', 'home-smart-gallery', 'home-banner-gallery', 'home-team-gallery', 'home-social-magic', 'home-photo-gallery', 'home-gallery-grid', 'home-facebook', 'home-youtube-gallery']) {
    assert.match(sectionService, new RegExp(sectionId));
  }
  assert.match(home, /renderedSections\.map\(section/);
  assert.match(home, /<SectionRenderer key=\{section\.id\} section=\{section\}>/);
  assert.doesNotMatch(home, /StatsRow|HomePillars|home-core-programs/);
  assert.doesNotMatch(sectionManager, /HOME_EMBEDDED_SECTIONS|inside HomePillars/);
  assert.match(sectionManager, /updateDraft\(\{ visible: !draft\.visible \}\)/);
  assert.match(sectionManager, /handleCommitPageSection/);
  assert.match(sectionManager, /reorderPageBuilderSections\(activePageId/);
  for (const marker of ['loadStrategy', 'IntersectionObserver', "rootMargin: VIEWPORT_PRELOAD_MARGIN", 'Load gallery', 'visibilitychange', 'isDisplayAutoplayEnabled']) assert.match(runtime, new RegExp(marker));
  for (const marker of ['activeAutoplayElement', "pointerenter", "focusin", 'participant.hovered', 'participant.focused']) assert.match(runtime, new RegExp(marker));
  assert.match(displayRenderer, /useDisplayAutoplay/);
  assert.match(displayRenderer, /loading=\{i === 0 \? 'eager' : 'lazy'\}/);
  assert.match(displayRenderer, /setVisibleCount\(count => Math\.min\(count \+ 12/);
  assert.match(pageSectionRenderer, /useAutoplayPermission/);
});

test('homepage sections use explicit zero-default responsive layout controls', async () => {
  const sectionService = await read('services/sectionService.ts');
  const renderer = await read('components/SectionRenderer.tsx');
  const manager = await readPageSectionManager();
  const catalog = await read('services/homeGadgetCatalog.ts');
  const home = await read('components/HomePage.tsx');
  const teamTabs = await read('components/manager/TeamTabManager.tsx');
  const galleryManager = await readGalleryManager();
  const socialMagicBuilder = await read('components/manager/SocialMagicBuilder.tsx');
  const sandboxedCode = await read('components/SandboxedSectionCode.tsx');
  const pageBuilderPrelude = await read('components/PageBuilderPrelude.tsx');
  const app = await read('App.tsx');
  const styles = await read('styles/globals.css');

  for (const zeroDefault of ['paddingX: 0', 'paddingTop: 0', 'paddingBottom: 0', 'gapAfter: 0']) {
    assert.match(sectionService, new RegExp(zeroDefault));
  }
  assert.match(sectionService, /gutterX: 32/);
  assert.match(sectionService, /mode: 'gadget-full-width'/);
  assert.match(sectionService, /layout: normalizeSectionLayout/);
  assert.match(renderer, /data-layout-mode=\{layout\.mode\}/);
  assert.match(renderer, /marginBottom: 0/);
  assert.match(renderer, /gadgetOwnsWidth \? 0 : layout\.gutterX \+ layout\.paddingX/);
  assert.match(manager, /Section frame/);
  assert.match(manager, /Gadget full width/);
  assert.doesNotMatch(manager, /\['gapAfter', 'Gap'/);
  assert.match(manager, /\['paddingX', 'Pad X'/);
  assert.match(manager, /\['gutterX', 'Gutter'/);
  assert.match(manager, /PageGadgetCard/);
  assert.match(manager, /CompactNumberControl/);
  assert.match(manager, /transition-\[grid-template-rows,opacity\]/);
  assert.match(manager, /handleCommitPageSection/);
  assert.match(manager, /builderDraft: true/);
  assert.match(manager, /builderDraft: false/);
  assert.match(manager, /saving \? 'Saving' : slot\.builderDraft \? 'Save' : 'Update'/);
  assert.match(manager, /visible: false/);
  assert.match(manager, /await sectionService\.updateSectionAndWait/);
  assert.match(manager, /if \(dirty \|\| saving\) return/);
  assert.match(manager, /\[slotSignature, dirty, saving\]/);
  assert.match(manager, /AfterSectionControl/);
  assert.match(manager, /Add sub-section/);
  assert.match(manager, /<option value="space">Space<\/option>/);
  assert.match(manager, /<option value="divider">Divider<\/option>/);
  assert.match(manager, /<option value="code">Code<\/option>/);
  assert.match(manager, /aria-label="Space in pixels"/);
  assert.match(manager, /aria-label="Code columns"/);
  assert.match(manager, /<option value="4">4 columns<\/option>/);
  assert.match(manager, /Column \{activeCodeColumn \+ 1\} · HTML\/CSS\/JS/);
  assert.match(manager, />\s*View\s*</);
  assert.match(manager, /Draft preview column/);
  assert.match(manager, /<SandboxedSectionCode/);
  assert.match(manager, /setDraftPreview\(\{/);
  assert.match(manager, /CSS\{activeColumn\?\.customCss \? ' •' : ''\}/);
  assert.match(manager, />\s*Clear\s*</);
  assert.match(manager, />\s*Apply\s*</);
  assert.match(manager, /enabled: hasCode/);
  assert.match(renderer, /if \(!separator\.enabled \|\| !hasContent\) return null/);
  assert.match(renderer, /separator\.codeColumns\.some/);
  assert.match(renderer, /repeat\(\$\{separator\.columns\}, minmax\(0, 1fr\)\)/);
  assert.match(renderer, /separator\.codeColumns\.map/);
  assert.match(manager, /className="mt-1 grid grid-cols-1 gap-1 lg:grid-cols-2"/);
  assert.match(manager, /className="h-36 w-full resize-y/);
  assert.doesNotMatch(manager, /min-h-56/);
  assert.match(manager, /handleAddPageSection/);
  assert.match(manager, /handleAddPageSubSection/);
  assert.match(manager, /handleAddPageSection\(item\.id\)/);
  assert.match(manager, />\s*Add section\s*</);
  assert.match(manager, /Blank page · add the first section/);
  assert.match(manager, /title: `Section \$\{sectionNumber\}`/);
  assert.match(manager, /sectionCode: `\$\{pageToken\.toUpperCase\(\)\}-SECTION-\$\{token\}`/);
  assert.match(manager, /item\.subSections\.map/);
  assert.match(pageBuilderPrelude, /sectionService\.getPageBuilderSections\(page\)/);
  assert.match(pageBuilderPrelude, /data-page-builder-prelude=\{page\}/);
  assert.match(pageBuilderPrelude, /<SectionRenderer key=\{section\.id\} section=\{section\}>/);
  assert.match(pageBuilderPrelude, /<PageBuilderGadget section=\{section\} displays=\{displays\}/);
  assert.match(app, /<PageBuilderPrelude page=\{currentPage\} \/>[\s\S]*\{renderPage\(\)\}/);
  assert.match(manager, /aria-label="Page category"/);
  assert.match(manager, /aria-label="Page"/);
  assert.match(manager, /id: 'visual'/);
  assert.match(manager, /label: 'Visual Pages'/);
  assert.match(manager, /id: 'collections'/);
  assert.match(manager, /label: 'Collection & Portal'/);
  assert.match(manager, /id: 'actions'/);
  assert.match(manager, /label: 'Action & Forms'/);
  assert.match(manager, /id: 'filtered'/);
  assert.match(manager, /label: 'Filtered Sub-Views'/);
  assert.match(manager, /PAGE_ROLE_HINTS/);
  assert.match(manager, /Section device visibility/);
  assert.match(manager, /PAGE_KIND_LABELS/);
  assert.match(manager, /ml-auto flex h-7/);
  assert.doesNotMatch(manager, /hidden truncate text-\[9px\].*PAGE_LABELS\[filterPage\]/);
  assert.match(manager, /PAGE_VALUE_TO_PAGE/);
  assert.match(manager, /builderManaged: true/);
  assert.doesNotMatch(manager, /All Pages/);
  assert.doesNotMatch(manager, /Section slots with collapsible element controls/);
  assert.match(manager, /subscribeDisplays/);
  assert.match(manager, /Saved \$\{draft\.gadgetTitle\}/);
  assert.match(manager, /updateDraft\(\{ gadgetInstanceId: event\.currentTarget\.value \|\| undefined \}\)/);
  assert.match(manager, /Needs team tabs/);
  assert.match(manager, /No instance/);
  assert.match(sectionService, /gadgetId: gadget\?\.id/);
  assert.match(sectionService, /separator: normalizeSectionSeparator/);
  assert.match(sectionService, /separator\?\.kind === 'code'/);
  assert.match(sectionService, /html\.slice\(0, 50_000\)/);
  assert.match(sectionService, /customCss\.slice\(0, 20_000\)/);
  assert.match(renderer, /data-section-separator-for=\{section\.id\}/);
  assert.match(renderer, /data-separator-kind=\{separator\.kind\}/);
  assert.match(renderer, /<SandboxedSectionCode/);
  assert.match(renderer, /html=\{column\.html\}/);
  assert.match(renderer, /customCss=\{column\.customCss\}/);
  assert.match(sandboxedCode, /sandbox="allow-scripts"/);
  assert.doesNotMatch(sandboxedCode, /allow-same-origin/);
  assert.match(sandboxedCode, /srcDoc=\{srcDoc\}/);
  assert.match(sandboxedCode, /buildSandboxDocument/);
  assert.match(sandboxedCode, /looksLikeDocument/);
  assert.match(sandboxedCode, /event\.source !== iframeRef\.current\?\.contentWindow/);
  assert.match(sandboxedCode, /Math\.min\(MAX_HEIGHT, Math\.max\(MIN_HEIGHT, next\)\)/);
  for (const componentName of [
    'HomeHero',
    'SponsorMarquee',
    'HomeActionProject',
    'HomeSmartGallery',
    'HomeBannerGallery',
    'HomeTeamGallery',
    'HomeSocialMagic',
    'HomePhotoGalleryTabs',
    'HomeGalleryGrid',
    'HomeFacebook',
    'HomeVideoGallery',
    'HomePostGrid',
  ]) {
    assert.match(catalog, new RegExp(`componentName: '${componentName}'`));
    assert.match(home, new RegExp(`case '${componentName}'`));
  }
  const gadgetPrefixes = [...catalog.matchAll(/codePrefix: '([^']+)'/g)].map(match => match[1]);
  assert.deepEqual(gadgetPrefixes, ['W-SLIDER', 'S-SLIDER', 'B-GALLERY', 'T-GALLERY', 'G-GALLERY', 'V-PLAYLIST', 'S-MAGIC', 'P-GRID', 'P-ACTION', 'T-CONTENT', 'P-BANNER', 'TEAM-TABS', 'SPONSOR', 'FACEBOOK', 'E-GALLERY']);
  assert.match(catalog, /HomeGadgetCategory = 'Main Gadgets' \| 'Smart Sections'/);
  assert.match(manager, /Built-in gadget/);
  for (const sourceKey of [
    'gallery_displays(kind=wide_slider)',
    'gallery_displays(kind=slider)',
    'gallery_displays(kind=banner)',
    'gallery_displays(kind=social_magic)',
    'gallery_displays(kind=tabs)',
    'gallery_displays(kind=grid)',
    'gallery_displays(kind=video_gallery)',
    'teamTabGroups',
    'postGadgetEngine',
    'projectGadgetService',
  ]) {
    assert.match(catalog, new RegExp(sourceKey.replace(/[()|]/g, '\\$&')));
  }
  assert.match(teamTabs, /TEAM-TABS/);
  assert.match(galleryManager, /getHomeGadgetPlacementLabel/);
  assert.match(socialMagicBuilder, /getHomeGadgetPlacementLabel/);
  const frames = await read('services/pageFrames.ts');
  assert.match(home, /pageFrames\(sections, homepageDisplays/);
  assert.match(frames, /item\.id === section\.gadgetInstanceId/);
  assert.match(frames, /item\.placement === gadget\.placement/);
  assert.match(frames, /item\.kind === gadget\.displayKind/);
  assert.match(styles, /@media \(min-width: 1024px\)/);
  assert.match(styles, /width: var\(--section-width-percent, 100%\)/);
});

test('team movement is explicit opt-in and page presentation avoids automatic motion work', async () => {
  const content = await read('services/contentService.ts');
  const manager = await read('components/manager/TeamTabManager.tsx');
  const home = await read('components/home/HomeContentSections.tsx');
  const teams = await read('components/TeamsPage.tsx');
  const runtime = await read('components/gallery/DisplayRuntime.tsx');
  const sections = await read('components/SectionRenderer.tsx');
  const layout = await read('components/Layout.tsx');
  const styles = await read('styles/globals.css');

  assert.match(content, /normalizeTeamTabsAutoplaySpeed/);
  assert.doesNotMatch(content, /teamTabsAutoplayCache = data\.teamTabsAutoplay \?\?/);
  assert.match(manager, /automatic team-tab movement \(off by default\)/);
  for (const source of [home, teams]) {
    assert.match(source, /useAutoplayPermission/);
    assert.match(source, /autoplayConfig\?\.autoplay === true/);
    assert.doesNotMatch(source, /AnimatePresence mode="popLayout"/);
  }
  assert.match(runtime, /prefers-reduced-motion/);
  assert.doesNotMatch(sections, /whileInView|motion\.section/);
  assert.match(layout, /window\.scrollTo\(0, 0\)/);
  assert.match(styles, /scroll-behavior:\s*auto/);
  assert.doesNotMatch(styles, /scroll-behavior:\s*smooth/);
});
