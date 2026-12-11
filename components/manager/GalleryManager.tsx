import { useMediaLibrary } from '../../hooks/useMediaLibrary';
import { useQuery } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Plus } from 'lucide-react';
import type { AlbumMediaType, DisplayKind, DisplayLoadStrategy, DisplayPlacement, GalleryDisplayRecord, ResolvedDisplaySource } from '../../domain/media';
import { normalizeMobileLayout, type MobileLayoutConfig } from '../../domain/mobileLayout';
import { galleryRepository } from '../../services/galleryRepository';
import { mediaService, type MediaFile, type MediaFolder } from '../../services/mediaService';
import { SocialMagicBuilder } from './SocialMagicBuilder';
import { PostGadgetManager } from './PostGadgetManager';
import { ContentGadgetManager } from './ContentGadgetManager';
import {
  getDisplayInstanceCode,
  nextDisplayInstanceCode,
} from '../../services/homeGadgetCatalog';
import { defaultPlacement, id, type TabSourceDraft } from './galleryBuilder/displayBuilderConstants';
import { DisplayFormHeader } from './galleryBuilder/DisplayFormHeader';
import { DisplayKindTabs } from './galleryBuilder/DisplayKindTabs';
import { DisplayList } from './galleryBuilder/DisplayList';
import { FocusPointPicker, type SavedFocalPoint } from './galleryBuilder/FocusPointPicker';
import { GalleryMediaPicker } from './galleryBuilder/GalleryMediaPicker';
import { MobileLayoutControls } from './ui/MobileLayoutControls';
import { aspectToRatioString, BANNER_SIZE_OPTIONS, CARD_ASPECT_OPTIONS, inferWideRatioIdFromHeight, VIDEO_ASPECT_OPTIONS } from '../gallery/aspectRatios';
import { GallerySourceDetails } from './galleryBuilder/GallerySourceDetails';
import { RenderSettings } from './galleryBuilder/RenderSettings';
import { TabSourcesBuilder } from './galleryBuilder/TabSourcesBuilder';
import { WideSliderBuilder } from './galleryBuilder/WideSliderBuilder';
import {
  BANNER_THEME_PRESETS,
  GRID_GALLERY_PRESETS,
  PHOTO_COLLAGE_PRESETS,
  SMART_SLIDER_PRESETS,
  ThemePresetPicker,
  VIDEO_GALLERY_PRESETS,
} from './galleryBuilder/ThemePresetPicker';

interface Props { notify?: (message: string, type?: 'success' | 'info' | 'error') => void }




export const GalleryManager: React.FC<Props> = ({ notify }) => {
  const send: NonNullable<Props['notify']> = notify ?? (() => undefined);
  const [type, setType] = useState<AlbumMediaType>('photo');

  const [focusModalFileId, setFocusModalFileId] = useState<string | null>(null);
  const [focusModalUrl, setFocusModalUrl] = useState<string | null>(null);
  
  // Media State
  const [displayFolderId, setDisplayFolderId] = useState<string>('all');

  const [mediaVisibleLimit, setMediaVisibleLimit] = useState(30);
  
  // Displays
  const [displays, setDisplays] = useState<GalleryDisplayRecord[]>([]);
  
  // Forms
  const [displayName, setDisplayName] = useState('');
  const [displayTab, setDisplayTab] = useState<DisplayKind>('slider');
  const [builderPanel, setBuilderPanel] = useState<'components' | 'render' | 'social_magic' | 'posts' | 'content'>('components');
  const [displayAlbums, setDisplayAlbums] = useState<string[]>([]);
  const [displayFiles, setDisplayFiles] = useState<string[]>([]);
  const [displayUrls, setDisplayUrls] = useState<string[]>([]);
  const [mainVideoUrls, setMainVideoUrls] = useState<string[]>([]);
  const [featuredVideoUrls, setFeaturedVideoUrls] = useState<string[]>([]);
  const [directSourceLabel, setDirectSourceLabel] = useState('Featured gallery');
  const [focalPoints, setFocalPoints] = useState<Record<string, SavedFocalPoint>>({});
  const [displayPlacement, setDisplayPlacement] = useState<DisplayPlacement>('home_showcase');
  const [displayPublished, setDisplayPublished] = useState(true);
  const [displayLoadStrategy, setDisplayLoadStrategy] = useState<DisplayLoadStrategy>('viewport');
  const [displayAutoplay, setDisplayAutoplay] = useState(true);
  const [health, setHealth] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [showDisplayForm, setShowDisplayForm] = useState(false);
  const [editingDisplayId, setEditingDisplayId] = useState<string | null>(null);

  // Inline Tab Builder state
  const [newTabName, setNewTabName] = useState('');
  const [tabSources, setTabSources] = useState<TabSourceDraft[]>([]);
  const [selectedTabId, setSelectedTabId] = useState('');
  const [showSelectedTabMedia, setShowSelectedTabMedia] = useState(false);
  const [editingTabId, setEditingTabId] = useState('');
  const [selectedPreviewLimit, setSelectedPreviewLimit] = useState(10);

  // Advanced Slider settings
  const [sliderColumns, setSliderColumns] = useState<number>(6);
  const [sliderStyle, setSliderStyle] = useState<string>('classic');
  const [sliderAspect, setSliderAspect] = useState<string>('landscape');
  const [sliderFit, setSliderFit] = useState<'cover' | 'contain'>('cover');
  const [wideDesignStyle, setWideDesignStyle] = useState<string>('classic');
  const [wideTransition, setWideTransition] = useState<string>('slide');
  const [wideSpeed, setWideSpeed] = useState<number>(5000);
  const [wideWidthMode, setWideWidthMode] = useState<'full' | 'custom'>('full');
  const [wideWidth, setWideWidth] = useState<number>(870);
  const [wideRatioPreset, setWideRatioPreset] = useState<string>('ratio-16-5');
  const [wideHeight, setWideHeight] = useState<number>(560);
  const [wideFocalPoint, setWideFocalPoint] = useState<string>('center');
  const [wideMobileMode, setWideMobileMode] = useState<'boost' | 'match' | 'tall-2-1'>('boost');
  const [wideShowAdvanced, setWideShowAdvanced] = useState<boolean>(false);
  const [bannerHeight, setBannerHeight] = useState<string>('cinematic');
  const [bannerFit, setBannerFit] = useState<'smart' | 'contain'>('smart');
  const [bannerSpeed, setBannerSpeed] = useState<number>(5000);
  const [tabsColumns, setTabsColumns] = useState<number>(4);
  const [tabsStyle, setTabsStyle] = useState<string>('glass-pills');
  const [tabsPhotoLayout, setTabsPhotoLayout] = useState<string>('uniform');
  const [tabsCardFrame, setTabsCardFrame] = useState<string>('clean');
  const [tabsAspect, setTabsAspect] = useState<string>('square');
  const [tabsFit, setTabsFit] = useState<'cover' | 'contain'>('cover');
  const [tabsAutoplay, setTabsAutoplay] = useState<boolean>(false);
  const [tabsAutoInterval, setTabsAutoInterval] = useState<number>(6);
  const [tabSourceLabels, setTabSourceLabels] = useState<Record<string, string>>({});
  const [gridColumns, setGridColumns] = useState<number>(4);
  const [gridAspect, setGridAspect] = useState<string>('square');
  const [gridFit, setGridFit] = useState<'cover' | 'contain'>('cover');
  const [gridLayout, setGridLayout] = useState<string>('bento');
  const [gridCardFrame, setGridCardFrame] = useState<string>('clean');
  const [bannerStyle, setBannerStyle] = useState<string>('classic');
  const [bannerTheme, setBannerTheme] = useState<string>('clean-banner');
  const [displayLimit, setDisplayLimit] = useState<number>(12);
  const [videoStyle, setVideoStyle] = useState<string>('modern-playlist');
  const [videoAspect, setVideoAspect] = useState<string>('wide');
  const [mobileLayout, setMobileLayout] = useState<MobileLayoutConfig>({ mode: 'slider', columns: 2, rows: 1 });

  const defaultMobileForTab = (kind: DisplayKind): MobileLayoutConfig => {
    if (kind === 'slider') return { mode: 'slider', columns: 2, rows: 1 };
    if (kind === 'tabs') return { mode: 'grid', columns: 3, rows: 3 };
    if (kind === 'grid') return { mode: 'grid', columns: 2, rows: 3 };
    if (kind === 'video_gallery') return { mode: 'slider', columns: 2, rows: 1 };
    return { mode: 'grid', columns: 2, rows: 2 };
  };

  // Picker Modal State

  const albumList = useQuery({
    queryKey: ['library', 'albums', 'gallery', type],
    queryFn: () => galleryRepository.listAlbums(type, 100),
    enabled: showDisplayForm,
  });
  const albums = albumList.data?.items ?? [];
  const library = useMediaLibrary(displayFolderId, '', type, false, showDisplayForm);
  useEffect(() => { if (library.folderMissing) setDisplayFolderId('all'); }, [library.folderMissing]);
  const { folders, files: displayFolderFiles, loading: sourceLoading } = library;
  const selectedIds = [...new Set([...displayFiles, ...tabSources.flatMap(tab => tab.fileIds)])].sort();
  const selectedMedia = useQuery({
    queryKey: ['library', 'files', 'selected', selectedIds],
    queryFn: () => mediaService.getFilesByIds(selectedIds),
    enabled: showDisplayForm && selectedIds.length > 0,
  });
  const files = useMemo(() => [...new Map([...(selectedMedia.data ?? []), ...displayFolderFiles]
    .map(file => [file.id, file])).values()], [selectedMedia.data, displayFolderFiles]);
  const loadDisplays = useCallback(async () => setDisplays(await galleryRepository.listDisplays()), []);
  
  useEffect(() => { setType(displayTab === 'video_gallery' ? 'video' : 'photo'); }, [displayTab]);

  useEffect(() => {
    loadDisplays().catch(error => send(error.message, 'error'));
  }, [loadDisplays]);

  const eligibleDisplayFiles = useMemo(() => displayFolderFiles
    .filter(file => file.type === type)
    .sort((a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt)), [displayFolderFiles, type]);
  const fileById = useMemo(() => new Map(files.map(file => [file.id, file])), [files]);
  const selectedTab = useMemo(() => tabSources.find(tab => tab.id === selectedTabId) ?? null, [tabSources, selectedTabId]);
  const rootFolders = useMemo(() => folders.filter(folder => !folder.parentId), [folders]);
  const activeRootFolderId = useMemo(() => {
    if (displayFolderId === 'all') return 'all';
    const byId = new Map<string, MediaFolder>(folders.map(folder => [folder.id, folder]));
    let current = byId.get(displayFolderId);
    while (current?.parentId && byId.has(current.parentId)) current = byId.get(current.parentId);
    return current?.id || displayFolderId;
  }, [displayFolderId, folders]);
  const branchFolderOptions = useMemo(() => {
    if (activeRootFolderId === 'all') return [];
    const ordered: Array<{ folder: MediaFolder; depth: number }> = [];
    const visit = (parentId: string, depth: number) => {
      folders.filter(folder => folder.parentId === parentId).forEach(folder => {
        ordered.push({ folder, depth });
        visit(folder.id, depth + 1);
      });
    };
    visit(activeRootFolderId, 0);
    return ordered;
  }, [activeRootFolderId, folders]);
  const folderStats = useMemo(() => {
    const selectedIds = new Set(displayTab === 'tabs' ? selectedTab?.fileIds || [] : displayFiles);
    const stats = new Map<string, { total: number; selected: number }>();
    const childrenByParent = new Map<string, string[]>();
    folders.forEach(folder => {
      if (!folder.parentId) return;
      const list = childrenByParent.get(folder.parentId) ?? [];
      list.push(folder.id);
      childrenByParent.set(folder.parentId, list);
    });
    const directSelected = new Map<string, number>();
    const directLoadedTotal = new Map<string, number>();
    folders.forEach(folder => {
      const folderFiles = files.filter(file => file.type === type && file.folderId === folder.id);
      directLoadedTotal.set(folder.id, folderFiles.length);
      directSelected.set(folder.id, folderFiles.filter(file => selectedIds.has(file.id)).length);
    });
    const sumSelectedBranch = (folderId: string, seen = new Set<string>()): number => {
      if (seen.has(folderId)) return 0;
      seen.add(folderId);
      let count = directSelected.get(folderId) ?? 0;
      for (const childId of childrenByParent.get(folderId) ?? []) {
        count += sumSelectedBranch(childId, seen);
      }
      return count;
    };
    folders.forEach(folder => {
      const total = folder.totalFileCount ?? directLoadedTotal.get(folder.id) ?? 0;
      stats.set(folder.id, { total, selected: sumSelectedBranch(folder.id) });
    });
    const allFiles = files.filter(file => file.type === type);
    const rootTotalSum = folders
      .filter(f => !f.parentId)
      .reduce((acc, f) => acc + (f.totalFileCount ?? 0), 0);
    stats.set('all', {
      total: Math.max(allFiles.length, rootTotalSum),
      selected: allFiles.filter(file => selectedIds.has(file.id)).length,
    });
    return stats;
  }, [displayFiles, displayTab, files, folders, selectedTab?.fileIds, type]);
  const selectedTabFiles = useMemo(() => selectedTab
    ? selectedTab.fileIds.map(fileId => fileById.get(fileId)).filter((file): file is MediaFile => Boolean(file))
    : [], [fileById, selectedTab]);
  const selectedDisplayFiles = useMemo(() => displayFiles
    .map(fileId => fileById.get(fileId)).filter((file): file is MediaFile => Boolean(file)), [displayFiles, fileById]);

  const selectDisplayFolder = (folderId: string) => {
    setDisplayFolderId(folderId);
    setMediaVisibleLimit(displayTab === 'wide_slider' ? 12 : 30);
  };

  const activateTab = async (tabId: string) => {
    if (selectedTabId === tabId) return;
    setSelectedTabId(tabId);
    setShowSelectedTabMedia(true);
    selectDisplayFolder('all');
  };

  const saveDisplay = async () => {
    const externalSourceCount = displayTab === 'video_gallery'
      ? mainVideoUrls.length + featuredVideoUrls.length
      : displayUrls.length;
    const hasTabSources = displayTab === 'tabs' && tabSources.some(tab => tab.fileIds.length || tab.albumId);
    if (!displayName.trim() || (!displayAlbums.length && !displayFiles.length && !externalSourceCount && !hasTabSources)) return;
    
    setBusy(true);
    try {
      const behavior: Record<string, unknown> = {
        loadStrategy: displayLoadStrategy,
        autoplay: displayAutoplay,
      };
      if (displayTab === 'slider') {
        behavior.columns = sliderColumns;
        behavior.designStyle = sliderStyle;
        behavior.aspect = sliderAspect;
        behavior.fitMode = sliderFit;
        behavior.mobile = mobileLayout;
        behavior.mobileLayout = mobileLayout.mode;
        behavior.mobileColumns = mobileLayout.columns;
        behavior.mobileRows = mobileLayout.rows;
      } else if (displayTab === 'wide_slider') {
        behavior.designStyle = wideDesignStyle;
        behavior.transitionEffect = wideTransition;
        behavior.speed = wideSpeed;
        behavior.widthMode = wideWidthMode;
        behavior.width = Math.max(320, wideWidth);
        behavior.aspectRatioPreset = wideRatioPreset;
        behavior.height = Math.max(160, wideHeight);
        behavior.focalPoint = wideFocalPoint;
        behavior.mobileRatioMode = wideMobileMode;
        behavior.externalUrls = displayUrls.filter(url => /^https?:\/\//i.test(url));
      } else if (displayTab === 'banner') {
        behavior.height = bannerHeight;
        behavior.fitMode = bannerFit;
        behavior.speed = bannerSpeed;
        behavior.style = bannerStyle;
        behavior.bannerTheme = bannerTheme;
      } else if (displayTab === 'tabs') {
        behavior.columns = tabsColumns;
        behavior.tabStyle = tabsStyle;
        behavior.photoLayout = tabsPhotoLayout;
        behavior.cardFrame = tabsCardFrame;
        behavior.aspect = tabsAspect;
        behavior.fitMode = tabsFit;
        behavior.autoTabCycle = tabsAutoplay;
        behavior.autoplayInterval = tabsAutoInterval;
        behavior.maxItems = displayLimit;
        behavior.mobile = mobileLayout;
        behavior.mobileLayout = mobileLayout.mode;
        behavior.mobileColumns = mobileLayout.columns;
        behavior.mobileRows = mobileLayout.rows;
        behavior.tabSources = tabSources.map(tab => ({
          id: tab.id,
          label: tab.label.trim() || 'Untitled tab',
          albumId: tab.albumId || null,
          folderId: tab.folderId || null,
          fileIds: tab.fileIds,
        }));
      } else if (displayTab === 'grid') {
        behavior.columns = gridColumns;
        behavior.aspect = gridAspect;
        behavior.fitMode = gridFit;
        behavior.layout = gridLayout;
        behavior.cardFrame = gridCardFrame;
        behavior.maxItems = displayLimit;
        behavior.mobile = mobileLayout;
        behavior.mobileLayout = mobileLayout.mode;
        behavior.mobileColumns = mobileLayout.columns;
        behavior.mobileRows = mobileLayout.rows;
      } else if (displayTab === 'video_gallery') {
        behavior.videoStyle = videoStyle;
        behavior.aspect = videoAspect;
        behavior.maxItems = displayLimit;
        behavior.mobile = mobileLayout;
        behavior.mobileLayout = mobileLayout.mode;
        behavior.mobileColumns = mobileLayout.columns;
        behavior.mobileRows = mobileLayout.rows;
        behavior.tabSources = tabSources.map(tab => ({
          id: tab.id,
          label: tab.label.trim() || 'Untitled tab',
          albumId: tab.albumId || null,
          folderId: tab.folderId || null,
          fileIds: tab.fileIds,
        }));
        behavior.autoTabCycle = tabsAutoplay;
        behavior.autoplayInterval = tabsAutoInterval;
        behavior.externalUrls = mainVideoUrls;
        behavior.featuredVideoUrls = featuredVideoUrls;
      }
      // Build sourceLabels: use custom tab label if set, otherwise fall back to album name
      const mergedLabels: Record<string, string> = {};
      for (const albumId of displayAlbums) {
        const album = albums.find(a => a.id === albumId);
        mergedLabels[albumId] = tabSourceLabels[albumId]?.trim() || album?.name || albumId;
      }
      behavior.sourceLabels = mergedLabels;
      behavior.directSourceLabel = directSourceLabel.trim() || 'Featured gallery';
      behavior.focalPoints = focalPoints;

      // Build a URL-based map so sliders that resolve by URL (not fileId) can also apply focus, scale & smartFit
      const focalPointsByUrl: Record<string, string> = {};
      for (const [fid, fp] of Object.entries(focalPoints)) {
        const f = files.find(file => file.id === fid);
        if (f && fp && typeof fp === 'object') {
          let posStr = `${fp.x}% ${fp.y}%`;
          if (fp.scale && fp.scale !== 1) posStr += `|scale=${fp.scale}`;
          if (fp.smartFit === true) posStr += '|smart';
          else if (fp.smartFit === false) posStr += '|cover';
          if (f.variants?.w1280?.url) focalPointsByUrl[f.variants.w1280.url] = posStr;
          if (f.variants?.w640?.url) focalPointsByUrl[f.variants.w640.url] = posStr;
          if (f.variants?.w320?.url) focalPointsByUrl[f.variants.w320.url] = posStr;
          focalPointsByUrl[f.url] = posStr;
        }
      }
      behavior.focalPointsByUrl = focalPointsByUrl;

      const savedAlbumIds = displayTab === 'tabs' ? tabSources.flatMap(tab => tab.albumId ? [tab.albumId] : []) : displayAlbums;
      const savedFileIds = displayTab === 'tabs' ? Array.from(new Set(tabSources.flatMap(tab => tab.fileIds))) : displayFiles;
      const savedDisplayId = editingDisplayId || id('display');
      const existingDisplay = editingDisplayId ? displays.find(display => display.id === editingDisplayId) : undefined;
      const instanceCode = existingDisplay
        ? getDisplayInstanceCode(existingDisplay, displays)
        : nextDisplayInstanceCode(displayTab, displays);
      await Promise.race([
        galleryRepository.saveDisplay({ id: savedDisplayId, instanceCode, name: displayName.trim(), kind: displayTab, sourceAlbumIds: savedAlbumIds, sourceFileIds: savedFileIds, placement: displayPlacement, behavior, status: displayPublished ? 'active' : 'inactive' }),
        new Promise<never>((_resolve, reject) => window.setTimeout(() => reject(new Error('Save timed out. Check your connection and try again.')), 15000)),
      ]);
      await loadDisplays();
      setEditingDisplayId(savedDisplayId);
      send(editingDisplayId ? 'Component updated. You can continue editing.' : 'Component saved. You can continue editing.');
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save the display.";
      send(`Display was not saved: ${message}`, 'error');
    } finally {
      setBusy(false);
    }
  };
  
  const inspect = async (display: GalleryDisplayRecord) => {
    const result = await galleryRepository.validateDisplayReferences(display);
    setHealth(current => ({ ...current, [display.id]: result.healthy ? 'All media references are healthy.' : `${result.missingAlbumIds.length} missing album(s), ${result.missingFileIds.length} missing file(s).` }));
  };
  
  const repair = async (display: GalleryDisplayRecord) => {
    const result = await galleryRepository.validateDisplayReferences(display);
    await galleryRepository.saveDisplay({
      ...display,
      sourceAlbumIds: display.sourceAlbumIds.filter(albumId => !result.missingAlbumIds.includes(albumId)),
      sourceFileIds: display.sourceFileIds.filter(fileId => !result.missingFileIds.includes(fileId)),
    });
    await loadDisplays();
    setHealth(current => ({ ...current, [display.id]: 'Broken references removed.' }));
  };

  const handleAddTab = () => {
    if (!newTabName.trim()) return;
    const tab: TabSourceDraft = { id: id('tab'), label: newTabName.trim(), fileIds: [] };
    setTabSources(prev => [...prev, tab]);
    void activateTab(tab.id);
    setNewTabName('');
  };

  const toggleFileForSelectedTab = (fileId: string) => {
    if (!selectedTabId) return;
    setTabSources(prev => prev.map(tab => tab.id !== selectedTabId ? tab : {
      ...tab,
      fileIds: tab.fileIds.includes(fileId) ? tab.fileIds.filter(id => id !== fileId) : [...tab.fileIds, fileId],
    }));
  };

  const moveTab = (tabId: string, direction: -1 | 1) => {
    setTabSources(current => {
      const index = current.findIndex(tab => tab.id === tabId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const editDisplay = (display: GalleryDisplayRecord) => {
                            setEditingDisplayId(display.id);
                            setDisplayName(display.name);
                            setDisplayAlbums(display.sourceAlbumIds || []);
                            setDisplayFiles(display.sourceFileIds || []);
                            if (display.kind === 'tabs') {
                              const storedTabs = Array.isArray(display.behavior?.tabSources)
                                ? display.behavior.tabSources as Array<{ id?: string; label?: string; albumId?: string | null; folderId?: string | null; fileIds?: string[] }>
                                : [];
                              const labels = (display.behavior?.sourceLabels as Record<string, string> | undefined) || {};
                              const storedDrafts = storedTabs
                                .map((tab, index) => ({ id: tab.id || id(`tab-${index}`), label: tab.label || `Tab ${index + 1}`, albumId: tab.albumId || undefined, fileIds: Array.isArray(tab.fileIds) ? tab.fileIds : [] }))
                                .filter(tab => !tab.albumId || albums.some(album => album.id === tab.albumId) || tab.fileIds.length > 0);
                              const manifest = Array.isArray(display.behavior?.resolvedSources) ? display.behavior.resolvedSources as ResolvedDisplaySource[] : [];
                              const migratedTabs: TabSourceDraft[] = storedDrafts.length ? storedDrafts : manifest.length
                                ? manifest.map((source, index) => ({ id: source.albumId || id(`tab-${index}`), label: source.label || `Tab ${index + 1}`, fileIds: source.items.flatMap(item => item.fileId ? [item.fileId] : []) }))
                                : [
                                    ...(display.sourceAlbumIds || []).flatMap(albumId => {
                                      const album = albums.find(item => item.id === albumId);
                                      return album ? [{ id: `album-${albumId}`, label: labels[albumId] || album.name, albumId, fileIds: [] }] : [];
                                    }),
                                    ...((display.sourceFileIds || []).length ? [{ id: 'direct', label: String(display.behavior?.directSourceLabel || 'Featured gallery'), fileIds: display.sourceFileIds || [] }] : []),
                                  ];
                              setTabSources(migratedTabs);
                              setSelectedTabId('');
                              setEditingTabId('');
                              setShowSelectedTabMedia(false);
                              selectDisplayFolder('all');
                              setMediaVisibleLimit(30);
                              setSelectedPreviewLimit(10);
                            } else {
                              setTabSources([]);
                              setSelectedTabId('');
                            }
                            setDisplayUrls(Array.isArray(display.behavior?.externalUrls) ? display.behavior!.externalUrls.map(String) : []);
                            setMainVideoUrls(display.kind === 'video_gallery' && Array.isArray(display.behavior?.externalUrls) ? display.behavior.externalUrls.map(String) : []);
                            setFeaturedVideoUrls(Array.isArray(display.behavior?.featuredVideoUrls) ? display.behavior.featuredVideoUrls.map(String) : []);
                            setDirectSourceLabel(String(display.behavior?.directSourceLabel || 'Featured gallery'));
                            setDisplayPlacement(display.placement);
                            setDisplayPublished(display.status === 'active');
                            const savedLoadStrategy = display.behavior?.loadStrategy;
                            setDisplayLoadStrategy(savedLoadStrategy === 'eager' || savedLoadStrategy === 'viewport' || savedLoadStrategy === 'interaction' ? savedLoadStrategy : display.placement === 'home_hero' ? 'eager' : 'viewport');
                            setDisplayAutoplay(display.behavior?.autoplay !== false);
                            setFocalPoints((display.behavior?.focalPoints as Record<string, SavedFocalPoint>) || {});
                            if (display.behavior) {
                              setMobileLayout(normalizeMobileLayout(
                                (display.behavior.mobile as Record<string, unknown> | undefined) ?? display.behavior,
                                defaultMobileForTab(display.kind),
                                display.kind === 'tabs' || display.kind === 'grid' ? [2, 3, 4] : [1, 2, 3],
                              ));
                              if (display.kind === 'slider') {
                                setSliderStyle(String(display.behavior.designStyle || 'classic'));
                                setSliderColumns(Number(display.behavior.columns || 6));
                                setSliderAspect(String(display.behavior.aspect || 'landscape'));
                                setSliderFit(display.behavior.fitMode === 'contain' ? 'contain' : 'cover');
                              } else if (display.kind === 'wide_slider') {
                                setWideDesignStyle(String(display.behavior.designStyle || 'classic'));
                                setWideTransition(String(display.behavior.transitionEffect || 'slide'));
                                setWideSpeed(Number(display.behavior.speed || 5000));
                                const wMode = display.behavior.widthMode === 'custom' ? 'custom' : 'full';
                                const wVal = Number(display.behavior.width || 870);
                                const hVal = Number(display.behavior.height || 560);
                                setWideWidthMode(wMode);
                                setWideWidth(wVal);
                                setWideHeight(hVal);
                                setWideRatioPreset(
                                  typeof display.behavior.aspectRatioPreset === 'string' && display.behavior.aspectRatioPreset
                                    ? display.behavior.aspectRatioPreset
                                    : inferWideRatioIdFromHeight(hVal, wMode, wVal),
                                );
                                setWideFocalPoint(String(display.behavior.focalPoint || 'center'));
                                setWideMobileMode(
                                  display.behavior.mobileRatioMode === 'match' || display.behavior.mobileRatioMode === 'tall-2-1'
                                    ? display.behavior.mobileRatioMode
                                    : 'boost'
                                );
                                setWideShowAdvanced(false);
                              } else if (display.kind === 'banner') {
                                setBannerHeight(String(display.behavior.height || 'cinematic'));
                                setBannerFit(display.behavior.fitMode === 'contain' ? 'contain' : 'smart');
                                setBannerSpeed(Number(display.behavior.speed || 5000));
                                setBannerStyle(String(display.behavior.style || 'classic'));
                                setBannerTheme(String(display.behavior.bannerTheme || 'clean-banner'));
                              } else if (display.kind === 'tabs') {
                                setTabsColumns(Number(display.behavior.columns || 4));
                                setTabsStyle(String(display.behavior.tabStyle || 'glass-pills'));
                                setTabsPhotoLayout(String(display.behavior.photoLayout || 'uniform'));
                                setTabsCardFrame(String(display.behavior.cardFrame || 'clean'));
                                setTabsAspect(String(display.behavior.aspect || 'square'));
                                setTabsFit(display.behavior.fitMode === 'contain' ? 'contain' : 'cover');
                                setTabsAutoplay(Boolean(display.behavior.autoTabCycle));
                                setTabsAutoInterval(Number(display.behavior.autoplayInterval || 6));
                                setDisplayLimit(Number(display.behavior.maxItems || 12));
                                // Restore custom tab labels
                                const labels = display.behavior.sourceLabels as Record<string, string> | undefined;
                                setTabSourceLabels(labels || {});
                              } else if (display.kind === 'grid') {
                                setGridColumns(Number(display.behavior.columns || 4));
                                setGridAspect(String(display.behavior.aspect || 'square'));
                                setGridFit(display.behavior.fitMode === 'contain' ? 'contain' : 'cover');
                                setGridLayout(String(display.behavior.layout || 'bento'));
                                setGridCardFrame(String(display.behavior.cardFrame || 'clean'));
                                setDisplayLimit(Number(display.behavior.maxItems || 12));
                              } else if (display.kind === 'video_gallery') {
                                setVideoStyle(String(display.behavior.videoStyle || 'modern-playlist'));
                                setVideoAspect(String(display.behavior.aspect || 'wide'));
                                setTabsAutoplay(Boolean(display.behavior.autoTabCycle));
                                setTabsAutoInterval(Number(display.behavior.autoplayInterval || 6));
                                setDisplayLimit(Number(display.behavior.maxItems || 12));
                                const labels = display.behavior.sourceLabels as Record<string, string> | undefined;
                                setTabSourceLabels(labels || {});
                              }
                            }
                            setShowDisplayForm(true);
                            setMediaVisibleLimit(12);
                            // Scroll to top smoothly
                            window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const displaySaveDisabled = busy || !displayName.trim() || (displayTab === 'tabs'
    ? !tabSources.some(tab => tab.fileIds.length || tab.albumId)
    : displayAlbums.length === 0 && displayFiles.length === 0 && (displayTab === 'video_gallery'
      ? mainVideoUrls.length === 0 && featuredVideoUrls.length === 0
      : displayUrls.length === 0));

  return <div className="space-y-3">
      <div className="min-h-[70vh] space-y-3">
        <div className="sticky top-14 z-20 flex gap-1 overflow-x-auto whitespace-nowrap border-b border-slate-200 bg-slate-50/95 py-1 backdrop-blur">
          <button title="Component Builder" onClick={() => setBuilderPanel('components')} className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black ${builderPanel === 'components' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'}`}>Components</button>
          <button title="Placement & Render Settings" onClick={() => setBuilderPanel('render')} className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black ${builderPanel === 'render' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'}`}>Placement</button>
          <button onClick={() => setBuilderPanel('social_magic')} className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black ${builderPanel === 'social_magic' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'}`}>Social Magic <span className="ml-1 text-[8px] opacity-60">S-MAGIC</span></button>
          <button onClick={() => setBuilderPanel('posts')} className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black ${builderPanel === 'posts' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'}`}>Post Gadgets <span className="ml-1 text-[8px] opacity-60">P-GRID</span></button>
          <button onClick={() => setBuilderPanel('content')} className={`shrink-0 rounded-lg px-3 py-1.5 text-[11px] font-black ${builderPanel === 'content' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-white'}`}>Text &amp; Banners <span className="ml-1 text-[8px] opacity-60">T-CONTENT</span></button>
        </div>
        {builderPanel === 'render' ? <RenderSettings displays={displays} onOpen={kind => { kind === 'social_magic' ? setBuilderPanel('social_magic') : setBuilderPanel('components'); setDisplayTab(kind); setShowDisplayForm(false); }} /> : builderPanel === 'social_magic' ? <SocialMagicBuilder notify={send} displays={displays} onRefresh={loadDisplays} /> : builderPanel === 'posts' ? <PostGadgetManager notify={send} /> : builderPanel === 'content' ? <ContentGadgetManager notify={send} /> : <>
        {/* Display-system top tabs */}
        <DisplayKindTabs displayTab={displayTab} onSelectTab={tab => { setDisplayTab(tab); setDisplayPlacement(defaultPlacement[tab]); setShowDisplayForm(false); setEditingDisplayId(null); }} />

        {/* Main Content Area */}
        <div className="flex-1">
            <div className="space-y-3">
            {/* Header */}
            {!showDisplayForm && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2">
              <div>
                <h2 className="text-lg font-bold text-slate-900 capitalize">
                  {displayTab === 'wide_slider' ? 'Wide Slider' : displayTab === 'slider' ? 'Smart Slider' : displayTab === 'video_gallery' ? 'Video Playlist & Gallery' : `${displayTab} Galleries`}
                </h2>
              </div>
              {!showDisplayForm && (
                <button onClick={() => { setShowDisplayForm(true); setEditingDisplayId(null); setDisplayName(''); setDisplayAlbums([]); setDisplayFiles([]); setTabSources([]); setSelectedTabId(''); setEditingTabId(''); setShowSelectedTabMedia(false); setDisplayFolderId('all'); setMediaVisibleLimit(12); setSelectedPreviewLimit(10); setDisplayUrls([]); setMainVideoUrls([]); setFeaturedVideoUrls([]); setDirectSourceLabel('Featured gallery'); setFocalPoints({}); setDisplayPlacement(defaultPlacement[displayTab]); setDisplayPublished(true); setDisplayLoadStrategy(displayTab === 'wide_slider' ? 'eager' : 'viewport'); setDisplayAutoplay(true); setSliderStyle('classic'); setSliderColumns(6); setSliderAspect('landscape'); setSliderFit('cover'); setBannerStyle('classic'); setBannerTheme('clean-banner'); setBannerHeight('cinematic'); setBannerFit('smart'); setBannerSpeed(5000); setTabsStyle('glass-pills'); setTabsPhotoLayout('uniform'); setTabsCardFrame('clean'); setTabsAspect('square'); setTabsFit('cover'); setGridLayout('bento'); setGridCardFrame('clean'); setGridAspect('square'); setGridFit('cover'); setVideoStyle('modern-playlist'); setVideoAspect('wide'); setWideDesignStyle('classic'); setWideTransition('slide'); setWideSpeed(5000); setWideWidthMode('full'); setWideWidth(870); setWideRatioPreset('ratio-16-5'); setWideHeight(560); setWideFocalPoint('center'); setWideMobileMode('boost'); setWideShowAdvanced(false); setMobileLayout(defaultMobileForTab(displayTab)); }} className="flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-slate-800">
                  <Plus size={15} /> Create New
                </button>
              )}
            </div>}

            {/* Form */}
            {showDisplayForm ? (
              <div className="rounded-xl border border-slate-200 bg-white animate-in fade-in duration-200">
                <div className="sticky top-[5.75rem] z-20 flex flex-wrap items-center gap-2 rounded-t-xl border-b border-slate-200 bg-white/95 p-2.5 shadow-xs backdrop-blur">
                  <DisplayFormHeader
                    displayTab={displayTab}
                    editingDisplayId={editingDisplayId}
                    displayName={displayName} setDisplayName={setDisplayName}
                    displayPlacement={displayPlacement} setDisplayPlacement={setDisplayPlacement}
                    displayPublished={displayPublished} setDisplayPublished={setDisplayPublished}
                    displayLoadStrategy={displayLoadStrategy} setDisplayLoadStrategy={setDisplayLoadStrategy}
                    displayAutoplay={displayAutoplay} setDisplayAutoplay={setDisplayAutoplay}
                    displaySaveDisabled={displaySaveDisabled} saveDisplay={saveDisplay} busy={busy}
                    setShowDisplayForm={setShowDisplayForm} setEditingDisplayId={setEditingDisplayId}
                    sliderStyle={sliderStyle} setSliderStyle={setSliderStyle} sliderColumns={sliderColumns} setSliderColumns={setSliderColumns}
                    sliderAspect={sliderAspect} setSliderAspect={setSliderAspect} sliderFit={sliderFit} setSliderFit={setSliderFit}
                    bannerHeight={bannerHeight} setBannerHeight={setBannerHeight} bannerFit={bannerFit} setBannerFit={setBannerFit} bannerStyle={bannerStyle} setBannerStyle={setBannerStyle}
                    bannerTheme={bannerTheme} setBannerTheme={setBannerTheme}
                    bannerSpeed={bannerSpeed} setBannerSpeed={setBannerSpeed}
                    tabsStyle={tabsStyle} setTabsStyle={setTabsStyle}
                    tabsPhotoLayout={tabsPhotoLayout} setTabsPhotoLayout={setTabsPhotoLayout}
                    tabsCardFrame={tabsCardFrame} setTabsCardFrame={setTabsCardFrame}
                    tabsColumns={tabsColumns} setTabsColumns={setTabsColumns}
                    tabsAspect={tabsAspect} setTabsAspect={setTabsAspect} tabsFit={tabsFit} setTabsFit={setTabsFit}
                    tabsAutoplay={tabsAutoplay} setTabsAutoplay={setTabsAutoplay}
                    tabsAutoInterval={tabsAutoInterval} setTabsAutoInterval={setTabsAutoInterval}
                    gridLayout={gridLayout} setGridLayout={setGridLayout}
                    gridCardFrame={gridCardFrame} setGridCardFrame={setGridCardFrame}
                    gridColumns={gridColumns} setGridColumns={setGridColumns}
                    gridAspect={gridAspect} setGridAspect={setGridAspect} gridFit={gridFit} setGridFit={setGridFit}
                    videoStyle={videoStyle} setVideoStyle={setVideoStyle}
                    videoAspect={videoAspect} setVideoAspect={setVideoAspect}
                    displayLimit={displayLimit} setDisplayLimit={setDisplayLimit}
                    mobileLayout={mobileLayout} setMobileLayout={setMobileLayout}
                    wideShowAdvanced={wideShowAdvanced} setWideShowAdvanced={setWideShowAdvanced}
                  />
                </div>

                <div className="space-y-4 p-4">
                  {displayPublished && displayPlacement !== 'unassigned' && (() => {
                    const occupied = displays.find(display => display.placement === displayPlacement && display.status === 'active' && display.id !== editingDisplayId);
                    return occupied ? <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700"><AlertCircle size={14}/>Saving will replace “{occupied.name}” as the default for this homepage slot. (You can also set Placement to Unassigned and select any published slider from Page Sections CMS.)</div> : null;
                  })()}

                  {displayTab === 'wide_slider' && (
                    <WideSliderBuilder
                      displayName={displayName} setDisplayName={setDisplayName}
                      displayPlacement={displayPlacement} setDisplayPlacement={setDisplayPlacement}
                      wideDesignStyle={wideDesignStyle} setWideDesignStyle={setWideDesignStyle}
                      wideTransition={wideTransition} setWideTransition={setWideTransition}
                      displayAutoplay={displayAutoplay} setDisplayAutoplay={setDisplayAutoplay}
                      wideSpeed={wideSpeed} setWideSpeed={setWideSpeed}
                      wideFocalPoint={wideFocalPoint} setWideFocalPoint={setWideFocalPoint}
                      displayLoadStrategy={displayLoadStrategy} setDisplayLoadStrategy={setDisplayLoadStrategy}
                      wideWidthMode={wideWidthMode} setWideWidthMode={setWideWidthMode}
                      wideWidth={wideWidth} setWideWidth={setWideWidth}
                      wideRatioPreset={wideRatioPreset} setWideRatioPreset={setWideRatioPreset}
                      wideHeight={wideHeight} setWideHeight={setWideHeight}
                      wideMobileMode={wideMobileMode} setWideMobileMode={setWideMobileMode}
                      showAdvanced={wideShowAdvanced}
                    />
                  )}
                  {displayTab === 'banner' && (
                    <ThemePresetPicker
                      mode="dropdown"
                      label="Banner Frame Theme"
                      activeValue={bannerTheme}
                      options={BANNER_THEME_PRESETS}
                      onChange={setBannerTheme}
                      dropdownGridClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
                      extraControls={
                        <>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Size / Ratio</span>
                            <select value={bannerHeight} onChange={e => setBannerHeight(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              {BANNER_SIZE_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Image Fit</span>
                            <select value={bannerFit} onChange={e => setBannerFit(e.target.value === 'contain' ? 'contain' : 'smart')} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="smart">Smart Auto (Zero-cut)</option>
                              <option value="contain">Fit full poster (No crop)</option>
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Transition</span>
                            <select value={bannerStyle} onChange={e => setBannerStyle(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="classic">Smooth slide</option>
                              <option value="fade">Elegant fade</option>
                              <option value="cards">3D Card stack</option>
                              <option value="parallax">Ken Burns zoom</option>
                              <option value="curtain">Curtain reveal</option>
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Speed (ms)</span>
                            <input type="number" min="2000" step="500" value={bannerSpeed} onChange={e => setBannerSpeed(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900" />
                          </label>
                        </>
                      }
                    />
                  )}
                  {displayTab === 'slider' && (
                    <ThemePresetPicker
                      mode="dropdown"
                      label="Smart Slider Theme"
                      activeValue={sliderStyle}
                      options={SMART_SLIDER_PRESETS}
                      onChange={setSliderStyle}
                      dropdownGridClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.1fr)_130px_145px_130px_auto]"
                      extraControls={
                        <>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Desktop Columns</span>
                            <select value={sliderColumns} onChange={e => setSliderColumns(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="4">4 columns</option>
                              <option value="5">5 columns</option>
                              <option value="6">6 columns</option>
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Card Ratio</span>
                            <select value={sliderAspect} onChange={e => setSliderAspect(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              {CARD_ASPECT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Image Fit</span>
                            <select value={sliderFit} onChange={e => setSliderFit(e.target.value === 'contain' ? 'contain' : 'cover')} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="cover">Fill frame</option>
                              <option value="contain">No crop (Full)</option>
                            </select>
                          </label>
                          <div>
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Autoplay</span>
                            <div className="inline-flex h-9 items-center rounded-lg border border-slate-200/90 bg-white p-0.5">
                              <button type="button" onClick={() => setDisplayAutoplay(false)} className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${!displayAutoplay ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>Off</button>
                              <button type="button" onClick={() => setDisplayAutoplay(true)} className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${displayAutoplay ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}>On</button>
                            </div>
                          </div>
                        </>
                      }
                      secondaryRow={
                        <MobileLayoutControls compact value={mobileLayout} onChange={setMobileLayout} columnOptions={[1, 2, 3]} rowOptions={[1, 2, 3, 4, 0]} label="Mobile Layout (< 768px)" />
                      }
                    />
                  )}
                  {displayTab === 'tabs' && (
                    <ThemePresetPicker
                      mode="dropdown"
                      label="Photo Collage Layout"
                      activeValue={tabsPhotoLayout}
                      options={PHOTO_COLLAGE_PRESETS}
                      onChange={setTabsPhotoLayout}
                      dropdownGridClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-6"
                      extraControls={
                        <>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Tab Button Style</span>
                            <select value={tabsStyle} onChange={e => setTabsStyle(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="glass-pills">Modern pills</option>
                              <option value="modern-underline">Minimal underline</option>
                              <option value="segmented">Segmented</option>
                              <option value="neon-glow">Neon glow (Dark Pill)</option>
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Card Frame</span>
                            <select value={tabsCardFrame} onChange={e => setTabsCardFrame(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="clean">Clean minimal</option>
                              <option value="elevated-3d-shadow">3D elevated shadow</option>
                              <option value="glass-border">Frosted glass mat</option>
                              <option value="polaroid-frame">Polaroid white border</option>
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Image Shape</span>
                            <select value={tabsAspect} onChange={e => setTabsAspect(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              {CARD_ASPECT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Image Fit</span>
                            <select value={tabsFit} onChange={e => setTabsFit(e.target.value === 'contain' ? 'contain' : 'cover')} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="cover">Fill</option>
                              <option value="contain">No crop</option>
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Photos / Row</span>
                            <select value={tabsColumns} onChange={e => setTabsColumns(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="3">3 cols</option>
                              <option value="4">4 cols</option>
                              <option value="5">5 cols</option>
                              <option value="6">6 cols</option>
                            </select>
                          </label>
                        </>
                      }
                      secondaryRow={
                        <MobileLayoutControls compact value={mobileLayout} onChange={setMobileLayout} columnOptions={[2, 3, 4]} rowOptions={[1, 2, 3, 4, 0]} label="Mobile Layout (< 768px)" />
                      }
                    />
                  )}
                  {displayTab === 'grid' && (
                    <ThemePresetPicker
                      mode="dropdown"
                      label="Grid & Collage Theme"
                      activeValue={gridLayout}
                      options={GRID_GALLERY_PRESETS}
                      onChange={setGridLayout}
                      dropdownGridClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-5"
                      extraControls={
                        <>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Card Frame</span>
                            <select value={gridCardFrame} onChange={e => setGridCardFrame(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="clean">Clean minimal</option>
                              <option value="elevated-3d-shadow">3D elevated shadow</option>
                              <option value="glass-border">Frosted glass mat</option>
                              <option value="polaroid-frame">Polaroid white border</option>
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Image Shape</span>
                            <select value={gridAspect} onChange={e => setGridAspect(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              {CARD_ASPECT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Image Fit</span>
                            <select value={gridFit} onChange={e => setGridFit(e.target.value === 'contain' ? 'contain' : 'cover')} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="cover">Fill</option>
                              <option value="contain">No crop</option>
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Desktop Columns</span>
                            <select value={gridColumns} onChange={e => setGridColumns(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              <option value="3">3 cols</option>
                              <option value="4">4 cols</option>
                              <option value="5">5 cols</option>
                              <option value="6">6 cols</option>
                            </select>
                          </label>
                        </>
                      }
                      secondaryRow={
                        <MobileLayoutControls compact value={mobileLayout} onChange={setMobileLayout} columnOptions={[2, 3, 4]} rowOptions={[1, 2, 3, 4, 0]} label="Mobile Layout (< 768px)" />
                      }
                    />
                  )}
                  {displayTab === 'video_gallery' && (
                    <ThemePresetPicker
                      mode="dropdown"
                      label="Video Showcase Theme"
                      activeValue={videoStyle}
                      options={VIDEO_GALLERY_PRESETS}
                      onChange={setVideoStyle}
                      dropdownGridClass="grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.15fr)_145px_120px_auto]"
                      extraControls={
                        <>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Video Ratio</span>
                            <select value={videoAspect} onChange={e => setVideoAspect(e.target.value)} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900">
                              {VIDEO_ASPECT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                            </select>
                          </label>
                          <label className="block min-w-0">
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Max Items</span>
                            <input type="number" min="4" max="30" value={displayLimit} onChange={e => setDisplayLimit(Number(e.target.value))} className="h-9 w-full rounded-lg border border-slate-200/90 bg-white px-2.5 text-xs font-semibold text-slate-800 outline-none focus:border-slate-900" />
                          </label>
                          <div>
                            <span className="mb-1 block text-[11.5px] font-semibold text-slate-700">Auto-cycle</span>
                            <div className="inline-flex h-9 items-center rounded-lg border border-slate-200/90 bg-white p-0.5">
                              <button type="button" onClick={() => setTabsAutoplay(false)} className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${!tabsAutoplay ? 'bg-slate-900 text-white' : 'text-slate-600'}`}>Off</button>
                              <button type="button" onClick={() => setTabsAutoplay(true)} className={`h-full rounded-md px-2.5 text-[11px] font-bold transition ${tabsAutoplay ? 'bg-emerald-600 text-white' : 'text-slate-600'}`}>On</button>
                            </div>
                          </div>
                        </>
                      }
                      secondaryRow={
                        <MobileLayoutControls compact value={mobileLayout} onChange={setMobileLayout} columnOptions={[1, 2]} rowOptions={[1, 2, 3, 4, 0]} label="Mobile Layout (< 768px)" />
                      }
                    />
                  )}
                  {/* Basic Settings */}
                  <div className="space-y-2">

                    {displayTab === 'tabs' && <TabSourcesBuilder
                      tabSources={tabSources} setTabSources={setTabSources}
                      selectedTabId={selectedTabId} setSelectedTabId={setSelectedTabId}
                      editingTabId={editingTabId} setEditingTabId={setEditingTabId}
                      newTabName={newTabName} setNewTabName={setNewTabName}
                      handleAddTab={handleAddTab} activateTab={activateTab} moveTab={moveTab}
                      setShowSelectedTabMedia={setShowSelectedTabMedia} selectDisplayFolder={selectDisplayFolder}
                    />}

                  </div>

                  <GallerySourceDetails
                    displayTab={displayTab}
                    displayUrls={displayUrls} setDisplayUrls={setDisplayUrls}
                    mainVideoUrls={mainVideoUrls} setMainVideoUrls={setMainVideoUrls}
                    featuredVideoUrls={featuredVideoUrls} setFeaturedVideoUrls={setFeaturedVideoUrls}
                    directSourceLabel={directSourceLabel} setDirectSourceLabel={setDirectSourceLabel}
                    displayFiles={displayFiles} displayAlbums={displayAlbums} albums={albums}
                    tabSourceLabels={tabSourceLabels} setTabSourceLabels={setTabSourceLabels}
                  />

                  {/* Visual Media Picker */}
                  <GalleryMediaPicker
                    displayTab={displayTab}
                    selectedDisplayFiles={selectedDisplayFiles} selectedTabFiles={selectedTabFiles}
                    selectedTab={selectedTab} showSelectedTabMedia={showSelectedTabMedia}
                    selectedPreviewLimit={selectedPreviewLimit} setSelectedPreviewLimit={setSelectedPreviewLimit}
                    focalPoints={focalPoints}
                    setFocusModalFileId={setFocusModalFileId} setFocusModalUrl={setFocusModalUrl}
                    displayFiles={displayFiles} setDisplayFiles={setDisplayFiles} toggleFileForSelectedTab={toggleFileForSelectedTab}
                    displayFolderId={displayFolderId} selectDisplayFolder={selectDisplayFolder}
                    folderStats={folderStats} rootFolders={rootFolders}
                    activeRootFolderId={activeRootFolderId} branchFolderOptions={branchFolderOptions}
                    sourceLoading={sourceLoading}
                    albumList={albumList} albums={albums} displayAlbums={displayAlbums} setDisplayAlbums={setDisplayAlbums}
                    eligibleDisplayFiles={eligibleDisplayFiles}
                    mediaVisibleLimit={mediaVisibleLimit} setMediaVisibleLimit={setMediaVisibleLimit}
                    library={library} selectedMedia={selectedMedia}
                    displayUrls={displayUrls} setDisplayUrls={setDisplayUrls}
                    onApplyFiles={nextIds => {
                      if (displayTab === 'tabs' && selectedTab) {
                        setTabSources(current => current.map(tab => tab.id === selectedTab.id ? { ...tab, fileIds: nextIds } : tab));
                      } else {
                        setDisplayFiles(nextIds);
                      }
                    }}
                  />
                </div>

              </div>
            ) : (
              <DisplayList
                displays={displays} displayTab={displayTab} health={health}
                inspect={inspect} repair={repair} onEdit={editDisplay}
                onRefresh={loadDisplays} send={send}
                setDisplayPlacement={setDisplayPlacement}
                setDisplayPublished={setDisplayPublished} setShowDisplayForm={setShowDisplayForm}
              />
            )}
          </div>
        </div>
        </>}
      </div>
    {/* Focus Point Picker Modal – replaces react-easy-crop */}
    {focusModalUrl && focusModalFileId && (
      <FocusPointPicker
        src={focusModalUrl}
        displayTab={displayTab}
        initialPoint={focalPoints[focusModalFileId] || null}
        customAspect={
          displayTab === 'wide_slider'
            ? `${wideWidthMode === 'full' ? 1792 : wideWidth}/${wideHeight}`
            : displayTab === 'slider'
              ? aspectToRatioString(sliderAspect, '4/3')
              : displayTab === 'tabs'
                ? aspectToRatioString(tabsAspect, '1/1')
                : displayTab === 'grid'
                  ? aspectToRatioString(gridAspect, '1/1')
                  : displayTab === 'banner'
                    ? (bannerHeight === 'ratio-4-1' ? '4/1' : bannerHeight === 'ratio-standard' ? '1792/500' : bannerHeight === 'ratio-16-5' ? '16/5' : bannerHeight === 'ratio-21-9' ? '21/9' : bannerHeight === 'ratio-16-9' ? '16/9' : '16/5')
                    : undefined
        }
        defaultSmartFit={false}
        onSave={(point) => {
          if (point) {
            setFocalPoints(prev => ({ ...prev, [focusModalFileId!]: point }));
          } else {
            setFocalPoints(prev => {
              const next = { ...prev };
              delete next[focusModalFileId!];
              return next;
            });
          }
        }}
        onClose={() => { setFocusModalUrl(null); setFocusModalFileId(null); }}
      />
    )}
  </div>;
};
