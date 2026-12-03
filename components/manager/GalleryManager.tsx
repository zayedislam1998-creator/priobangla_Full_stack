import { useMediaLibrary } from '../../hooks/useMediaLibrary';
import { useQuery } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Image as ImageIcon, Link, Plus, Save, Trash2, Wrench, FolderIcon, FolderOpen, CheckSquare, Square, X, LayoutTemplate, Layers, CheckCircle2, ChevronRight, Edit3, AlertCircle, MonitorPlay, Crosshair, LayoutGrid, Copy, Film, Target } from 'lucide-react';
import type { AlbumItemRecord, AlbumMediaType, DisplayKind, DisplayLoadStrategy, DisplayPlacement, GalleryDisplayRecord, MediaAlbumRecord, ResolvedDisplaySource } from '../../domain/media';
import { galleryRepository } from '../../services/galleryRepository';
import { mediaService, type MediaFile, type MediaFolder } from '../../services/mediaService';
import SmartMedia from '../ui/SmartMedia';
import { SocialMagicBuilder } from './SocialMagicBuilder';
import { PostGadgetManager } from './PostGadgetManager';
import {
  getDisplayInstanceCode,
  getHomeGadgetByDisplayKind,
  getHomeGadgetPlacementLabel,
  nextDisplayInstanceCode,
} from '../../services/homeGadgetCatalog';

interface Props { notify?: (message: string, type?: 'success' | 'info' | 'error') => void }
const id = (prefix: string) => `${prefix}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}`;
const defaultPlacement: Record<DisplayKind, DisplayPlacement> = {
  wide_slider: 'home_hero', slider: 'home_showcase', banner: 'home_banner', tabs: 'home_tabs', grid: 'home_grid', video_gallery: 'home_video_gallery', social_magic: 'home_social_magic'
};
const placementLabels: Record<DisplayPlacement, string> = {
  home_hero: getHomeGadgetPlacementLabel('home_hero'),
  home_showcase: getHomeGadgetPlacementLabel('home_showcase'),
  home_banner: getHomeGadgetPlacementLabel('home_banner'),
  home_tabs: getHomeGadgetPlacementLabel('home_tabs'),
  home_grid: getHomeGadgetPlacementLabel('home_grid'),
  home_video_gallery: getHomeGadgetPlacementLabel('home_video_gallery'),
  home_social_magic: getHomeGadgetPlacementLabel('home_social_magic'),
  unassigned: getHomeGadgetPlacementLabel('unassigned'),
};

const RenderSettings: React.FC<{ displays: GalleryDisplayRecord[]; onOpen: (kind: DisplayKind) => void }> = ({ displays, onOpen }) => {
  const slots: Array<{ placement: DisplayPlacement; label: string; purpose: string }> = [
    { placement: 'home_hero', label: getHomeGadgetPlacementLabel('home_hero'), purpose: 'Wide-angle canvas at the top of the homepage' },
    { placement: 'home_showcase', label: getHomeGadgetPlacementLabel('home_showcase'), purpose: 'Smart slider and featured cards' },
    { placement: 'home_banner', label: getHomeGadgetPlacementLabel('home_banner'), purpose: 'Promotional banner gallery' },
    { placement: 'home_tabs', label: getHomeGadgetPlacementLabel('home_tabs'), purpose: 'Categorized tab gallery' },
    { placement: 'home_grid', label: getHomeGadgetPlacementLabel('home_grid'), purpose: 'Responsive gallery grid' },
    { placement: 'home_video_gallery', label: getHomeGadgetPlacementLabel('home_video_gallery'), purpose: 'Premium video playlist and category gallery' },
    { placement: 'home_social_magic', label: getHomeGadgetPlacementLabel('home_social_magic'), purpose: 'Social follower cards and video reels cards' },
  ];
  return <div className="space-y-4"><div><h3 className="text-xl font-black text-slate-900">Placement & Render Map</h3><p className="text-sm text-slate-500">One published component controls each homepage slot. Dimensions and visual behavior remain inside that component.</p></div><div className="grid gap-4 lg:grid-cols-2">{slots.map(slot => { const display = displays.find(item => item.placement === slot.placement && item.status === 'active'); return <article key={slot.placement} className="rounded-2xl border bg-white p-5 shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-black uppercase tracking-widest text-orange-600">{slot.label}</p><h4 className="mt-1 text-lg font-black text-slate-900">{display?.name || 'No published component'}</h4><p className="mt-1 text-xs text-slate-500">{slot.purpose}</p></div><span className={`rounded-full px-3 py-1 text-[10px] font-black uppercase ${display ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>{display ? 'Active' : 'Empty'}</span></div>{display && <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4 text-xs text-slate-600"><span className="rounded-lg bg-slate-100 px-2 py-1 font-bold">{display.kind.replace('_',' ')}</span>{display.behavior?.width ? <span>{String(display.behavior.width)} × {String(display.behavior.height)}</span> : null}{display.behavior?.columns ? <span>{String(display.behavior.columns)} columns</span> : null}<button onClick={() => onOpen(display.kind)} className="ml-auto rounded-lg border px-3 py-2 font-bold text-orange-600 hover:bg-orange-50">Open builder</button></div>}</article>; })}</div></div>;
};

type TabSourceDraft = {
  id: string;
  label: string;
  albumId?: string;
  folderId?: string;
  fileIds: string[];
};

// Generates X% Y% focal point coordinates which map to CSS `object-position`.
const FocusPointPicker: React.FC<{
  src: string;
  displayTab: string;
  initialPoint: { x: number; y: number; scale?: number } | null;
  onSave: (point: { x: number; y: number; scale?: number } | null) => void;
  onClose: () => void;
}> = ({ src, displayTab, initialPoint, onSave, onClose }) => {
  const [point, setPoint] = useState<{ x: number; y: number }>(initialPoint || { x: 50, y: 50 });
  const [scale, setScale] = useState<number>(initialPoint?.scale || 1);
  const [isZoomEnabled, setIsZoomEnabled] = useState<boolean>(!!initialPoint?.scale && initialPoint.scale !== 1);
  const [isDragging, setIsDragging] = useState(false);
  const [imgNaturalSize, setImgNaturalSize] = useState<{ w: number; h: number } | null>(null);
  
  // Choose starting preview ratio based on current display tab
  const defaultRatio = 
    displayTab === 'wide_slider' ? '870/260' :
    displayTab === 'slider' ? '4/3' : 
    '16/9';
  const [previewRatio, setPreviewRatio] = useState<string>(defaultRatio);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; startPoint: { x: number; y: number } }>({
    mouseX: 0,
    mouseY: 0,
    startPoint: { x: 50, y: 50 }
  });

  const handleStart = (clientX: number, clientY: number) => {
    setIsDragging(true);
    dragStartRef.current = {
      mouseX: clientX,
      mouseY: clientY,
      startPoint: { ...point }
    };
  };

  const handleMove = (clientX: number, clientY: number) => {
    if (!isDragging || !imgNaturalSize || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    // Calculate scaled image size inside container under 'object-fit: cover'
    const W_box = rect.width;
    const H_box = rect.height;
    const W_img = imgNaturalSize.w;
    const H_img = imgNaturalSize.h;

    const imgScale = Math.max(W_box / W_img, H_box / H_img);
    const w = W_img * imgScale;
    const h = H_img * imgScale;

    const O_x = w - W_box;
    const O_y = h - H_box;

    const deltaX = clientX - dragStartRef.current.mouseX;
    const deltaY = clientY - dragStartRef.current.mouseY;

    // Factor in user scale when dragging
    const deltaXPercent = O_x > 0 ? (deltaX / (O_x * scale)) * 100 : 0;
    const deltaYPercent = O_y > 0 ? (deltaY / (O_y * scale)) * 100 : 0;

    setPoint({
      x: Math.max(0, Math.min(100, Math.round(dragStartRef.current.startPoint.x - deltaXPercent))),
      y: Math.max(0, Math.min(100, Math.round(dragStartRef.current.startPoint.y - deltaYPercent)))
    });
  };

  const handleEnd = () => {
    setIsDragging(false);
  };

  const handleZoomOut = () => setScale(s => Math.max(0.1, Number((s - 0.1).toFixed(1))));
  const handleZoomIn = () => setScale(s => Math.min(2.0, Number((s + 0.1).toFixed(1))));

  // Convert "870/260" to Tailwind aspect ratio class
  const aspectClass = 
    previewRatio === '870/260' ? 'aspect-[870/260]' :
    previewRatio === '16/9' ? 'aspect-video' :
    previewRatio === '4/3' ? 'aspect-[4/3]' :
    previewRatio === '1/1' ? 'aspect-square' :
    previewRatio === '21/9' ? 'aspect-[21/9]' : 'aspect-video';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/95 backdrop-blur-sm p-3 md:p-6">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-full">

        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b px-5 py-4 shrink-0 bg-white gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Target className="text-orange-600" size={18} />
              Adjust Visible Area
            </h3>
            <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
              Drag the image below to set its focus position.
            </p>
          </div>
          
          <div className="flex items-center gap-3 self-stretch sm:self-auto">
            <div className="flex-1 sm:flex-none flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2">
              <select 
                value={previewRatio} 
                onChange={e => setPreviewRatio(e.target.value)}
                className="w-full bg-transparent text-xs font-bold text-slate-600 outline-none py-2 px-1 cursor-pointer"
              >
                <option value="870/260">Wide Slider (3.3:1)</option>
                <option value="21/9">Cinematic (21:9)</option>
                <option value="16/9">Banner / Hero (16:9)</option>
                <option value="4/3">Standard Slider (4:3)</option>
                <option value="1/1">Square Grid (1:1)</option>
              </select>
            </div>
            <button onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Repositioning Canvas */}
        <div className="flex-1 bg-slate-900 p-4 sm:p-8 flex items-center justify-center min-h-0 overflow-y-auto">
          <div 
            ref={containerRef}
            className={`w-full relative overflow-hidden rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.5)] cursor-move select-none ${aspectClass} ring-4 ring-white/10`}
            style={{ maxHeight: '60vh', maxWidth: '100%' }}
            onMouseDown={(e) => handleStart(e.clientX, e.clientY)}
            onMouseMove={(e) => handleMove(e.clientX, e.clientY)}
            onMouseUp={handleEnd}
            onMouseLeave={handleEnd}
            onTouchStart={(e) => handleStart(e.touches[0].clientX, e.touches[0].clientY)}
            onTouchMove={(e) => { e.preventDefault(); handleMove(e.touches[0].clientX, e.touches[0].clientY); }}
            onTouchEnd={handleEnd}
          >
            <img
              src={src}
              alt="Reposition preview"
              onLoad={(e) => {
                setImgNaturalSize({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight
                });
              }}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none transition-transform duration-75"
              style={{ 
                objectPosition: `${point.x}% ${point.y}%`,
                transform: `scale(${isZoomEnabled ? scale : 1})`
              }}
              draggable={false}
            />

            {/* Rule of thirds grid (subtle) */}
            <div className="absolute inset-x-0 top-1/3 h-px bg-white/15 pointer-events-none" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-white/15 pointer-events-none" />
            <div className="absolute inset-y-0 left-1/3 w-px bg-white/15 pointer-events-none" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-white/15 pointer-events-none" />

            {/* Instruction tooltip */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/60 backdrop-blur-sm text-white text-xs font-bold px-4 py-2 rounded-xl pointer-events-none opacity-0 hover:opacity-0 transition-opacity duration-300" style={{ opacity: isDragging ? 0 : 1 }}>
              <div className="flex items-center gap-2">
                <Target size={14} className="text-orange-400" />
                Drag to reposition
              </div>
            </div>

            {/* Position coordinate badge */}
            <div className="absolute bottom-3 right-3 flex flex-col items-end gap-1">
              <div className="bg-black/70 backdrop-blur-sm text-white text-[10px] font-mono px-2.5 py-1 rounded-md border border-white/10 pointer-events-none transition-opacity" style={{ opacity: isDragging ? 1 : 0.7 }}>
                {point.x}%, {point.y}%
              </div>
              {isZoomEnabled && scale !== 1 && (
                <div className="bg-indigo-600/90 backdrop-blur-sm text-white text-[10px] font-bold px-2.5 py-1 rounded-md border border-indigo-500/50 pointer-events-none">
                  Zoom: {Math.round(scale * 100)}%
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t bg-slate-50 px-5 py-4 flex flex-col sm:flex-row items-center justify-between shrink-0 gap-3">
          <div className="flex items-center gap-4 self-start sm:self-auto">
            <button
              onClick={() => { setPoint({ x: 50, y: 50 }); setScale(1); setIsZoomEnabled(false); }}
              className="text-xs font-bold text-slate-400 hover:text-rose-500 transition-colors flex items-center gap-1"
            >
              <X size={12} /> Reset
            </button>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer group">
                <input 
                  type="checkbox" 
                  className="hidden" 
                  checked={isZoomEnabled} 
                  onChange={(e) => {
                    setIsZoomEnabled(e.target.checked);
                    if (!e.target.checked) setScale(1);
                  }} 
                />
                <div className={`relative flex items-center justify-center w-8 h-4 rounded-full transition-colors ${isZoomEnabled ? 'bg-indigo-600' : 'bg-slate-300'}`}>
                  <div className={`absolute w-3 h-3 bg-white rounded-full transition-transform ${isZoomEnabled ? 'translate-x-2' : '-translate-x-2'}`} />
                </div>
                <span className={`text-xs font-bold transition-colors ${isZoomEnabled ? 'text-indigo-700' : 'text-slate-600 group-hover:text-slate-800'}`}>
                  Enable Zoom
                </span>
              </label>
              
              {isZoomEnabled && (
                <div className="flex items-center gap-1 ml-2 bg-white border border-slate-200 rounded-lg p-0.5">
                  <button onClick={handleZoomOut} className="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-md font-bold text-lg leading-none">-</button>
                  <span className="text-xs font-mono font-bold w-9 text-center text-slate-700">{Math.round(scale * 100)}%</span>
                  <button onClick={handleZoomIn} className="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-md font-bold text-lg leading-none">+</button>
                </div>
              )}
            </div>
          </div>
          
          <div className="flex gap-2 w-full sm:w-auto">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => { 
                const savedPoint: any = { ...point };
                if (isZoomEnabled && scale !== 1) savedPoint.scale = scale;
                onSave(savedPoint); 
                onClose(); 
              }}
              className="flex-1 sm:flex-none rounded-xl bg-orange-600 px-7 py-2.5 text-sm font-bold text-white hover:bg-orange-700 shadow-md shadow-orange-600/20 transition-all flex items-center justify-center gap-2"
            >
              <Save size={16} />
              Save Focus
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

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
  const [builderPanel, setBuilderPanel] = useState<'components' | 'render' | 'social_magic' | 'posts'>('components');
  const [displayAlbums, setDisplayAlbums] = useState<string[]>([]);
  const [displayFiles, setDisplayFiles] = useState<string[]>([]);
  const [displayUrls, setDisplayUrls] = useState<string[]>([]);
  const [mainVideoUrls, setMainVideoUrls] = useState<string[]>([]);
  const [featuredVideoUrls, setFeaturedVideoUrls] = useState<string[]>([]);
  const [directSourceLabel, setDirectSourceLabel] = useState('Featured gallery');
  const [focalPoints, setFocalPoints] = useState<Record<string, { x: number; y: number; scale?: number }>>({});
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
  const [wideDesignStyle, setWideDesignStyle] = useState<string>('classic');
  const [wideTransition, setWideTransition] = useState<string>('slide');
  const [wideSpeed, setWideSpeed] = useState<number>(5000);
  const [wideWidth, setWideWidth] = useState<number>(870);
  const [wideHeight, setWideHeight] = useState<number>(260);
  const [wideFocalPoint, setWideFocalPoint] = useState<string>('center');
  const [bannerHeight, setBannerHeight] = useState<string>('cinematic');
  const [bannerSpeed, setBannerSpeed] = useState<number>(5000);
  const [tabsColumns, setTabsColumns] = useState<number>(4);
  const [tabsStyle, setTabsStyle] = useState<string>('glass-pills');
  const [tabsAutoplay, setTabsAutoplay] = useState<boolean>(false);
  const [tabsAutoInterval, setTabsAutoInterval] = useState<number>(6);
  const [tabSourceLabels, setTabSourceLabels] = useState<Record<string, string>>({});
  const [gridColumns, setGridColumns] = useState<number>(4);
  const [gridAspect, setGridAspect] = useState<string>('square');
  const [gridLayout, setGridLayout] = useState<string>('bento');
  const [bannerStyle, setBannerStyle] = useState<string>('classic');
  const [displayLimit, setDisplayLimit] = useState<number>(12);
  const [videoStyle, setVideoStyle] = useState<string>('modern-playlist');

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
    folders.forEach(folder => {
      const folderFiles = files.filter(file => file.type === type && file.folderId === folder.id);
      stats.set(folder.id, { total: folderFiles.length, selected: folderFiles.filter(file => selectedIds.has(file.id)).length });
    });
    const allFiles = files.filter(file => file.type === type);
    stats.set('all', { total: allFiles.length, selected: allFiles.filter(file => selectedIds.has(file.id)).length });
    return stats;
  }, [displayFiles, displayTab, files, folders, selectedTab?.fileIds, type]);
  const selectedTabFiles = useMemo(() => selectedTab
    ? selectedTab.fileIds.map(fileId => fileById.get(fileId)).filter((file): file is MediaFile => Boolean(file))
    : [], [fileById, selectedTab]);
  const selectedDisplayFiles = useMemo(() => displayFiles
    .map(fileId => fileById.get(fileId)).filter((file): file is MediaFile => Boolean(file)), [displayFiles, fileById]);

  const selectDisplayFolder = (folderId: string) => {
    setDisplayFolderId(folderId);
    setMediaVisibleLimit(30);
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
      } else if (displayTab === 'wide_slider') {
        behavior.designStyle = wideDesignStyle;
        behavior.transitionEffect = wideTransition;
        behavior.speed = wideSpeed;
        behavior.width = Math.max(320, wideWidth);
        behavior.height = Math.max(120, wideHeight);
        behavior.focalPoint = wideFocalPoint;
        behavior.externalUrls = displayUrls.filter(url => /^https?:\/\//i.test(url));
      } else if (displayTab === 'banner') {
        behavior.height = bannerHeight;
        behavior.speed = bannerSpeed;
        behavior.style = bannerStyle;
      } else if (displayTab === 'tabs') {
        behavior.columns = tabsColumns;
        behavior.tabStyle = tabsStyle;
        behavior.autoTabCycle = tabsAutoplay;
        behavior.autoplayInterval = tabsAutoInterval;
        behavior.maxItems = displayLimit;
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
        behavior.layout = gridLayout;
        behavior.maxItems = displayLimit;
      } else if (displayTab === 'video_gallery') {
        behavior.videoStyle = videoStyle;
        behavior.maxItems = displayLimit;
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

      // Build a URL-based map so sliders that resolve by URL (not fileId) can also apply focus
      const focalPointsByUrl: Record<string, string> = {};
      for (const [fid, fp] of Object.entries(focalPoints)) {
        const f = files.find(file => file.id === fid);
        if (f && fp && typeof fp === 'object') {
          let posStr = `${(fp as any).x}% ${(fp as any).y}%`;
          if ((fp as any).scale && (fp as any).scale !== 1) posStr += `|scale=${(fp as any).scale}`;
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
        </div>
        {builderPanel === 'render' ? <RenderSettings displays={displays} onOpen={kind => { kind === 'social_magic' ? setBuilderPanel('social_magic') : setBuilderPanel('components'); setDisplayTab(kind); setShowDisplayForm(false); }} /> : builderPanel === 'social_magic' ? <SocialMagicBuilder notify={send} displays={displays} onRefresh={loadDisplays} /> : builderPanel === 'posts' ? <PostGadgetManager notify={send} /> : <>
        {/* Display-system top tabs */}
        <div className="flex gap-0.5 overflow-x-auto whitespace-nowrap rounded-xl border bg-white p-1">
          {(['wide_slider', 'slider', 'banner', 'tabs', 'grid', 'video_gallery'] as DisplayKind[]).map((tab) => {
            const isSelected = displayTab === tab;
            let label = '';
            let typeCode = '';
            let Icon = LayoutTemplate;
            if (tab === 'wide_slider') { label = 'Wide Slider'; Icon = MonitorPlay; }
            else if (tab === 'slider') { label = 'Smart Slider'; Icon = Layers; }
            else if (tab === 'banner') { label = 'Banner Gallery'; Icon = ImageIcon; }
            else if (tab === 'tabs') { label = 'Tabs Gallery'; Icon = LayoutGrid; }
            else if (tab === 'grid') { label = 'Grid Gallery'; Icon = LayoutGrid; }
            else if (tab === 'video_gallery') { label = 'Video Playlist'; Icon = Film; }
            typeCode = getHomeGadgetByDisplayKind(tab)?.codePrefix || tab.toUpperCase();

            return (
              <button
                key={tab}
                onClick={() => { setDisplayTab(tab); setDisplayPlacement(defaultPlacement[tab]); setShowDisplayForm(false); setEditingDisplayId(null); }}
                className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs transition-all ${
                  isSelected 
                    ? 'bg-orange-50 text-orange-700 shadow-sm font-bold border border-orange-100' 
                    : 'text-slate-600 hover:bg-slate-50 font-medium border border-transparent'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Icon size={16} className={isSelected ? 'text-orange-600' : 'text-slate-400'} />
                  {label}
                  <span className="text-[8px] font-black tracking-tight opacity-50">{typeCode}</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Content Area */}
        <div className="flex-1">
            <div className="space-y-3">
            {/* Header */}
            {!showDisplayForm && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-2">
              <div>
                <h2 className="text-lg font-black text-slate-800 capitalize">
                  {displayTab === 'wide_slider' ? 'Wide Slider' : displayTab === 'slider' ? 'Smart Slider' : displayTab === 'video_gallery' ? 'Video Playlist & Gallery' : `${displayTab} Galleries`}
                </h2>
              </div>
              {!showDisplayForm && (
                <button onClick={() => { setShowDisplayForm(true); setEditingDisplayId(null); setDisplayName(''); setDisplayAlbums([]); setDisplayFiles([]); setTabSources([]); setSelectedTabId(''); setEditingTabId(''); setShowSelectedTabMedia(false); selectDisplayFolder('all'); setMediaVisibleLimit(30); setSelectedPreviewLimit(10); setDisplayUrls([]); setMainVideoUrls([]); setFeaturedVideoUrls([]); setDirectSourceLabel('Featured gallery'); setFocalPoints({}); setDisplayPlacement(defaultPlacement[displayTab]); setDisplayPublished(true); setDisplayLoadStrategy(displayTab === 'wide_slider' ? 'eager' : 'viewport'); setDisplayAutoplay(true); setWideDesignStyle('classic'); setWideTransition('slide'); setWideSpeed(5000); setWideWidth(870); setWideHeight(260); setWideFocalPoint('center'); }} className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-xs font-black text-white shadow-sm shadow-orange-200 transition-all hover:-translate-y-0.5 hover:bg-orange-700 hover:shadow-md">
                  <Plus size={16} /> Create New
                </button>
              )}
            </div>}

            {/* Form */}
            {showDisplayForm ? (
              <div className="rounded-xl border border-slate-200 bg-white animate-in fade-in duration-200">
                <div className="sticky top-[5.75rem] z-20 flex flex-wrap items-center gap-2 rounded-t-xl border-b border-orange-200 bg-white/95 p-2.5 shadow-sm backdrop-blur">
                  {displayTab === 'wide_slider' ? (
                    <>
                      <div className="flex items-center gap-2 px-1">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                          <MonitorPlay size={16} />
                        </span>
                        <div>
                          <p className="text-xs font-black text-slate-900">{editingDisplayId ? 'Edit Wide Slider' : 'Create Wide Slider'}</p>
                          <p className="text-[10px] font-medium text-slate-500">Title → Active Design → Gallery &amp; Media</p>
                        </div>
                      </div>
                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        <label className="flex h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-700">
                          <input aria-label="Publish now" type="checkbox" checked={displayPublished} onChange={e => setDisplayPublished(e.target.checked)} className="h-3.5 w-3.5 accent-orange-600" />
                          Published
                        </label>
                        <button disabled={displaySaveDisabled} onClick={saveDisplay} className="flex h-[34px] items-center gap-1.5 rounded-lg bg-orange-600 px-3.5 text-xs font-black text-white shadow-sm hover:bg-orange-700 disabled:opacity-40">
                          {busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white" /> : <Save size={14} />}
                          Save Slider
                        </button>
                        <button onClick={() => { setShowDisplayForm(false); setEditingDisplayId(null); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" aria-label="Close editor">
                          <X size={16} />
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="flex items-center gap-1.5 px-1 text-xs font-black text-slate-800"><LayoutGrid size={15} className="text-orange-600"/>Title</span>
                      <label className="min-w-[150px] flex-1"><span className="sr-only">Display title</span><input name="gallery-display-title" autoComplete="off" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Display title" className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-orange-400" /></label>
                      <label><span className="sr-only">Homepage slot</span><select value={displayPlacement} onChange={e => setDisplayPlacement(e.target.value as DisplayPlacement)} className="max-w-48 rounded-lg border border-slate-200 bg-slate-50 px-2 py-2 text-xs font-bold outline-none">{(['home_hero', 'home_showcase', 'home_banner', 'home_tabs', 'home_grid', 'home_video_gallery', 'unassigned'] as DisplayPlacement[]).map(slot => <option key={slot} value={slot}>{placementLabels[slot]}</option>)}</select></label>
                      <label className="flex h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] font-bold text-slate-600"><input aria-label="Publish now" type="checkbox" checked={displayPublished} onChange={e => setDisplayPublished(e.target.checked)} className="h-3.5 w-3.5 accent-orange-600"/>Published</label>
                      <details className="relative">
                        <summary className="cursor-pointer list-none rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-600">Options</summary>
                        <div className="absolute right-0 top-[calc(100%+6px)] z-30 w-72 space-y-2 rounded-lg border border-slate-200 bg-white p-3 shadow-xl">
                          <div className="space-y-2 rounded-lg border border-indigo-100 bg-indigo-50/60 p-2.5">
                            <p className="text-[10px] font-black uppercase tracking-wider text-indigo-700">Smart loading & autoplay</p>
                            <label className="block text-xs font-bold text-slate-600">When should this gallery load?
                              <select value={displayLoadStrategy} onChange={e => setDisplayLoadStrategy(e.target.value as DisplayLoadStrategy)} className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2 py-1.5">
                                <option value="viewport">Smart — near the screen</option>
                                <option value="eager">Immediately with the page</option>
                                <option value="interaction">Only after visitor clicks Load</option>
                              </select>
                            </label>
                            <div className="space-y-1.5">
                              <span className="block text-xs font-bold text-slate-600">Automatic movement</span>
                              <div role="group" aria-label="Gallery automatic movement" className="grid grid-cols-2 rounded-lg border border-indigo-100 bg-white p-1">
                                <button type="button" aria-pressed={!displayAutoplay} onClick={() => setDisplayAutoplay(false)} className={`rounded-md px-3 py-1.5 text-[11px] font-black transition ${!displayAutoplay ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'}`}>Auto Off</button>
                                <button type="button" aria-pressed={displayAutoplay} onClick={() => setDisplayAutoplay(true)} className={`rounded-md px-3 py-1.5 text-[11px] font-black transition ${displayAutoplay ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'}`}>Auto On</button>
                              </div>
                            </div>
                            <p className="text-[10px] leading-relaxed text-slate-500">Allow automatic movement while the gallery is visible. Only the active screen section moves; hover, keyboard focus, background tabs and reduced-motion mode pause it.</p>
                          </div>
                          {displayTab === 'slider' && <><label className="block text-xs font-bold text-slate-600">Design style<select value={sliderStyle} onChange={e => setSliderStyle(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="classic">Classic clean</option><option value="glassmorphism">Glassmorphism</option><option value="modern-card">Modern cards</option><option value="cinematic">Cinematic 3D</option></select></label><label className="block text-xs text-slate-500">Columns<select value={sliderColumns} onChange={e => setSliderColumns(Number(e.target.value))} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="4">4 columns</option><option value="5">5 columns</option><option value="6">6 columns</option></select></label></>}
                          {displayTab === 'banner' && <><label className="block text-xs font-bold text-slate-600">Banner format<select value={bannerHeight} onChange={e => setBannerHeight(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="compact">Compact strip</option><option value="cinematic">Cinematic banner</option><option value="hero">Large hero</option></select></label><label className="block text-xs text-slate-500">Transition<select value={bannerStyle} onChange={e => setBannerStyle(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="classic">Classic slide</option><option value="fade">Elegant fade</option><option value="parallax">Parallax zoom</option></select></label><label className="block text-xs text-slate-500">Autoplay speed (ms)<input type="number" min="2000" step="500" value={bannerSpeed} onChange={e => setBannerSpeed(Number(e.target.value))} className="mt-1 w-full rounded-md border px-2 py-1.5"/></label></>}
                          {displayTab === 'tabs' && <><label className="block text-xs font-bold text-slate-600">Tab style<select value={tabsStyle} onChange={e => setTabsStyle(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="glass-pills">Modern pills</option><option value="modern-underline">Minimal underline</option><option value="segmented">Segmented</option><option value="neon-glow">Neon glow</option></select></label><label className="block text-xs text-slate-500">Photos per row<select value={tabsColumns} onChange={e => setTabsColumns(Number(e.target.value))} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label></>}
                          {displayTab === 'grid' && <><label className="block text-xs font-bold text-slate-600">Layout<select value={gridLayout} onChange={e => setGridLayout(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="bento">Bento</option><option value="masonry">Masonry</option><option value="columns">Uniform columns</option></select></label><div className="grid grid-cols-2 gap-2"><label className="text-xs text-slate-500">Grid columns<select value={gridColumns} onChange={e => setGridColumns(Number(e.target.value))} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="3">3</option><option value="4">4</option><option value="5">5</option><option value="6">6</option></select></label><label className="text-xs text-slate-500">Image shape<select value={gridAspect} onChange={e => setGridAspect(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="square">Square</option><option value="landscape">Landscape</option><option value="portrait">Portrait</option><option value="wide">Wide</option></select></label></div></>}
                          {displayTab === 'video_gallery' && <label className="block text-xs font-bold text-slate-600">Playlist style<select value={videoStyle} onChange={e => setVideoStyle(e.target.value)} className="mt-1 w-full rounded-md border px-2 py-1.5"><option value="modern-playlist">Modern playlist</option><option value="cinematic-grid">Cinematic grid</option><option value="horizontal-reel">Horizontal reel</option><option value="bento-showcase">Bento showcase</option></select></label>}
                          {(displayTab === 'tabs' || displayTab === 'video_gallery') && <><label className="flex items-center gap-2 text-xs font-bold text-slate-600"><input type="checkbox" checked={tabsAutoplay} onChange={e => setTabsAutoplay(e.target.checked)} className="h-3.5 w-3.5 accent-orange-600"/>Auto-cycle</label>{tabsAutoplay && <label className="flex items-center justify-between text-xs text-slate-500">Interval <span><input type="number" min="3" max="30" value={tabsAutoInterval} onChange={e => setTabsAutoInterval(Number(e.target.value))} className="w-16 rounded-md border px-2 py-1"/> sec</span></label>}</>}
                          {(displayTab === 'tabs' || displayTab === 'grid' || displayTab === 'video_gallery') && <label className="flex items-center justify-between text-xs text-slate-500">Maximum items <input type="number" min="4" max="30" value={displayLimit} onChange={e => setDisplayLimit(Number(e.target.value))} className="w-16 rounded-md border px-2 py-1"/></label>}
                        </div>
                      </details>
                      <button disabled={displaySaveDisabled} onClick={saveDisplay} className="flex h-[34px] items-center gap-1.5 rounded-lg bg-orange-600 px-3 text-xs font-black text-white shadow-sm hover:bg-orange-700 disabled:opacity-40">{busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/30 border-t-white"/> : <Save size={14}/>}Save</button>
                      <button onClick={() => { setShowDisplayForm(false); setEditingDisplayId(null); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={16}/></button>
                    </>
                  )}
                </div>

                <div className="space-y-4 p-4">
                  {displayPublished && displayPlacement !== 'unassigned' && (() => {
                    const occupied = displays.find(display => display.placement === displayPlacement && display.status === 'active' && display.id !== editingDisplayId);
                    return occupied ? <div className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-700"><AlertCircle size={14}/>Saving will replace “{occupied.name}” as the default for this homepage slot. (You can also set Placement to Unassigned and select any published slider from Page Sections CMS.)</div> : null;
                  })()}

                  {displayTab === 'wide_slider' && (
                    <div className="space-y-4">
                      {/* Step 1: Title & Placement */}
                      <section className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                        <div className="mb-3 flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">1</span>
                          <div>
                            <h3 className="text-sm font-black text-slate-900">Slider Title &amp; Placement</h3>
                            <p className="text-[11px] text-slate-500">Give this slider a clear name so you can pick it easily in Page Sections CMS.</p>
                          </div>
                        </div>
                        <div className="grid gap-3 md:grid-cols-2">
                          <label className="block">
                            <span className="mb-1 block text-xs font-bold text-slate-700">Slider Title</span>
                            <input
                              name="gallery-display-title"
                              autoComplete="off"
                              value={displayName}
                              onChange={e => setDisplayName(e.target.value)}
                              placeholder="e.g. Slider-1, Eid Hero Banner"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-200"
                            />
                          </label>
                          <label className="block">
                            <span className="mb-1 block text-xs font-bold text-slate-700">Default Homepage Slot</span>
                            <select
                              value={displayPlacement}
                              onChange={e => setDisplayPlacement(e.target.value as DisplayPlacement)}
                              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 outline-none transition focus:border-orange-400 focus:ring-2 focus:ring-orange-200"
                            >
                              {(['home_hero', 'unassigned', 'home_showcase', 'home_banner'] as DisplayPlacement[]).map(slot => (
                                <option key={slot} value={slot}>
                                  {slot === 'unassigned' ? 'Unassigned (Select via Page Sections CMS)' : placementLabels[slot]}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      </section>

                      {/* Step 2: Design Style & Motion */}
                      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">2</span>
                            <div>
                              <h3 className="text-sm font-black text-slate-900">Choose Active Design</h3>
                              <p className="text-[11px] text-slate-500">Each slider remembers its own active design when selected on the homepage.</p>
                            </div>
                          </div>
                          <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-orange-700">
                            Active: {wideDesignStyle.replace('-', ' ')}
                          </span>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          {[
                            {
                              id: 'classic',
                              title: 'Classic Hero',
                              desc: 'Clean rounded frame with crisp pill dots and hover arrows.',
                              previewClass: 'bg-gradient-to-br from-slate-100 to-slate-200 border-slate-300',
                            },
                            {
                              id: 'cinematic',
                              title: 'Cinematic Showcase',
                              desc: 'Dark-framed cinema look with subtle vignette and progress bar.',
                              previewClass: 'bg-gradient-to-br from-slate-800 to-slate-950 border-slate-700',
                            },
                            {
                              id: 'glass-frame',
                              title: 'Glassmorphic Frame',
                              desc: 'Soft frosted outer border with floating glass navigation.',
                              previewClass: 'bg-gradient-to-br from-orange-50 via-white to-cyan-50 border-orange-200',
                            },
                            {
                              id: 'editorial',
                              title: 'Editorial Card',
                              desc: 'Elevated card border with top-right slide counter badge.',
                              previewClass: 'bg-gradient-to-br from-amber-50 to-slate-100 border-amber-200',
                            },
                          ].map(preset => {
                            const active = wideDesignStyle === preset.id;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => setWideDesignStyle(preset.id)}
                                aria-pressed={active}
                                className={`group flex flex-col rounded-xl border p-3 text-left transition-all ${
                                  active
                                    ? 'border-orange-500 bg-orange-50/50 ring-2 ring-orange-200 shadow-sm'
                                    : 'border-slate-200 bg-white hover:border-orange-300 hover:bg-slate-50/60'
                                }`}
                              >
                                <div className={`mb-2.5 flex h-14 w-full items-end justify-between rounded-lg border p-2 ${preset.previewClass}`}>
                                  <span className="h-1.5 w-8 rounded-full bg-orange-500/80" />
                                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ${active ? 'bg-orange-600 text-white' : 'bg-white/80 text-slate-600'}`}>
                                    {active ? 'Active' : 'Select'}
                                  </span>
                                </div>
                                <span className="text-xs font-black text-slate-900">{preset.title}</span>
                                <span className="mt-0.5 text-[11px] leading-snug text-slate-500">{preset.desc}</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5">
                          <label className="block text-xs font-bold text-slate-600">
                            Transition
                            <select value={wideTransition} onChange={e => setWideTransition(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800">
                              <option value="slide">Smooth slide</option>
                              <option value="fade">Elegant fade</option>
                              <option value="cards">Card stack</option>
                            </select>
                          </label>
                          <div className="text-xs font-bold text-slate-600">
                            Autoplay
                            <div role="group" aria-label="Gallery automatic movement" className="mt-1 grid grid-cols-2 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                              <button type="button" aria-pressed={!displayAutoplay} onClick={() => setDisplayAutoplay(false)} className={`rounded-md py-1.5 text-[11px] font-black transition ${!displayAutoplay ? 'bg-slate-800 text-white shadow-sm' : 'text-slate-500'}`}>Off</button>
                              <button type="button" aria-pressed={displayAutoplay} onClick={() => setDisplayAutoplay(true)} className={`rounded-md py-1.5 text-[11px] font-black transition ${displayAutoplay ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-500'}`}>On</button>
                            </div>
                          </div>
                          <label className="block text-xs font-bold text-slate-600">
                            Speed (ms)
                            <input type="number" min="1500" step="500" value={wideSpeed} onChange={e => setWideSpeed(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800" />
                          </label>
                          <label className="block text-xs font-bold text-slate-600">
                            Smart crop focus
                            <select value={wideFocalPoint} onChange={e => setWideFocalPoint(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800">
                              <option value="center">Center</option>
                              <option value="top">Top</option>
                              <option value="bottom">Bottom</option>
                              <option value="left">Left</option>
                              <option value="right">Right</option>
                            </select>
                          </label>
                          <label className="block text-xs font-bold text-slate-600">
                            Page Loading
                            <select value={displayLoadStrategy} onChange={e => setDisplayLoadStrategy(e.target.value as DisplayLoadStrategy)} className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800">
                              <option value="eager">Immediately (Hero)</option>
                              <option value="viewport">Smart near screen</option>
                              <option value="interaction">On click</option>
                            </select>
                          </label>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <label className="flex items-center gap-2 font-bold">
                            Canvas width
                            <input type="number" min="320" value={wideWidth} onChange={e => setWideWidth(Number(e.target.value))} className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800" />
                          </label>
                          <label className="flex items-center gap-2 font-bold">
                            Canvas height
                            <input type="number" min="120" value={wideHeight} onChange={e => setWideHeight(Number(e.target.value))} className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-800" />
                          </label>
                        </div>
                      </section>

                      {/* Step 3 Header */}
                      <div className="flex items-center gap-2 px-1 pt-1">
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-orange-600 text-[11px] font-black text-white">3</span>
                        <div>
                          <h3 className="text-sm font-black text-slate-900">Select Gallery Albums &amp; Photos</h3>
                          <p className="text-[11px] text-slate-500">Pick albums or individual photos from your library, or paste external image URLs below.</p>
                        </div>
                      </div>
                    </div>
                  )}
                  {/* Basic Settings */}
                  <div className="space-y-2">

                    {displayTab === 'tabs' && <section className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-1 text-[10px] font-black uppercase tracking-wider text-slate-400">Tabs</span>
                        {tabSources.map((tab, index) => <div key={tab.id} className={`group flex items-center gap-0.5 rounded-lg border p-0.5 text-xs font-bold transition ${selectedTabId === tab.id ? 'border-orange-400 bg-orange-50 text-orange-700 shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-orange-200'}`}>
                          {editingTabId === tab.id ? <input autoFocus autoComplete="off" value={tab.label} onChange={event => setTabSources(current => current.map(item => item.id === tab.id ? { ...item, label: event.target.value } : item))} onBlur={() => setEditingTabId('')} onKeyDown={event => { if (event.key === 'Enter' || event.key === 'Escape') setEditingTabId(''); }} className="w-32 rounded-md border border-orange-300 bg-white px-2 py-1 outline-none" aria-label="Edit tab name" /> : <button type="button" onClick={() => void activateTab(tab.id)} className="flex items-center gap-1.5 rounded-md px-2 py-1"><span>{index + 1}</span><span className="max-w-36 truncate">{tab.label || 'Untitled tab'}</span><span className={`rounded-full px-1.5 py-0.5 text-[9px] ${selectedTabId === tab.id ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-400'}`}>{tab.fileIds.length}</span></button>}
                          <button type="button" onClick={() => setEditingTabId(tab.id)} className="rounded p-1 text-slate-400 opacity-50 hover:bg-white hover:text-orange-600 group-hover:opacity-100" title="Rename tab"><Edit3 size={11}/></button>
                          <button type="button" onClick={() => moveTab(tab.id, -1)} disabled={index === 0} className="rounded p-1 text-slate-400 opacity-0 hover:bg-white disabled:hidden group-hover:opacity-100" title="Move left"><ArrowUp size={11}/></button>
                          <button type="button" onClick={() => moveTab(tab.id, 1)} disabled={index === tabSources.length - 1} className="rounded p-1 text-slate-400 opacity-0 hover:bg-white disabled:hidden group-hover:opacity-100" title="Move right"><ArrowDown size={11}/></button>
                          <button type="button" onClick={() => { setTabSources(current => current.filter(item => item.id !== tab.id)); if (selectedTabId === tab.id) { setSelectedTabId(''); setShowSelectedTabMedia(false); selectDisplayFolder('all'); } }} className="rounded p-1 text-rose-400 opacity-0 hover:bg-rose-50 group-hover:opacity-100" title="Delete tab"><Trash2 size={11}/></button>
                        </div>)}
                        {!tabSources.length && <span className="px-2 text-xs text-slate-400">Create your first tab.</span>}
                        <div className="ml-auto flex min-w-[220px] flex-1 items-center gap-1.5 sm:max-w-sm">
                          <input autoComplete="off" value={newTabName} onChange={e => setNewTabName(e.target.value)} onKeyDown={e => e.key === 'Enter' && handleAddTab()} placeholder="New tab name" className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium outline-none focus:ring-2 focus:ring-orange-400" />
                          <button type="button" onClick={handleAddTab} disabled={!newTabName.trim()} className="flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-40"><Plus size={13}/>Add tab</button>
                        </div>
                      </div>
                    </section>}

                  </div>

                  {displayTab === 'wide_slider' && (
                    <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-black text-slate-600">External image URLs <span className="font-medium text-slate-400">({displayUrls.length})</span></summary>
                      <textarea
                        value={displayUrls.join('\n')}
                        onChange={e => setDisplayUrls(e.target.value.split(/\n|,/).map(value => value.trim()).filter(Boolean))}
                        rows={3}
                        placeholder="One HTTPS image URL per line"
                        className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </details>
                  )}

                  {displayTab === 'video_gallery' && (
                    <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-black text-slate-600">External video links <span className="font-medium text-slate-400">({mainVideoUrls.length} main · {featuredVideoUrls.length} featured)</span></summary>
                      <div className="mt-2 grid gap-2 lg:grid-cols-2">
                      <div className="space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Main Video Gallery Links</label>
                        <textarea
                          value={mainVideoUrls.join('\n')}
                          onChange={e => setMainVideoUrls(e.target.value.split(/\n|,/).map(value => value.trim()).filter(value => /^https?:\/\//i.test(value)))}
                          rows={4}
                          placeholder="One YouTube/Facebook video URL per line"
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Featured Highlight Video Links</label>
                        <textarea
                          value={featuredVideoUrls.join('\n')}
                          onChange={e => setFeaturedVideoUrls(e.target.value.split(/\n|,/).map(value => value.trim()).filter(value => /^https?:\/\//i.test(value)))}
                          rows={4}
                          placeholder="One featured YouTube/Facebook URL per line"
                          className="w-full rounded-xl border border-orange-200 bg-orange-50/40 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-500"
                        />
                      </div>
                      </div>
                    </details>
                  )}

                  {displayTab === 'video_gallery' && displayFiles.length > 0 && (
                    <details className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-black text-slate-600">Direct media label</summary>
                      <input aria-label="Direct Media Tab Label"
                        value={directSourceLabel}
                        onChange={e => setDirectSourceLabel(e.target.value)}
                        placeholder="Featured gallery"
                        className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:ring-2 focus:ring-orange-400"
                      />
                    </details>
                  )}

                  {/* Tab Label Customizer — shown when Tabs display + albums selected */}
                  {displayTab === 'video_gallery' && displayAlbums.length > 0 && (
                    <details className="rounded-lg border border-orange-100 bg-orange-50/40 px-3 py-2">
                      <summary className="cursor-pointer text-xs font-black text-slate-700">Album labels <span className="font-medium text-slate-400">({displayAlbums.length})</span></summary>
                      <div className="mt-2 space-y-2">
                        {displayAlbums.map(albumId => {
                          const album = albums.find(a => a.id === albumId);
                          return (
                            <div key={albumId} className="flex items-center gap-3">
                              <span className="text-xs font-bold text-slate-500 w-32 truncate shrink-0" title={album?.name}>{album?.name || albumId}</span>
                              <input
                                value={tabSourceLabels[albumId] || ''}
                                onChange={e => setTabSourceLabels(prev => ({ ...prev, [albumId]: e.target.value }))}
                                placeholder={album?.name || 'Tab label'}
                                className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                              />
                            </div>
                          );
                        })}
                      </div>
                    </details>
                  )}

                  {/* Visual Media Picker */}
                  <div className="space-y-2">

                    {displayTab !== 'tabs' && selectedDisplayFiles.length > 0 && <details className="rounded-lg border border-orange-100 bg-orange-50/40 p-1.5">
                      <summary className="cursor-pointer px-1 text-[10px] font-black uppercase tracking-wider text-orange-700">Selected media ({selectedDisplayFiles.length})</summary>
                      <div className="mt-1.5 grid grid-cols-5 gap-1.5 sm:grid-cols-8 xl:grid-cols-10">
                        {selectedDisplayFiles.slice(0, selectedPreviewLimit).map(file => <div key={file.id} className={`group relative aspect-square overflow-hidden rounded-md border bg-white ${focalPoints[file.id] ? 'border-emerald-500 ring-1 ring-emerald-200' : 'border-orange-200'}`}>
                          {file.type === 'photo' ? <SmartMedia src={file.variants?.w320?.url || file.url} variants={file.variants} sizes="(min-width: 1280px) 10vw, (min-width: 640px) 12.5vw, 20vw" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center bg-slate-800"><Film size={14} className="text-white"/></div>}
                          {file.type === 'photo' && ['wide_slider', 'slider', 'banner'].includes(displayTab) && <button type="button" onClick={() => { setFocusModalFileId(file.id); setFocusModalUrl(file.url); }} className={`absolute bottom-0.5 left-0.5 grid h-5 w-5 place-items-center rounded text-white opacity-90 ${focalPoints[file.id] ? 'bg-emerald-600' : 'bg-slate-950/80 hover:bg-orange-600'}`} title={focalPoints[file.id] ? 'Focus saved — edit focus' : 'Crop and focus'}><Crosshair size={11}/></button>}
                          <button type="button" onClick={() => setDisplayFiles(current => current.filter(fileId => fileId !== file.id))} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded bg-rose-600 text-white opacity-0 transition group-hover:opacity-100" title="Remove"><X size={11}/></button>
                        </div>)}
                      </div>
                      {selectedPreviewLimit < selectedDisplayFiles.length && <div className="mt-1.5 flex justify-end"><button type="button" onClick={() => setSelectedPreviewLimit(limit => limit + 10)} className="rounded-md bg-white px-2 py-1 text-[10px] font-bold text-orange-600 shadow-sm">Load 10 more</button></div>}
                    </details>}

                    {displayTab === 'tabs' && selectedTab && showSelectedTabMedia && selectedTabFiles.length > 0 && <div className="rounded-lg border border-orange-100 bg-orange-50/40 p-1.5">
                      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 xl:grid-cols-10">
                        {selectedTabFiles.slice(0, selectedPreviewLimit).map(file => <div key={file.id} className={`group relative aspect-square overflow-hidden rounded-md border bg-white ${focalPoints[file.id] ? 'border-emerald-500 ring-1 ring-emerald-200' : 'border-orange-200'}`}>
                          {file.type === 'photo' ? <SmartMedia src={file.variants?.w320?.url || file.url} variants={file.variants} sizes="(min-width: 1280px) 10vw, (min-width: 640px) 12.5vw, 20vw" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center bg-slate-800"><Film size={14} className="text-white"/></div>}
                          {file.type === 'photo' && <button type="button" onClick={() => { setFocusModalFileId(file.id); setFocusModalUrl(file.url); }} className={`absolute bottom-0.5 left-0.5 grid h-5 w-5 place-items-center rounded text-white opacity-90 ${focalPoints[file.id] ? 'bg-emerald-600' : 'bg-slate-950/80 hover:bg-orange-600'}`} title={focalPoints[file.id] ? 'Focus saved — edit focus' : 'Crop and focus'}><Crosshair size={11}/></button>}
                          <button type="button" onClick={() => toggleFileForSelectedTab(file.id)} className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded bg-rose-600 text-white opacity-0 transition group-hover:opacity-100" title="Remove from tab"><X size={11}/></button>
                        </div>)}
                      </div>
                      {!!selectedTabFiles.length && <div className="mt-1.5 flex items-center justify-end gap-2 text-[10px] font-bold text-slate-500"><span>Showing {Math.min(selectedPreviewLimit, selectedTabFiles.length)} of {selectedTabFiles.length}</span>{selectedPreviewLimit < selectedTabFiles.length && <button type="button" onClick={() => setSelectedPreviewLimit(limit => limit + 10)} className="rounded-md bg-white px-2 py-1 text-orange-600 shadow-sm hover:bg-orange-50">Load 10 more</button>}</div>}
                    </div>}

                    {(displayTab !== 'tabs' || selectedTab) && <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white p-2">
                      <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-0.5">
                        <FolderIcon size={14} className="mx-1 shrink-0 text-orange-600"/>
                        <button type="button" onClick={() => selectDisplayFolder('all')} className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${displayFolderId === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>All media <span className="rounded-full bg-white/20 px-1.5 text-[9px]">{folderStats.get('all')?.selected || 0} selected</span></button>
                        {rootFolders.map(folder => { const stat = folderStats.get(folder.id); return <button type="button" key={folder.id} onClick={() => selectDisplayFolder(folder.id)} className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold ${activeRootFolderId === folder.id ? 'border-orange-300 bg-orange-50 text-orange-700' : 'border-slate-200 text-slate-600 hover:border-orange-200'}`}>{folder.name}<span className="rounded-full bg-slate-100 px-1.5 text-[9px] text-slate-500">{stat?.selected || 0} selected</span></button>; })}
                      </div>
                      {activeRootFolderId !== 'all' && branchFolderOptions.length > 0 && <div className="flex items-center gap-2 border-t border-slate-100 pt-1.5">
                        <span className="pl-1 text-[10px] font-bold text-slate-400">Subfolder</span>
                        <select value={displayFolderId} onChange={event => selectDisplayFolder(event.target.value)} className="min-w-[220px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 outline-none focus:ring-2 focus:ring-orange-400">
                          <option value={activeRootFolderId}>Root folder ({folderStats.get(activeRootFolderId)?.selected || 0} selected)</option>
                          {branchFolderOptions.map(({ folder, depth }) => { const stat = folderStats.get(folder.id); return <option key={folder.id} value={folder.id}>{`${'— '.repeat(depth)}${folder.name} (${stat?.selected || 0} selected)`}</option>; })}
                        </select>
                      </div>}
                      {sourceLoading && <span className="flex items-center gap-2 px-2 text-[10px] font-bold text-slate-400"><span className="h-3 w-3 animate-spin rounded-full border-2 border-orange-200 border-t-orange-600"/>Loading…</span>}
                    </div>}

                    {(displayTab !== 'tabs' || selectedTab) && <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                      {albumList.error && <button type="button" onClick={() => void albumList.refetch()}>Retry album list</button>}
                      {displayTab !== 'tabs' && albums.length > 0 && (
                        <details className="mb-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                          <summary className="cursor-pointer text-[11px] font-black text-slate-600">Albums <span className="ml-1 font-medium text-slate-400">({displayAlbums.length} selected)</span></summary>
                          <div className="mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                            {albums.map(album => {
                              const isSelected = displayAlbums.includes(album.id);
                              return (
                                <button
                                  key={album.id}
                                  onClick={() => setDisplayAlbums(cur => isSelected ? cur.filter(id => id !== album.id) : [...cur, album.id])}
                                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${isSelected ? 'border-orange-400 bg-orange-50 text-orange-700' : 'border-slate-200 bg-white text-slate-600 hover:border-orange-200'}`}
                                >
                                  <Layers size={12}/>{album.name}<span className="text-slate-400">{album.itemCount}</span>{isSelected && <CheckCircle2 size={12}/>}
                                </button>
                              );
                            })}
                          </div>
                        </details>
                      )}

                      <div className="mb-2 flex items-center justify-between gap-2 px-1 text-[10px] font-black uppercase tracking-wider text-slate-400"><span>Media</span><div className="flex items-center gap-2"><span>Showing {Math.min(mediaVisibleLimit, eligibleDisplayFiles.length)} of {eligibleDisplayFiles.length}</span>{mediaVisibleLimit < eligibleDisplayFiles.length && <button type="button" onClick={() => setMediaVisibleLimit(limit => limit + 10)} className="rounded-md bg-white px-2 py-1 text-orange-600 shadow-sm hover:bg-orange-50">Load 10 more</button>}</div></div>
                      <div>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-10">
                          {eligibleDisplayFiles.slice(0, mediaVisibleLimit).map(file => {
                            const isSelected = displayTab === 'tabs' ? Boolean(selectedTab?.fileIds.includes(file.id)) : displayFiles.includes(file.id);
                            return <div key={file.id} className="group relative aspect-square">
                              <button
                                type="button"
                                onClick={() => displayTab === 'tabs' ? toggleFileForSelectedTab(file.id) : setDisplayFiles(cur => isSelected ? cur.filter(id => id !== file.id) : [...cur, file.id])}
                                disabled={displayTab === 'tabs' && !selectedTab}
                                className={`h-full w-full overflow-hidden rounded-lg border-2 transition disabled:cursor-not-allowed disabled:opacity-40 ${isSelected ? 'border-orange-500 ring-2 ring-orange-100' : 'border-transparent hover:border-orange-300'}`}
                              >
                                {file.type === 'photo' ? <SmartMedia src={file.variants?.w320?.url || file.url} variants={file.variants} sizes="(min-width: 1280px) 10vw, (min-width: 640px) 12.5vw, 20vw" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center bg-slate-800"><Film className="text-white" size={22}/></div>}
                                {isSelected && <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-orange-600 text-white shadow"><CheckCircle2 size={13}/></span>}
                              </button>
                              {isSelected && file.type === 'photo' && ['wide_slider', 'slider', 'banner', 'tabs'].includes(displayTab) && <button type="button" onClick={() => { setFocusModalFileId(file.id); setFocusModalUrl(file.url); }} className={`absolute bottom-1.5 right-1.5 grid h-6 w-6 place-items-center rounded-md text-white opacity-90 transition hover:opacity-100 ${focalPoints[file.id] ? 'bg-emerald-600 ring-2 ring-white' : 'bg-slate-950/75 hover:bg-orange-600'}`} title={focalPoints[file.id] ? 'Focus saved — edit focus' : 'Set crop focus'}><Crosshair size={13}/></button>}
                            </div>;
                          })}
                        </div>
                        {library.loadError && <button type="button" className="p-2 text-sm text-rose-700" onClick={library.refresh}>{library.loadError} · Retry</button>}
                        {selectedMedia.error && <button type="button" className="p-2 text-sm text-rose-700" onClick={() => void selectedMedia.refetch()}>Reload selected files</button>}
                        {library.cursor && mediaVisibleLimit >= eligibleDisplayFiles.length && <button type="button" className="p-2 text-sm font-bold text-orange-700" disabled={library.refreshing} onClick={() => { library.loadMore(); setMediaVisibleLimit(limit => limit + 10); }}>Load more files</button>}
                        {!library.loadError && !sourceLoading && !eligibleDisplayFiles.length && <p className="p-8 text-center text-xs text-slate-400">No media found in this folder.</p>}
                      </div>
                    </div>}
                  </div>
                </div>

              </div>
            ) : (
              <div className="grid gap-2.5">
                {displays.filter(s => s.kind === displayTab).map(display => (
                  <article key={display.id} className="group relative flex flex-col gap-2 overflow-hidden rounded-xl border border-slate-200 bg-white p-3 transition hover:border-orange-200 md:flex-row">
                    <div className="absolute bottom-0 left-0 top-0 w-1 bg-orange-500/20 transition-colors group-hover:bg-orange-500" />

                    <div className="flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-black text-slate-800">{display.name}</h3>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            <span className="rounded-md bg-slate-900 px-2.5 py-1 text-white">{getDisplayInstanceCode(display, displays)}</span>
                            <span className="flex items-center gap-1.5 text-orange-600 bg-orange-50 px-2.5 py-1 rounded-md">
                              <Layers size={14} /> {display.sourceAlbumIds.length + display.sourceFileIds.length} Sources
                            </span>
                            <span>{placementLabels[display.placement]}</span>
                            <span className={display.status === 'active' ? 'text-emerald-600' : 'text-slate-400'}>{display.status === 'active' ? 'Published' : 'Draft'}</span>
                            {display.kind === 'wide_slider' && display.behavior && (
                              <>
                                <span className="rounded bg-indigo-50 px-2 py-0.5 text-indigo-700">{String(display.behavior.designStyle || 'classic').replace('-', ' ')} design</span>
                                <span>•</span>
                                <span>{String(display.behavior.transitionEffect || 'slide')} effect</span>
                                <span>•</span>
                                <span>{(Number(display.behavior.speed) || 5000) / 1000}s speed</span>
                              </>
                            )}
                            {display.kind === 'slider' && display.behavior && (
                              <>
                                <span>{String(display.behavior.designStyle || 'classic')} style</span>
                                <span>•</span>
                                <span>{String(display.behavior.columns || 6)} cols</span>
                              </>
                            )}
                            {display.kind === 'video_gallery' && display.behavior && (
                              <>
                                <span>{String(display.behavior.videoStyle || 'modern-playlist')} style</span>
                                <span>•</span>
                                <span>{display.sourceAlbumIds.length} playlist(s)</span>
                              </>
                            )}
                          </div>
                        </div>
                        
                        <div className="flex items-center gap-0.5">
                          <button onClick={() => inspect(display)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-emerald-50 hover:text-emerald-600" title="Check media references"><CheckSquare size={16}/></button>
                          <button onClick={() => repair(display)} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-amber-50 hover:text-amber-600" title="Remove broken references"><Wrench size={16}/></button>
                          <button onClick={() => {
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
                            setFocalPoints((display.behavior?.focalPoints as Record<string, { x: number; y: number }>) || {});
                            if (display.behavior) {
                              if (display.kind === 'slider') {
                                setSliderStyle(String(display.behavior.designStyle || 'classic'));
                                setSliderColumns(Number(display.behavior.columns || 6));
                              } else if (display.kind === 'wide_slider') {
                                setWideDesignStyle(String(display.behavior.designStyle || 'classic'));
                                setWideTransition(String(display.behavior.transitionEffect || 'slide'));
                                setWideSpeed(Number(display.behavior.speed || 5000));
                                setWideWidth(Number(display.behavior.width || 870));
                                setWideHeight(Number(display.behavior.height || 260));
                                setWideFocalPoint(String(display.behavior.focalPoint || 'center'));
                              } else if (display.kind === 'banner') {
                                setBannerHeight(String(display.behavior.height || 'cinematic'));
                                setBannerSpeed(Number(display.behavior.speed || 5000));
                                setBannerStyle(String(display.behavior.style || 'classic'));
                              } else if (display.kind === 'tabs') {
                                setTabsColumns(Number(display.behavior.columns || 4));
                                setTabsStyle(String(display.behavior.tabStyle || 'glass-pills'));
                                setTabsAutoplay(Boolean(display.behavior.autoTabCycle));
                                setTabsAutoInterval(Number(display.behavior.autoplayInterval || 6));
                                setDisplayLimit(Number(display.behavior.maxItems || 12));
                                // Restore custom tab labels
                                const labels = display.behavior.sourceLabels as Record<string, string> | undefined;
                                setTabSourceLabels(labels || {});
                              } else if (display.kind === 'grid') {
                                setGridColumns(Number(display.behavior.columns || 4));
                                setGridAspect(String(display.behavior.aspect || 'square'));
                                setGridLayout(String(display.behavior.layout || 'bento'));
                                setDisplayLimit(Number(display.behavior.maxItems || 12));
                              } else if (display.kind === 'video_gallery') {
                                setVideoStyle(String(display.behavior.videoStyle || 'modern-playlist'));
                                setTabsAutoplay(Boolean(display.behavior.autoTabCycle));
                                setTabsAutoInterval(Number(display.behavior.autoplayInterval || 6));
                                setDisplayLimit(Number(display.behavior.maxItems || 12));
                                const labels = display.behavior.sourceLabels as Record<string, string> | undefined;
                                setTabSourceLabels(labels || {});
                              }
                            }
                            setShowDisplayForm(true);
                            // Scroll to top smoothly
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }} className="rounded-lg border border-transparent p-1.5 text-slate-400 transition-colors hover:border-orange-100 hover:bg-orange-50 hover:text-orange-600" title="Edit Display">
                            <Edit3 size={16} />
                          </button>
                          <button onClick={async () => {
                            await galleryRepository.saveDisplay({ ...display, id: id('display'), instanceCode: nextDisplayInstanceCode(display.kind, displays), name: `${display.name} (Copy)`, placement: 'unassigned', status: 'inactive' });
                            await loadDisplays(); send('Component copied as an unpublished draft.', 'success');
                          }} className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-indigo-50 hover:text-indigo-600" title="Copy as draft">
                            <Copy size={16} />
                          </button>
                          <button onClick={async () => { if (window.confirm('Delete this display?')) { await galleryRepository.deleteDisplay(display.id); await loadDisplays(); } }} className="rounded-lg border border-transparent p-1.5 text-slate-400 transition-colors hover:border-rose-100 hover:bg-rose-50 hover:text-rose-600" title="Delete Display">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                      {health[display.id] && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">{health[display.id]}</p>}
                    </div>
                  </article>
                ))}
                
                {displays.filter(s => s.kind === displayTab).length === 0 && (
                  <div className="flex flex-col items-center justify-center p-12 text-center border-2 border-dashed border-slate-200 rounded-2xl bg-slate-50">
                    <div className="w-16 h-16 rounded-full bg-white shadow-sm flex items-center justify-center mb-4 border border-slate-100">
                      <LayoutTemplate size={24} className="text-orange-300" />
                    </div>
                    <h3 className="text-lg font-bold text-slate-700">No {displayTab === 'wide_slider' ? 'Wide Sliders' : displayTab === 'slider' ? 'Smart Sliders' : 'Displays'} Yet</h3>
                    <p className="text-sm text-slate-500 mt-1 max-w-sm">Create your first component to make your gallery stunning.</p>
                    <button onClick={() => { setDisplayPlacement(defaultPlacement[displayTab]); setDisplayPublished(true); setShowDisplayForm(true); }} className="mt-6 flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-bold text-white shadow-md hover:bg-orange-700 transition-all">
                      <Plus size={18} /> Build Component
                    </button>
                  </div>
                )}
              </div>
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
