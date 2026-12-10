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

test('active admin gallery routes open dedicated album managers', async () => {
  const source = await read('components/ManagerDashboard.tsx');
  assert.match(source, /case 'photo-gallery': return <AlbumManager key="photo" type="photo"/);
  assert.match(source, /case 'video-gallery': return <AlbumManager key="video" type="video"/);
});

test('album management and UI composition have separate dashboard ownership', async () => {
  const dashboard = await read('components/ManagerDashboard.tsx');
  const manager = await readGalleryManager();
  assert.match(dashboard, /Legacy UI Builder/);
  assert.match(dashboard, /<GalleryManager notify=/);
  assert.match(dashboard, /<AlbumManager key=/);
  assert.doesNotMatch(manager, /Add to Album|Approved external URL/);
  assert.doesNotMatch(manager, /setMode/);
  assert.match(manager, /Component Builder/);
  assert.match(manager, /Placement & Render Settings/);
  assert.match(manager, /SocialMagicBuilder/);
  assert.doesNotMatch(manager, /EventGalleryBuilder/);
  assert.match(dashboard, /case 'events': return <EventManager/);
  assert.match(manager, /Placement & Render Map/);
  assert.doesNotMatch(manager, /md:w-64 flex-shrink-0/);
});

test('event editor links existing albums and reuses the file library for covers', async () => {
  const manager = await read('components/manager/EventManager.tsx');
  const server = await read('server/local-events.ts');
  assert.match(manager, /<AlbumPicker/);
  assert.match(manager, /<MediaPicker kind="photo"/);
  assert.match(server, /tx\.album\.updateMany/);
  assert.match(server, /linked\.count !== albumIds\.length/);
});

test('public navigation shares live menus and renders real category destinations', async () => {
  const app = await read('App.tsx');
  const sidebar = await read('components/Sidebar.tsx');
  const events = await read('components/EventsPage.tsx');
  const gallery = await read('components/GalleryPage.tsx');
  const teams = await read('components/TeamsPage.tsx');
  const about = await read('components/AboutPage.tsx');
  assert.doesNotMatch(app, /PlaceholderPage/);
  assert.match(sidebar, /activeHeaderMenu/);
  assert.match(sidebar, /useSiteData/);
  assert.match(events, /<PublishedAlbumItems/);
  assert.match(events, /eventRepository\.list\(\{ mode: targetMode, year/);
  assert.match(gallery, /NormalizedGallery/);
  assert.match(teams, /initialCategory/);
  assert.match(about, /variant/);
});

test('team member CMS has professional modal editing, option libraries, media picking and bulk IO', async () => {
  const manager = await read('components/manager/ContentManager.tsx');
  const service = await read('services/contentService.ts');
  const publicProfile = await read('components/PageContent.tsx');
  for (const marker of ['Edit Team Member', 'SelectWithCreate', 'Pick Photo from Smart File Manager', 'Export CSV', 'Import CSV/Excel']) assert.match(manager, new RegExp(marker, 'i'));
  for (const marker of ['getTeamRoles', 'getTeamCategories', 'addTeamRole', 'addTeamCategory', 'replaceTeamMembers']) assert.match(service, new RegExp(marker));
  for (const marker of ['member.experience', 'member.expertise', 'member.education', 'member.achievement']) assert.match(publicProfile, new RegExp(marker.replace('.', '\\.')));
});

test('album manager selects local files and supports ordering, captions and covers', async () => {
  const source = await read('components/manager/AlbumManager.tsx');
  for (const marker of ['MediaPicker', 'addItem', 'moveItem', 'caption', 'coverFileId', 'Unpublish']) assert.match(source, new RegExp(marker));
  assert.doesNotMatch(source, /externalUrl|uploadFile/);
});

test('display composer supports all kinds and reference health repair', async () => {
  const source = await readGalleryManager();
  const placements = await read('services/homeGadgetCatalog.ts');
  const renderer = await read('components/gallery/DisplayRenderer.tsx');
  for (const kind of ['slider', 'banner', 'tabs', 'grid', 'wide_slider', 'video_gallery', 'social_magic']) assert.match(`${source}`, new RegExp(kind));
  for (const placement of ['home_hero', 'home_showcase', 'home_banner', 'home_tabs', 'home_grid', 'home_video_gallery', 'home_social_magic']) assert.match(placements, new RegExp(placement));
  assert.match(source, /validateDisplayReferences/);
  assert.match(source, /missingAlbumIds/);
  assert.match(source, /missingFileIds/);
  assert.match(source, /Direct Media Tab Label/);
  assert.match(renderer, /directSourceLabel/);
});

test('tab gallery builder keeps ordered tab names and per-tab media assignments', async () => {
  const manager = await readGalleryManager();
  for (const marker of ['tabSources', 'selectedTabId', 'toggleFileForSelectedTab', 'moveTab', 'New tab name', 'Edit tab name']) assert.match(manager, new RegExp(marker));
  assert.match(manager, /behavior\.tabSources/);
  assert.match(manager, /const tab: TabSourceDraft = \{ id: id\('tab'\), label: newTabName\.trim\(\), fileIds: \[\] \}/);
  assert.match(manager, /display\.behavior\?\.resolvedSources/);
  assert.doesNotMatch(manager, /mediaService\.addFolder\(newTabName/);
  assert.doesNotMatch(manager, /handleUploadToTab|addExistingFolderTab|Tab Gallery Builder/);
  assert.doesNotMatch(manager, />Selected tab</);
  assert.doesNotMatch(manager, /setSelectedTabId\(migratedTabs\[0\]/);
  assert.doesNotMatch(manager, /if \(workspace === 'albums'\) tasks\.push\(loadFiles\(\)\)/);
  assert.match(manager, /enabled: showDisplayForm && selectedIds.length > 0/);
  assert.match(manager, /setEditingDisplayId\(savedDisplayId\)/);
  assert.match(manager, /You can continue editing/);
});

test('dashboard and UI builder use compact hierarchical workspaces', async () => {
  const dashboard = await read('components/ManagerDashboard.tsx');
  const manager = await readGalleryManager();
  const styles = await read('styles/globals.css');
  assert.match(dashboard, /dashboard-compact/);
  assert.match(dashboard, /dashboard-workspace p-2\.5 lg:p-3/);
  assert.match(dashboard, /lg:ml-60/);
  const layout = await read('components/Layout.tsx');
  assert.match(layout, /BOTTOM BAR \(Sticky Menu\) — public navigation only; hidden inside the dashboard/);
  assert.match(layout, /!isDashboard && isMobileMenuOpen/);
  assert.doesNotMatch(dashboard, /activeTab === 'ui-builder' \?/);
  assert.match(manager, /rootFolders/);
  assert.match(styles, /Dashboard-only density system/);
  assert.match(styles, /\.dashboard-workspace \.space-y-8/);
  assert.match(styles, /\.dashboard-workspace \.input/);
  assert.match(manager, /branchFolderOptions/);
  assert.match(manager, />All media /);
  assert.match(manager, />Subfolder</);
  assert.match(manager, /sticky top-\[5\.75rem\]/);
  assert.match(manager, />Title<\/span>/);
  assert.match(manager, /showSelectedTabMedia/);
  assert.match(manager, /selectedPreviewLimit/);
  assert.match(manager, /mediaVisibleLimit/);
  assert.match(manager, /useState\(30\)/);
  assert.match(manager, /Load 10 more/);
  assert.match(manager, /Showing \{Math\.min/);
  assert.match(manager, /folderStats/);
  assert.match(manager, /selectedDisplayFiles/);
  assert.match(manager, /Component saved\. You can continue editing/);
  assert.match(manager, /mediaService\.getFilesByIds\(selectedIds\)/);
  assert.match(manager, /Focus saved — edit focus/);
  assert.doesNotMatch(manager, /Choose a tab above to load and manage its photos/);
  assert.doesNotMatch(manager, /Select photos from the media grid below/);
  assert.match(manager, /Crop and focus/);
  assert.match(manager, /'banner', 'tabs'/);
  assert.match(manager, /<details className="mb-2/);
  assert.doesNotMatch(manager, /max-h-\[58vh\] overflow-y-auto/);
  assert.doesNotMatch(manager, /Selected Direct Files/);
  assert.doesNotMatch(manager, /All Media Manager folders/);
  assert.doesNotMatch(manager, /Save Component/);
  assert.doesNotMatch(manager, /Smart UI & Section Builder CMS/);
});

test('featured highlight video links are authored in the display builder and control the homepage player playlist', async () => {
  const manager = await readGalleryManager();
  const renderer = await read('components/gallery/PageSectionRenderer.tsx');
  const home = await read('components/HomePage.tsx');
  assert.match(manager, /Main Video Gallery Links/);
  assert.match(manager, /Featured Highlight Video Links/);
  assert.match(manager, /behavior\.externalUrls = mainVideoUrls/);
  assert.match(manager, /behavior\.featuredVideoUrls/);
  assert.match(renderer, /Featured highlight playlist/);
  assert.match(renderer, /featuredVideos\.map/);
  assert.match(renderer, /meta\?\.thumbnailUrl/);
  assert.match(renderer, /meta\?\.authorName/);
  assert.match(renderer, /featuredPageSize = 3/);
  assert.match(renderer, /visibleFeaturedVideos/);
  assert.match(renderer, /Previous featured videos/);
  assert.match(renderer, /Next featured videos/);
  assert.match(renderer, /handleFeaturedWheel/);
  assert.match(renderer, /aspect-video w-full flex-shrink-0 bg-black sm:w-\[65%\]/);
  assert.match(renderer, /sm:absolute sm:inset-y-0 sm:right-0 sm:w-\[35%\]/);
  assert.match(home, /displayForSection/);
  assert.match(home, /videoSectionFor/);
  assert.match(home, /gadgetInstanceId/);
  assert.doesNotMatch(home, /featuredVideoUrls\)[\s\S]{0,180}externalUrls/);
  assert.match(home, /PageSectionRenderer section={selectedVideoSection}/);
});

test('public gallery resolves normalized album items and media records', async () => {
  const service = await read('services/publicGalleryService.ts');
  const page = await read('components/GalleryPage.tsx');
  assert.match(service, /public: 1/);
  assert.match(service, /displayMediaUrls\(file\)/);
  assert.doesNotMatch(page, /galleryService|MediaLibraryAlbum|photos\[\]|videos\[\]|media_library_data/);
});

test('public album browsing is cursor-paged and never loads the complete gallery at once', async () => {
  const service = await read('services/publicGalleryService.ts');
  const page = await read('components/GalleryPage.tsx');
  assert.match(service, /listAlbumPage\(type: AlbumMediaType, pageSize = 12, cursor\?/);
  assert.match(service, /limit: pageSize, cursor, public: 1/);
  assert.match(page, /listAlbumPage\(type, 12/);
  assert.match(page, /Load more albums/);
  assert.match(page, /albumCursor/);
});

test('active home display slots render normalized display compositions', async () => {
  const source = await read('components/HomePage.tsx');
  const catalog = await read('services/homeGadgetCatalog.ts');
  for (const kind of ['wide_slider', 'slider', 'banner', 'tabs', 'grid', 'social_magic']) {
    assert.match(catalog, new RegExp(`displayKind: '${kind}'`));
  }
  const frames = await read('services/pageFrames.ts');
  assert.match(source, /pageFrames\(sections, homepageDisplays/);
  assert.match(frames, /item\.id === section\.gadgetInstanceId/);
  assert.match(frames, /item\.placement === gadget\.placement/);
  assert.match(frames, /item\.kind === gadget\.displayKind/);
  assert.match(source, /<HomeWideSlider display=/);
  assert.match(source, /<HomeSmartSlider display=/);
  assert.match(source, /<GalleryDisplayRenderer kind="banner" display=/);
  assert.match(source, /<GalleryDisplayRenderer kind="social_magic" display=/);
});

test('display editor offers publish and draft actions', async () => {
  const manager = await readGalleryManager();
  assert.match(manager, /Publish now/);
  assert.match(manager, /Copy as draft/);
});

test('all five display systems expose modern configurable render contracts', async () => {
  const manager = await readGalleryManager();
  const renderer = await read('components/gallery/DisplayRenderer.tsx');
  for (const marker of ['Banner format', 'Autoplay speed', 'Tab style', 'Grid columns', 'Image shape', 'Maximum items', 'sourceLabels']) assert.match(manager, new RegExp(marker));
  for (const marker of ['Featured gallery', 'Previous slide', 'Modern pills', 'Minimal underline', 'hover:scale-110']) assert.match(`${manager}\n${renderer}`, new RegExp(marker));
});

test('visual builders persist and restore shared smart loading and autoplay controls', async () => {
  const domain = await read('domain/media.ts');
  const manager = await readGalleryManager();
  const social = await read('components/manager/SocialMagicBuilder.tsx');
  const sections = await readPageSectionManager();
  for (const marker of ["DisplayLoadStrategy = 'eager' | 'viewport' | 'interaction'", 'loadStrategy?: DisplayLoadStrategy', 'autoplay?: boolean']) assert.match(domain, new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  for (const marker of ['displayLoadStrategy', 'displayAutoplay', 'loadStrategy: displayLoadStrategy', 'autoplay: displayAutoplay', 'Smart loading & autoplay']) assert.match(manager, new RegExp(marker));
  for (const marker of ['setLoadStrategy', 'setAutoplay', 'behavior: { style, pcCols, mobCols, maxItems, autoSlide, autoplay, loadStrategy', 'Smart Loading']) assert.match(social, new RegExp(marker));
  for (const marker of ['loadStrategy: \'viewport\'', "autoplay: true", 'Allow automatic movement']) assert.match(sections, new RegExp(marker));
  for (const source of [manager, social, sections]) {
    assert.match(source, /Auto Off/);
    assert.match(source, /Auto On/);
  }
});

test('wide slider has one authoritative builder and a configurable 870x260 smart-crop contract', async () => {
  const manager = await readGalleryManager();
  const home = await read('components/home/HomeVisualSliders.tsx');
  assert.doesNotMatch(manager, /Smart Components|SmartComponentsManager/);
  for (const marker of ['External image URLs', 'Canvas width', 'Canvas height', 'Smart crop focus', '870', '260']) assert.match(manager, new RegExp(marker));
  assert.match(home, /externalUrls/);
  assert.match(home, /let objectPosition = slider\.focalPoint/);
  assert.match(home, /aspectRatio:/);
});

test('homepage resolves display files in bounded ID batches and the builder exposes Media Manager folders', async () => {
  const home = await read('components/home/HomeVisualSliders.tsx');
  const manager = await readGalleryManager();
  assert.match(home, /mediaRepository\.getFilesByIds\(directIds\)/);
  assert.match(home, /HOME_PHOTO_LIMIT = 24/);
  assert.doesNotMatch(home, /while \(page\.hasMore/);
  assert.doesNotMatch(home, /mediaService\.getFiles\(\)/);
  assert.match(manager, /selectDisplayFolder/);
  assert.match(manager, /folders\.map\(folder/);
  assert.match(manager, /useMediaLibrary\(displayFolderId, '', type/);
  assert.match(manager, /library\.loadMore\(\)/);
  assert.doesNotMatch(manager, /mediaService\.listFiles\(folder\.slug, 100\)/);
});

test('gallery renderers resolve responsive media variants', async () => {
  const home = await read('components/home/HomeVisualSliders.tsx');
  const renderer = await read('components/gallery/DisplayRenderer.tsx');
  assert.match(home, /needsVariantHydration/);
  assert.match(renderer, /Array\.isArray\(manifest\)/);
  assert.match(renderer, /needsVariantHydration/);
});
