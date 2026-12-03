import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle, Check, ChevronDown, ChevronUp, Copy, Edit3, Film,
  Globe, Grid, Image as ImageIcon, LayoutTemplate, Layers,
  Plus, Save, Trash2, X, Play, BookOpen,
} from 'lucide-react';
import {
  PAGE_OPTIONS,
  SECTION_TYPE_META,
  makeSlot,
  pageSectionService,
  type PageSection,
  type SectionInput,
  type SectionType,
} from '../../services/pageSectionService';
import {
  normalizeSectionLayout,
  normalizeSectionSeparator,
  sectionService,
} from '../../services/sectionService';
import {
  getHomeGadget,
  getHomeGadgetByComponent,
  formatGadgetInstanceCode,
  getDisplayInstanceCode,
  HOME_GADGET_CATALOG,
  type HomeGadgetCategory,
} from '../../services/homeGadgetCatalog';
import {
  Page,
  type PageSection as LayoutPageSection,
  type SectionLayout,
  type SectionLayoutMode,
  type SectionSeparator, type TeamTabGroup,
} from '../../types';
import { galleryRepository } from '../../services/galleryRepository';
import { contentService } from '../../services/contentService';
import type { DisplayLoadStrategy, GalleryDisplayRecord, MediaAlbumRecord } from '../../domain/media';
import { mediaService, type MediaFolder } from '../../services/mediaService';
import { MediaPicker } from '../ui/MediaPicker';
import { postGadgetChangeEvent, postGadgetEngine } from '../../services/postGadgetEngine';
import type { PostGadgetConfig } from '../../domain/postGadgets';
import { projectGadgetChangeEvent, projectGadgetService } from '../../services/projectGadgetService';
import type { ProjectGadgetConfig } from '../../domain/projectGadgets';
import { SandboxedSectionCode } from '../SandboxedSectionCode';

// ─────────────────────────────────────────────
// Constants
// ─────────────────────────────────────────────

const TYPE_ICONS: Record<SectionType, React.ReactNode> = {
  video_gallery: <Film size={18} />,
  image_grid:    <Grid size={18} />,
  image_slider:  <ImageIcon size={18} />,
  banner:        <LayoutTemplate size={18} />,
  tabs:          <Layers size={18} />,
  medical_support_project: <BookOpen size={18} />,
};

const PAGE_LABELS: Record<string, string> = Object.fromEntries(PAGE_OPTIONS.map(p => [p.value, p.label]));
const PAGE_CATEGORIES = [
  { id: 'main', label: 'Main', pages: ['home', 'registration', 'events', 'gallery', 'projects', 'our-teams', 'about', 'contact', 'donate'] },
  { id: 'registration', label: 'Registration', pages: ['registration', 'become-volunteer', 'sponsor-registration', 'vendor-registration', 'performance-registration'] },
  { id: 'events', label: 'Events', pages: ['events', 'upcoming-events', 'recent-events', 'imld-2026', 'events-2026', 'events-2025', 'events-2024', 'events-2023', 'events-2022'] },
  { id: 'gallery', label: 'Gallery', pages: ['gallery', 'photo-gallery', 'video-gallery'] },
  { id: 'projects', label: 'Projects', pages: ['projects', 'book-publications', 'medical-support'] },
  { id: 'teams', label: 'Teams', pages: ['our-teams', 'management-team', 'executive-team', 'media-executive-team', 'festival-operation-team', 'technical-team', 'professional-photography-team', 'publication-editorial-board', 'advisory-members'] },
  { id: 'about', label: 'About', pages: ['about', 'about-priobangla', 'our-awards', 'our-partners', 'faqs'] },
] as const;
type PageCategoryId = typeof PAGE_CATEGORIES[number]['id'];

const PAGE_KIND_LABELS: Record<string, string> = {
  home: 'Page',
  registration: 'Page',
  events: 'Page',
  gallery: 'Page',
  projects: 'Page',
  'our-teams': 'Page',
  about: 'Page',
  contact: 'Page',
  donate: 'Page',
  'become-volunteer': 'Form',
  'sponsor-registration': 'Form',
  'vendor-registration': 'Form',
  'performance-registration': 'Form',
  'upcoming-events': 'View',
  'recent-events': 'View',
  'imld-2026': 'Page',
  'events-2026': 'View',
  'events-2025': 'View',
  'events-2024': 'View',
  'events-2023': 'View',
  'events-2022': 'View',
  'photo-gallery': 'Page',
  'video-gallery': 'Page',
  'book-publications': 'Page',
  'medical-support': 'Page',
  'management-team': 'Category',
  'executive-team': 'Category',
  'media-executive-team': 'Category',
  'festival-operation-team': 'Category',
  'technical-team': 'Category',
  'professional-photography-team': 'Category',
  'publication-editorial-board': 'Category',
  'advisory-members': 'Category',
  'about-priobangla': 'View',
  'our-awards': 'View',
  'our-partners': 'View',
  faqs: 'View',
};

const PAGE_VALUE_TO_PAGE: Record<string, Page> = {
  home: Page.HOME,
  registration: Page.REGISTRATION,
  events: Page.EVENTS,
  gallery: Page.GALLERY,
  projects: Page.PROJECTS,
  'our-teams': Page.OUR_TEAMS,
  about: Page.ABOUT_US,
  contact: Page.CONTACT,
  donate: Page.DONATE,
  'become-volunteer': Page.BECOME_VOLUNTEER,
  'sponsor-registration': Page.SPONSOR_REG,
  'vendor-registration': Page.VENDOR_REG,
  'performance-registration': Page.PERFORMANCE_REG,
  'upcoming-events': Page.UPCOMING_EVENTS,
  'recent-events': Page.RECENT_EVENTS,
  'imld-2026': Page.IMLD_2026,
  'events-2026': Page.EVENTS_2026,
  'events-2025': Page.EVENTS_2025,
  'events-2024': Page.EVENTS_2024,
  'events-2023': Page.EVENTS_2023,
  'events-2022': Page.EVENTS_2022,
  'photo-gallery': Page.PHOTO_GALLERY,
  'video-gallery': Page.VIDEO_GALLERY,
  'book-publications': Page.BOOK_PUBLICATIONS,
  'medical-support': Page.MEDICAL_SUPPORT,
  'management-team': Page.MANAGEMENT_TEAM,
  'executive-team': Page.EXECUTIVE_TEAM,
  'media-executive-team': Page.MEDIA_EXECUTIVE_TEAM,
  'festival-operation-team': Page.FESTIVAL_OPERATION_TEAM,
  'technical-team': Page.TECHNICAL_TEAM,
  'professional-photography-team': Page.PROFESSIONAL_PHOTOGRAPHY_TEAM,
  'publication-editorial-board': Page.PUBLICATION_EDITORIAL_BOARD,
  'advisory-members': Page.ADVISORY_MEMBERS,
  'about-priobangla': Page.ABOUT_PRIOBANGLA,
  'our-awards': Page.OUR_AWARDS,
  'our-partners': Page.OUR_PARTNERS,
  faqs: Page.FAQS,
};

const STYLE_OPTIONS: Record<SectionType, { value: string; label: string }[]> = {
  video_gallery: [
    { value: 'modern-playlist',  label: 'Modern Playlist (Featured + list)' },
    { value: 'cinematic-grid',   label: 'Cinematic Grid (hover play)' },
    { value: 'horizontal-reel',  label: 'Horizontal Carousel Reel' },
    { value: 'bento-showcase',   label: 'Bento Grid Showcase' },
  ],
  image_grid: [
    { value: 'bento',   label: 'Bento / Pinterest' },
    { value: 'masonry', label: 'Masonry (waterfall)' },
    { value: 'columns', label: 'Columns (uniform)' },
  ],
  image_slider: [
    { value: 'classic',       label: 'Classic Clean' },
    { value: 'glassmorphism', label: 'Glassmorphism' },
    { value: 'cinematic',     label: 'Cinematic 3D' },
  ],
  banner: [
    { value: 'compact',   label: 'Compact strip' },
    { value: 'cinematic', label: 'Cinematic banner' },
    { value: 'hero',      label: 'Large hero' },
  ],
  tabs: [
    { value: 'glass-pills',      label: 'Modern pills' },
    { value: 'modern-underline', label: 'Minimal underline' },
    { value: 'segmented',        label: 'Segmented control' },
  ],
  medical_support_project: [{ value: 'compact-project', label: 'Compact Project Layout' }],
};

// ─────────────────────────────────────────────
// Default form values
// ─────────────────────────────────────────────

const blankForm = (): Omit<SectionInput, 'id'> => ({
  title: '',
  type: 'video_gallery',
  page: 'home',
  slot: makeSlot('home', 'video_gallery'),
  status: 'active',
  order: 0,
  albumIds: [],
  fileIds: [],
  videoUrls: [],
  style: SECTION_TYPE_META.video_gallery.defaultStyle,
  maxItems: 12,
  loadStrategy: 'viewport',
  autoplay: true,
  playlistStyle: 'general',
  tabs: [{ id: 'all', label: 'All', videoUrls: [] }],
  autoPlayTabs: false,
  featuredUrls: [],
  visibleTabsLimit: 4,
  project: {
    eyebrow: 'Community Assistance Program', summary: 'A practical community resource with a simple request and card-download process.',
    organizationTitle: 'Program information', organizationDescription: 'Add company, partner, eligibility and usage information here.',
    benefits: ['Simple request process', 'Bilingual support', 'Printable wallet card'], coverImageUrl: '', cardFrontUrl: '', cardBackUrl: '', downloadUrl: '',
    requestButtonLabel: 'Request Card', approvalMode: 'automatic',
  },
});

// ─────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────

const Badge: React.FC<{ active: boolean }> = ({ active }) => (
  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest ${
    active ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-400'
  }`}>
    {active ? <Check size={9} /> : null}{active ? 'Active' : 'Draft'}
  </span>
);

const TypeTag: React.FC<{ type: SectionType }> = ({ type }) => (
  <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-bold text-orange-700 ring-1 ring-orange-100">
    {TYPE_ICONS[type]}
    {SECTION_TYPE_META[type].label}
  </span>
);

// ─────────────────────────────────────────────
// Album Picker (lightweight — no folder nav)
// ─────────────────────────────────────────────

const AlbumPicker: React.FC<{
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  filterType?: 'photo' | 'video';
}> = ({ selectedIds, onChange, filterType }) => {
  const [albums, setAlbums] = useState<MediaAlbumRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const type = filterType ?? 'photo';
    galleryRepository.listAlbums(type, 50).then(p => {
      setAlbums(p.items);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [filterType]);

  const toggle = (id: string) => {
    onChange(selectedIds.includes(id)
      ? selectedIds.filter(x => x !== id)
      : [...selectedIds, id]);
  };

  if (loading) return <div className="h-8 animate-pulse rounded-lg bg-slate-100" />;
  if (!albums.length) return <p className="text-xs text-slate-400">No {filterType ?? 'photo'} albums yet. Create them in Photo Gallery or Video Gallery.</p>;

  return (
    <div className="flex flex-wrap gap-2">
      {albums.map(a => {
        const sel = selectedIds.includes(a.id);
        return (
          <button
            key={a.id}
            type="button"
            onClick={() => toggle(a.id)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-all ${
              sel
                ? 'border-orange-400 bg-orange-50 text-orange-700 shadow-sm'
                : 'border-slate-200 bg-white text-slate-600 hover:border-orange-200 hover:bg-orange-50/50'
            }`}
          >
            {sel && <Check size={12} className="text-orange-500" />}
            {a.name}
            <span className="rounded bg-slate-100 px-1 py-0.5 text-[10px] text-slate-500">{a.itemCount}</span>
          </button>
        );
      })}
    </div>
  );
};

// ─────────────────────────────────────────────
// Section Form
// ─────────────────────────────────────────────

const SectionForm: React.FC<{
  initial?: PageSection | null;
  defaultPage: string;
  onSave: (input: SectionInput) => Promise<void>;
  onCancel: () => void;
  busy: boolean;
}> = ({ initial, defaultPage, onSave, onCancel, busy }) => {
  const [form, setForm] = useState<Omit<SectionInput, 'id'>>(() =>
    initial
      ? { title: initial.title, type: initial.type, page: initial.page, slot: initial.slot,
          status: initial.status, order: initial.order, albumIds: [...initial.albumIds],
          fileIds: [...initial.fileIds], videoUrls: [...initial.videoUrls],
          style: initial.style, maxItems: initial.maxItems,
          loadStrategy: initial.loadStrategy ?? 'viewport',
          autoplay: initial.autoplay !== false,
          playlistStyle: initial.playlistStyle ?? 'general',
          tabs: initial.tabs?.length ? initial.tabs : [{ id: 'all', label: 'All', videoUrls: [] }],
          autoPlayTabs: initial.autoPlayTabs ?? false,
          featuredUrls: [...(initial.featuredUrls ?? [])],
          visibleTabsLimit: initial.visibleTabsLimit ?? 4,
          project: initial.project
        }
      : { ...blankForm(), page: defaultPage, slot: makeSlot(defaultPage, 'video_gallery') }
  );

  const [urlText, setUrlText] = useState(() => (initial?.videoUrls ?? []).join('\n'));
  const [featuredUrlText, setFeaturedUrlText] = useState(() => (initial?.featuredUrls ?? []).join('\n'));
  const [activeTabId, setActiveTabId] = useState<string>('all');
  const [uploadFolders, setUploadFolders] = useState<MediaFolder[]>([]);
  const [uploadFolderSlug, setUploadFolderSlug] = useState('');
  const [assetPicker, setAssetPicker] = useState<'coverImageUrl' | 'cardFrontUrl' | 'cardBackUrl' | 'downloadUrl' | null>(null);
  const [uploadingAsset, setUploadingAsset] = useState<string | null>(null);
  
  // Track URL text per tab when editing in 'tabs' mode
  const [tabUrlMap, setTabUrlMap] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    if (initial?.tabs) {
      initial.tabs.forEach(t => { map[t.id] = (t.videoUrls || []).join('\n'); });
    }
    return map;
  });

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const handleTypeChange = (type: SectionType) => {
    setForm(prev => ({
      ...prev,
      type,
      page: type === 'medical_support_project' ? 'medical-support' : prev.page,
      slot: makeSlot(type === 'medical_support_project' ? 'medical-support' : prev.page, type),
      style: SECTION_TYPE_META[type].defaultStyle,
      albumIds: [],
    }));
  };

  const handlePageChange = (page: string) => {
    setForm(prev => ({ ...prev, page, slot: makeSlot(page, prev.type) }));
  };

  const handleSubmit = async () => {
    const urls = urlText.split(/[\n,]/).map(u => u.trim()).filter(u => /^https?:\/\//i.test(u));
    const featureds = featuredUrlText.split(/[\n,]/).map(u => u.trim()).filter(u => /^https?:\/\//i.test(u));
    
    // Process tabs if in tab mode
    const processedTabs = (form.tabs || []).map(tab => ({
      ...tab,
      videoUrls: (tabUrlMap[tab.id] || '').split(/[\n,]/).map(u => u.trim()).filter(u => /^https?:\/\//i.test(u))
    }));

    await onSave({
      ...(initial ? { id: initial.id } : {}),
      ...form,
      videoUrls: form.playlistStyle === 'tabs' ? [] : urls, // If tabs, videoUrls flat array might not be used, or we could flatten it. Keep it clean.
      featuredUrls: featureds,
      tabs: processedTabs
    });
  };

  const isVideo = form.type === 'video_gallery';
  const isMedicalProject = form.type === 'medical_support_project';
  const albumType = isVideo ? 'video' : 'photo';
  const canSave = form.title.trim().length > 0;

  useEffect(() => {
    if (!isMedicalProject) return;
    mediaService.getFolders(null).then(folders => {
      setUploadFolders(folders);
      setUploadFolderSlug(current => current || folders[0]?.slug || '');
    }).catch(() => setUploadFolders([]));
  }, [isMedicalProject]);

  const setProject = (key: string, value: unknown) => set('project', { ...(form.project ?? blankForm().project!), [key]: value });
  const uploadProjectAsset = async (file: File, key: 'coverImageUrl' | 'cardFrontUrl' | 'cardBackUrl' | 'downloadUrl') => {
    if (!uploadFolderSlug) return;
    setUploadingAsset(key);
    try { const uploaded = await mediaService.uploadFile(file, uploadFolderSlug); setProject(key, uploaded.url); }
    finally { setUploadingAsset(null); }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden animate-in fade-in slide-in-from-bottom-3 duration-300">
      {assetPicker && <MediaPicker kind={assetPicker === 'downloadUrl' ? undefined : 'photo'} onClose={() => setAssetPicker(null)} onPick={files => { setProject(assetPicker, files[0].url); setAssetPicker(null); }}/>}
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
        <h3 className="flex items-center gap-2 text-lg font-black text-slate-800">
          <LayoutTemplate size={18} className="text-orange-600" />
          {initial ? 'Edit Section' : 'New Page Section'}
        </h3>
        <button onClick={onCancel} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition-colors">
          <X size={18} />
        </button>
      </div>

      <div className="p-6 space-y-8">
        {/* ── Row 1: Basics ── */}
        <div className="grid md:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Section Title</label>
            <input
              value={form.title}
              onChange={e => set('title', e.target.value)}
              placeholder="e.g. Our Videos"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-orange-400 focus:border-orange-400 transition"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Page</label>
            <select
              value={form.page}
              onChange={e => handlePageChange(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-orange-400 appearance-none cursor-pointer"
            >
              {PAGE_OPTIONS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Status</label>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div
                onClick={() => set('status', form.status === 'active' ? 'draft' : 'active')}
                className={`relative h-5 w-9 rounded-full transition-colors ${form.status === 'active' ? 'bg-emerald-500' : 'bg-slate-300'}`}
              >
                <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${form.status === 'active' ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-sm font-bold text-slate-700">
                {form.status === 'active' ? 'Active — visible on page' : 'Draft — hidden from page'}
              </span>
            </label>
          </div>
        </div>

        {/* ── Row 2: Section Type ── */}
        <div className="space-y-3">
          <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Section Type</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {(Object.keys(SECTION_TYPE_META) as SectionType[]).map(t => {
              const meta = SECTION_TYPE_META[t];
              const sel = form.type === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTypeChange(t)}
                  className={`rounded-xl border-2 p-3 text-left transition-all ${
                    sel
                      ? 'border-orange-500 bg-orange-50 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-orange-200 hover:bg-orange-50/40'
                  }`}
                >
                  <div className={`mb-2 ${sel ? 'text-orange-600' : 'text-slate-400'}`}>{TYPE_ICONS[t]}</div>
                  <p className={`text-xs font-black ${sel ? 'text-orange-700' : 'text-slate-700'}`}>{meta.label}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400 leading-tight">{meta.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {isMedicalProject && (
          <div className="space-y-5 rounded-2xl border border-emerald-100 bg-emerald-50/30 p-5">
            <div><h4 className="text-sm font-black text-slate-800">Medical project content & card workflow</h4><p className="mt-1 text-xs text-slate-500">These fields control the Medical Support page, request form and downloadable card.</p></div>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1.5"><span className="label">Eyebrow</span><input value={form.project?.eyebrow ?? ''} onChange={e => setProject('eyebrow', e.target.value)} className="input"/></label>
              <label className="space-y-1.5"><span className="label">Request button</span><input value={form.project?.requestButtonLabel ?? ''} onChange={e => setProject('requestButtonLabel', e.target.value)} className="input"/></label>
              <label className="space-y-1.5 md:col-span-2"><span className="label">Project summary</span><textarea rows={2} value={form.project?.summary ?? ''} onChange={e => setProject('summary', e.target.value)} className="input"/></label>
              <label className="space-y-1.5"><span className="label">Information heading</span><input value={form.project?.organizationTitle ?? ''} onChange={e => setProject('organizationTitle', e.target.value)} className="input"/></label>
              <label className="space-y-1.5"><span className="label">Approval mode</span><select value={form.project?.approvalMode ?? 'automatic'} onChange={e => setProject('approvalMode', e.target.value)} className="input"><option value="automatic">Automatic download after form</option><option value="manual">Manager approval required</option></select></label>
              <label className="space-y-1.5 md:col-span-2"><span className="label">Company / program details</span><textarea rows={3} value={form.project?.organizationDescription ?? ''} onChange={e => setProject('organizationDescription', e.target.value)} className="input"/></label>
              <label className="space-y-1.5 md:col-span-2"><span className="label">Benefit lines (one per line)</span><textarea rows={3} value={(form.project?.benefits ?? []).join('\n')} onChange={e => setProject('benefits', e.target.value.split('\n').map(v => v.trim()).filter(Boolean))} className="input"/></label>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <label className="mb-4 block space-y-1.5"><span className="label">Upload destination</span><select value={uploadFolderSlug} onChange={e => setUploadFolderSlug(e.target.value)} className="input"><option value="">Select Media Manager folder</option>{uploadFolders.map(folder => <option key={folder.id} value={folder.slug}>{folder.name}</option>)}</select></label>
              <div className="grid gap-4 md:grid-cols-2">
                {([['coverImageUrl','Optional cover image','image/*'],['cardFrontUrl','Card front image','image/*'],['cardBackUrl','Card back image','image/*'],['downloadUrl','Downloadable card / PDF','image/*,.pdf']] as const).map(([key,label,accept]) => (
                  <div key={key} className="space-y-1.5"><span className="label">{label}</span><input value={form.project?.[key] ?? ''} onChange={e => setProject(key, e.target.value)} placeholder="File URL" className="input text-xs"/><button type="button" onClick={() => setAssetPicker(key)} className="mr-2 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-slate-600">Choose from library</button><label className="inline-flex cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600"><span>{uploadingAsset === key ? 'Uploading…' : 'Choose & upload file'}</span><input type="file" accept={accept} className="hidden" disabled={!uploadFolderSlug || Boolean(uploadingAsset)} onChange={e => { const file=e.target.files?.[0]; if(file) void uploadProjectAsset(file,key); e.currentTarget.value=''; }}/></label></div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ── Row 3: Style + Playlist Style + Max items ── */}
        {!isMedicalProject && <div className="grid md:grid-cols-4 gap-5">
          <div className="space-y-1.5 md:col-span-2">
            <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Display Style</label>
            <select
              value={form.style}
              onChange={e => set('style', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-orange-400 appearance-none"
            >
              {(STYLE_OPTIONS[form.type] ?? []).map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>

          {isVideo ? (
            <div className="space-y-1.5">
              <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Playlist Style</label>
              <select
                value={form.playlistStyle}
                onChange={e => set('playlistStyle', e.target.value as 'general' | 'tabs')}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-orange-400 appearance-none cursor-pointer"
              >
                <option value="general">General Style</option>
                <option value="tabs">Tab Style</option>
              </select>
            </div>
          ) : (
            <div />
          )}

          <div className="space-y-1.5">
            <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">Max Items</label>
            <input
              type="number"
              min={1}
              max={50}
              value={form.maxItems}
              onChange={e => set('maxItems', Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-orange-400"
            />
          </div>
        </div>}

        {!isMedicalProject && <div className="grid gap-4 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4 md:grid-cols-[1fr_1.5fr]">
          <label className="space-y-1.5"><span className="text-[11px] font-black uppercase tracking-widest text-indigo-700">Smart Loading</span><select value={form.loadStrategy ?? 'viewport'} onChange={e => set('loadStrategy', e.target.value as DisplayLoadStrategy)} className="w-full rounded-xl border border-indigo-100 bg-white px-4 py-3 text-sm font-medium outline-none focus:ring-2 focus:ring-orange-400"><option value="viewport">Load near the screen</option><option value="eager">Load immediately</option><option value="interaction">Load after visitor clicks</option></select></label>
          <div className="space-y-2 self-end rounded-xl border border-indigo-100 bg-white px-4 py-3">
            <b className="block text-sm text-slate-700">Allow automatic movement</b>
            <div role="group" aria-label="Page section automatic movement" className="grid grid-cols-2 rounded-lg border border-indigo-100 bg-slate-50 p-1">
              <button type="button" aria-pressed={form.autoplay === false} onClick={() => set('autoplay', false)} className={`rounded-md px-3 py-1.5 text-xs font-black transition ${form.autoplay === false ? 'bg-slate-800 text-white' : 'text-slate-500 hover:bg-white'}`}>Auto Off</button>
              <button type="button" aria-pressed={form.autoplay !== false} onClick={() => set('autoplay', true)} className={`rounded-md px-3 py-1.5 text-xs font-black transition ${form.autoplay !== false ? 'bg-emerald-600 text-white' : 'text-slate-500 hover:bg-white'}`}>Auto On</button>
            </div>
            <small className="text-slate-400">Only the active visible section moves; hover or keyboard focus pauses it.</small>
          </div>
        </div>}

        {/* ── Optional: Tab Manager ── */}
        {isVideo && form.playlistStyle === 'tabs' && (
          <div className="space-y-5 rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5 animate-in fade-in slide-in-from-top-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h4 className="flex items-center gap-2 text-sm font-black text-slate-800">
                <Layers size={15} className="text-indigo-600" />
                Tab Manager
              </h4>
              <div className="flex items-center gap-4">
                 <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
                   Auto-Play Tabs:
                   <div
                     onClick={() => set('autoPlayTabs', !form.autoPlayTabs)}
                     className={`relative h-5 w-9 rounded-full transition-colors cursor-pointer ${form.autoPlayTabs ? 'bg-indigo-500' : 'bg-slate-300'}`}
                   >
                     <div className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform ${form.autoPlayTabs ? 'translate-x-4' : 'translate-x-0.5'}`} />
                   </div>
                 </label>
                 <label className="flex items-center gap-2 text-xs font-bold text-slate-600">
                   Visible Limit:
                   <input type="number" min={1} max={20} value={form.visibleTabsLimit} onChange={e => set('visibleTabsLimit', Number(e.target.value))} className="w-14 rounded-lg border border-slate-200 px-2 py-1 outline-none text-center" />
                 </label>
              </div>
            </div>

            <div className="flex items-end gap-3">
              <div className="space-y-1.5 flex-grow">
                <label className="text-[10px] font-bold uppercase text-slate-400">Select Tab to Edit</label>
                <select
                  value={activeTabId}
                  onChange={e => setActiveTabId(e.target.value)}
                  className="w-full rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 focus:ring-indigo-400 appearance-none cursor-pointer"
                >
                  {(form.tabs || []).map(t => (
                    <option key={t.id} value={t.id}>{t.label}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => {
                  const label = window.prompt('New Tab Name:');
                  if (!label) return;
                  const id = 'tab-' + Date.now();
                  set('tabs', [...(form.tabs || []), { id, label, videoUrls: [] }]);
                  setActiveTabId(id);
                }}
                className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 transition-colors flex items-center gap-2 whitespace-nowrap"
              >
                <Plus size={16} /> Add Tab
              </button>
            </div>
            {activeTabId !== 'all' && (
              <div className="flex items-center gap-2">
                 <input
                   value={form.tabs?.find(t => t.id === activeTabId)?.label || ''}
                   onChange={e => {
                     const newTabs = (form.tabs || []).map(t => t.id === activeTabId ? { ...t, label: e.target.value } : t);
                     set('tabs', newTabs);
                   }}
                   placeholder="Tab Label"
                   className="rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-sm font-medium outline-none focus:ring-1 focus:ring-indigo-400"
                 />
                 <button
                   type="button"
                   onClick={() => {
                     if(!window.confirm('Delete this tab?')) return;
                     set('tabs', (form.tabs || []).filter(t => t.id !== activeTabId));
                     setActiveTabId('all');
                   }}
                   className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50"
                 >
                   <Trash2 size={16} />
                 </button>
              </div>
            )}
          </div>
        )}

        {/* ── Row 4: Media Sources ── */}
        {!isMedicalProject && <div className="space-y-5 rounded-2xl border border-orange-100 bg-orange-50/40 p-5">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-black text-slate-800">
              <Globe size={15} className="text-orange-600" />
              Media Sources
              <span className="text-xs font-normal text-slate-500">— add at least one</span>
            </h4>
          </div>

          {/* Featured Highlight URLs (for Video Gallery) */}
          {isVideo && (
            <div className="space-y-1.5">
              <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">
                Featured Highlight Video(s)
              </label>
              <textarea
                value={featuredUrlText}
                onChange={e => setFeaturedUrlText(e.target.value)}
                rows={2}
                placeholder="Paste the URL of the main featured video here..."
                className="w-full rounded-xl border border-orange-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-400 font-mono leading-relaxed"
              />
              <p className="text-[10px] text-slate-400">
                These videos will always appear in the large featured banner section.
              </p>
            </div>
          )}

          {/* Video URLs (General or Active Tab) */}
          {(isVideo || form.type === 'image_slider') && (
            <div className="space-y-1.5 border-t border-orange-200/50 pt-4 mt-2">
              <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">
                {isVideo 
                  ? (form.playlistStyle === 'tabs' ? `Media URLs for Tab: ${form.tabs?.find(t => t.id === activeTabId)?.label}` : 'Video / Playlist URLs (YouTube / Facebook)') 
                  : 'External Image URLs'}
              </label>
              <textarea
                value={isVideo && form.playlistStyle === 'tabs' ? (tabUrlMap[activeTabId] || '') : urlText}
                onChange={e => {
                  if (isVideo && form.playlistStyle === 'tabs') {
                    setTabUrlMap(prev => ({ ...prev, [activeTabId]: e.target.value }));
                  } else {
                    setUrlText(e.target.value);
                  }
                }}
                rows={4}
                placeholder={isVideo
                  ? 'One YouTube/Facebook video URL per line\nYou can also paste a YouTube Playlist URL (automatically fetches videos if supported)\nhttps://youtube.com/watch?v=...\nhttps://youtube.com/playlist?list=...'
                  : 'One image URL per line\nhttps://...'}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-orange-400 font-mono leading-relaxed"
              />
              <p className="text-[10px] text-slate-400">
                {isVideo
                  ? 'Paste video or playlist URLs directly. You can use standard video URLs or playlist links.'
                  : 'HTTPS URLs only.'}
              </p>
            </div>
          )}

          {/* Album picker */}
          <div className="space-y-2">
            <label className="text-[11px] font-black uppercase tracking-widest text-slate-400">
              {albumType === 'video' ? 'Video Albums (from Media Manager)' : 'Photo Albums (from Media Manager)'}
            </label>
            <AlbumPicker
              selectedIds={form.albumIds}
              onChange={ids => set('albumIds', ids)}
              filterType={albumType}
            />
            {form.albumIds.length > 0 && (
              <p className="text-[10px] text-emerald-600 font-bold">
                ✓ {form.albumIds.length} album{form.albumIds.length > 1 ? 's' : ''} selected
              </p>
            )}
          </div>
        </div>}

        {/* Slot info */}
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-500 flex items-center gap-2">
          <BookOpen size={13} className="text-slate-400 shrink-0" />
          <span>Slot key: <code className="font-mono font-bold text-slate-700">{form.slot}</code> — this identifies where on the page this section appears.</span>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50 px-6 py-4">
        <button
          onClick={onCancel}
          className="px-5 py-2.5 text-sm font-bold text-slate-500 hover:text-slate-700 transition-colors"
        >
          Cancel
        </button>
        <button
          onClick={handleSubmit}
          disabled={busy || !canSave}
          className="flex items-center gap-2 rounded-xl bg-orange-600 px-6 py-2.5 text-sm font-black text-white shadow-md shadow-orange-200 hover:bg-orange-700 disabled:opacity-50 transition-all hover:-translate-y-0.5 hover:shadow-lg"
        >
          {busy ? (
            <div className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
          ) : (
            <Save size={15} />
          )}
          {initial ? 'Save Changes' : 'Create Section'}
        </button>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// Section Card (list item)
// ─────────────────────────────────────────────

const SectionCard: React.FC<{
  section: PageSection;
  onEdit: () => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}> = ({ section, onEdit, onDelete, onDuplicate, onMoveUp, onMoveDown }) => (
  <article className="group relative flex flex-col sm:flex-row items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:shadow-md transition-all duration-200">
    {/* Left accent bar */}
    <div className={`absolute left-0 top-0 bottom-0 w-1.5 rounded-l-2xl ${section.status === 'active' ? 'bg-orange-500' : 'bg-slate-200'}`} />

    {/* Icon */}
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 ml-2">
      {TYPE_ICONS[section.type]}
    </div>

    {/* Info */}
    <div className="flex-1 min-w-0">
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <h3 className="text-base font-black text-slate-900 truncate">{section.title}</h3>
        <Badge active={section.status === 'active'} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <TypeTag type={section.type} />
        <span className="text-slate-300">·</span>
        <span className="font-bold text-slate-600">{PAGE_LABELS[section.page] ?? section.page}</span>
        <span className="text-slate-300">·</span>
        <span className="font-mono text-slate-400">slot: {section.slot}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-[10px] font-bold text-slate-400">
        {section.albumIds.length > 0 && <span className="rounded bg-slate-100 px-2 py-0.5">{section.albumIds.length} album{section.albumIds.length > 1 ? 's' : ''}</span>}
        {section.videoUrls.length > 0 && <span className="rounded bg-slate-100 px-2 py-0.5">{section.videoUrls.length} URL{section.videoUrls.length > 1 ? 's' : ''}</span>}
        {section.fileIds.length > 0 && <span className="rounded bg-slate-100 px-2 py-0.5">{section.fileIds.length} file{section.fileIds.length > 1 ? 's' : ''}</span>}
        {section.style && <span className="rounded bg-orange-50 px-2 py-0.5 text-orange-600">{section.style}</span>}
      </div>
    </div>

    {/* Actions */}
    <div className="flex items-center gap-1">
      <div className="flex flex-col gap-0.5 mr-1">
        <button onClick={onMoveUp} disabled={!onMoveUp} className="rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-0 transition-colors">
          <ChevronUp size={14} />
        </button>
        <button onClick={onMoveDown} disabled={!onMoveDown} className="rounded p-1 text-slate-300 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-0 transition-colors">
          <ChevronDown size={14} />
        </button>
      </div>
      <button onClick={onEdit} className="rounded-lg border border-transparent p-2.5 text-slate-400 hover:border-orange-100 hover:bg-orange-50 hover:text-orange-600 transition-colors" title="Edit">
        <Edit3 size={16} />
      </button>
      <button onClick={onDuplicate} className="rounded-lg border border-transparent p-2.5 text-slate-400 hover:border-indigo-100 hover:bg-indigo-50 hover:text-indigo-600 transition-colors" title="Duplicate">
        <Copy size={16} />
      </button>
      <button onClick={onDelete} className="rounded-lg border border-transparent p-2.5 text-slate-400 hover:border-rose-100 hover:bg-rose-50 hover:text-rose-600 transition-colors" title="Delete">
        <Trash2 size={16} />
      </button>
    </div>
  </article>
);

type HomeStructureItem = {
  id: string;
  sectionCode: string;
  title: string;
  source: 'Main Gadgets' | 'Smart Sections';
  order: number;
  gadgetCode: string;
  gadgetId: string;
  gadgetInstanceId?: string;
  gadgetTitle: string;
  gadgetCategory: HomeGadgetCategory;
  sourceKey: string;
  adminLocation: string;
  placement?: string;
  componentName: string;
  sectionType: string;
  visible: boolean;
  height: string;
  maxWidth: string;
  padding: string;
  backgroundColor: string;
  layout: SectionLayout;
  separator: SectionSeparator;
  subSections: SectionSeparator[];
  builderManaged: boolean;
  builderDraft: boolean;
  note: string;
};

type HomeGadgetHealth = {
  state: 'checking' | 'ready' | 'missing';
  label: string;
};

const HOME_GADGET_GROUPS = HOME_GADGET_CATALOG.reduce(
  (groups, gadget) => {
    (groups[gadget.category] ??= []).push(gadget);
    return groups;
  },
  {} as Record<HomeGadgetCategory, Array<(typeof HOME_GADGET_CATALOG)[number]>>,
);

const mapLayoutSection = (section: LayoutPageSection): HomeStructureItem => {
  const gadget = getHomeGadget(section.gadgetId)
    ?? getHomeGadgetByComponent(section.componentName)
    ?? HOME_GADGET_CATALOG[0];
  const legacySeparator = normalizeSectionSeparator(section.separator);
  const subSections = Array.isArray(section.subSections)
    ? section.subSections.map(normalizeSectionSeparator)
    : legacySeparator.enabled ? [legacySeparator] : [];
  return {
    id: section.id,
    sectionCode: section.sectionCode || section.id.toUpperCase(),
    title: section.title,
    source: gadget.source,
    order: section.order,
    gadgetCode: gadget.codePrefix,
    gadgetId: gadget.id,
    gadgetInstanceId: section.gadgetInstanceId,
    gadgetTitle: gadget.title,
    gadgetCategory: gadget.category,
    sourceKey: gadget.sourceKey,
    adminLocation: gadget.adminLocation,
    placement: gadget.placement,
    componentName: gadget.componentName,
    sectionType: gadget.sectionType,
    visible: section.visible,
    height: section.height,
    maxWidth: section.maxWidth,
    padding: section.padding,
    backgroundColor: String(section.backgroundColor),
    layout: normalizeSectionLayout(section.layout),
    separator: subSections[0] ?? legacySeparator,
    subSections,
    builderManaged: section.builderManaged === true,
    builderDraft: section.builderDraft === true,
    note: gadget.note,
  };
};

const buildHomeStructure = (layoutSections: LayoutPageSection[]): HomeStructureItem[] => {
  return layoutSections.map(mapLayoutSection).sort((a, b) => a.order - b.order);
};

type GadgetInstanceOption = {
  id: string;
  code: string;
  name: string;
  status: 'active' | 'inactive' | 'built-in';
};

const CompactNumberControl: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}> = ({ label, value, min, max, onChange }) => {
  const commit = (next: number) => onChange(Math.min(max, Math.max(min, Math.round(next))));
  return (
    <label className="flex h-7 items-center overflow-hidden rounded border border-slate-200 bg-white text-[8px] font-black uppercase text-slate-400">
      <span className="px-1.5">{label}</span>
      <button type="button" onClick={() => commit(value - 1)} className="h-full w-5 border-l border-slate-200 text-slate-500 hover:bg-slate-50" aria-label={`Decrease ${label}`}>−</button>
      <input
        key={`${label}-${value}`}
        type="number"
        min={min}
        max={max}
        defaultValue={value}
        onBlur={event => commit(Number(event.currentTarget.value))}
        className="h-full w-10 border-x border-slate-200 text-center text-[9px] font-black text-slate-700 outline-none"
      />
      <button type="button" onClick={() => commit(value + 1)} className="h-full w-5 text-slate-500 hover:bg-slate-50" aria-label={`Increase ${label}`}>+</button>
    </label>
  );
};

const PageGadgetCard: React.FC<{
  slot: HomeStructureItem;
  sectionNumber: number;
  expanded: boolean;
  onToggle: () => void;
  getInstances: (slot: HomeStructureItem) => GadgetInstanceOption[];
  getHealth: (slot: HomeStructureItem) => HomeGadgetHealth;
  onCommit: (draft: HomeStructureItem) => Promise<HomeStructureItem | null>;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDuplicate: () => void;
}> = ({
  slot,
  sectionNumber,
  expanded,
  onToggle,
  getInstances,
  getHealth,
  onCommit,
  onMoveUp,
  onMoveDown,
  onDuplicate,
}) => {
  const [layoutOpen, setLayoutOpen] = useState(false);
  const [draft, setDraft] = useState<HomeStructureItem>(() => (
    slot.builderDraft ? { ...slot, visible: true } : slot
  ));
  const [dirty, setDirty] = useState(slot.builderDraft);
  const [saving, setSaving] = useState(false);
  const updateDraft = (updates: Partial<HomeStructureItem>) => {
    setDraft(current => ({ ...current, ...updates }));
    setDirty(true);
  };
  const updateLayout = (updates: Partial<SectionLayout>) => {
    setDraft(current => ({
      ...current,
      layout: normalizeSectionLayout({ ...current.layout, ...updates, gapAfter: 0 }),
    }));
    setDirty(true);
  };
  const instances = getInstances(draft);
  const health = getHealth(draft);
  const slotSignature = JSON.stringify(slot);

  useEffect(() => {
    if (dirty || saving) return;
    setDraft(slot);
  }, [slotSignature, dirty, saving]);

  const commitDraft = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    try {
      const saved = await onCommit(draft);
      if (!saved) return;
      setDraft(saved);
      setDirty(false);
    } finally {
      setSaving(false);
    }
  };

  return (
  <article className={`overflow-hidden rounded-md border bg-white ${expanded ? 'border-slate-300 shadow-sm' : 'border-slate-200'}`}>
    <div className="flex h-9 items-center gap-1 px-1.5">
      <button type="button" onClick={onToggle} aria-expanded={expanded} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
        <span className="truncate text-[11px] font-black text-slate-900">Section {sectionNumber}</span>
        <span className="truncate text-[9px] font-bold text-slate-400">· {draft.gadgetTitle}</span>
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${health.state === 'ready' ? 'bg-emerald-500' : health.state === 'missing' ? 'bg-rose-400' : 'bg-slate-300'}`} title={health.label} />
      </button>
      <button type="button" onClick={onMoveUp} disabled={!onMoveUp} title="Move up" className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20"><ChevronUp size={12}/></button>
      <button type="button" onClick={onMoveDown} disabled={!onMoveDown} title="Move down" className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-20"><ChevronDown size={12}/></button>
      <button type="button" onClick={onDuplicate} title="Duplicate section" className="p-1 text-slate-400 hover:text-slate-700"><Copy size={12}/></button>
      {expanded && (
        <button type="button" onClick={() => setLayoutOpen(value => !value)} className={`h-6 rounded px-2 text-[8px] font-black uppercase ${layoutOpen ? 'bg-orange-50 text-orange-700' : 'bg-slate-50 text-slate-500'}`}>
          Layout
        </button>
      )}
      {(expanded || dirty) && (
        <button
          type="button"
          onClick={commitDraft}
          disabled={!dirty || saving}
          className={`h-6 rounded px-2 text-[8px] font-black uppercase ${
            dirty && !saving ? 'bg-orange-600 text-white hover:bg-orange-700' : 'bg-slate-100 text-slate-300'
          }`}
        >
          {saving ? 'Saving' : slot.builderDraft ? 'Save' : 'Update'}
        </button>
      )}
      <button type="button" onClick={() => updateDraft({ visible: !draft.visible })} className={`h-6 rounded px-2 text-[8px] font-black uppercase ${draft.visible ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>{draft.visible ? 'Visible' : 'Hidden'}</button>
      <button type="button" onClick={onToggle} title={expanded ? 'Collapse' : 'Expand'} className="p-1 text-slate-400">{expanded ? <ChevronUp size={13}/> : <ChevronDown size={13}/>}</button>
    </div>

    {expanded && (
      <div className="border-t border-slate-100 p-1.5">
        <div className="grid gap-1 md:grid-cols-2 xl:grid-cols-[1fr_1.35fr_9rem]">
          <select
            aria-label={`Gadget for section ${sectionNumber}`}
            value={draft.gadgetId}
            onChange={event => {
              const gadget = getHomeGadget(event.currentTarget.value);
              if (!gadget) return;
              updateDraft({
                gadgetId: gadget.id,
                gadgetInstanceId: undefined,
                gadgetTitle: gadget.title,
                gadgetCategory: gadget.category,
                gadgetCode: gadget.codePrefix,
                source: gadget.source,
                sourceKey: gadget.sourceKey,
                adminLocation: gadget.adminLocation,
                placement: gadget.placement,
                componentName: gadget.componentName,
                sectionType: gadget.sectionType,
                note: gadget.note,
              });
            }}
            className="h-7 min-w-0 rounded border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700 outline-none focus:border-orange-400"
          >
            {(Object.entries(HOME_GADGET_GROUPS) as Array<[HomeGadgetCategory, typeof HOME_GADGET_GROUPS[HomeGadgetCategory]]>).map(([category, gadgets]) => (
              <optgroup key={category} label={category}>
                {gadgets.map(gadget => <option key={gadget.id} value={gadget.id}>{gadget.title}</option>)}
              </optgroup>
            ))}
          </select>
          {draft.gadgetCategory === 'Main Gadgets' ? (
            <select
              aria-label={`Saved ${draft.gadgetTitle} for section ${sectionNumber}`}
              value={draft.gadgetInstanceId || ''}
              onChange={event => updateDraft({ gadgetInstanceId: event.currentTarget.value || undefined })}
              className="h-7 min-w-0 rounded border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700 outline-none focus:border-orange-400"
            >
              <option value="">Default instance</option>
              {instances.map(instance => (
                <option key={instance.id} value={instance.id}>{instance.code} · {instance.name}{instance.status === 'inactive' ? ' · Draft' : ''}</option>
              ))}
            </select>
          ) : <span className="flex h-7 items-center truncate rounded bg-slate-50 px-2 text-[9px] font-bold text-slate-400">Built-in gadget</span>}
          <select
            aria-label={`Layout mode for section ${sectionNumber}`}
            value={draft.layout.mode}
            onChange={event => updateLayout({ mode: event.currentTarget.value as SectionLayoutMode })}
            className="h-7 rounded border border-slate-200 bg-white px-2 text-[9px] font-black text-slate-700"
          >
            <option value="section-width">Section frame</option>
            <option value="gadget-full-width">Gadget full width</option>
          </select>
        </div>

        <div className={`grid transition-[grid-template-rows,opacity] duration-200 ${layoutOpen ? 'mt-1 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
          <div className="overflow-hidden">
            <div className="flex min-w-0 flex-wrap items-center gap-1 rounded border border-slate-100 bg-slate-50/70 p-1">
              {draft.layout.mode === 'section-width' && ([
                ['widthPercent', 'Width', draft.layout.widthPercent, 1, 100],
                ['gutterX', 'Gutter', draft.layout.gutterX, 0, 160],
                ['paddingX', 'Pad X', draft.layout.paddingX, 0, 400],
                ['paddingTop', 'Pad T', draft.layout.paddingTop, 0, 400],
                ['paddingBottom', 'Pad B', draft.layout.paddingBottom, 0, 400],
              ] as Array<[keyof SectionLayout, string, number, number, number]>).map(([key, label, value, min, max]) => (
                <CompactNumberControl key={key} label={label} value={value} min={min} max={max} onChange={next => updateLayout({ [key]: next })} />
              ))}
              <label className="flex h-7 items-center rounded border border-slate-200 bg-white px-1.5 text-[8px] font-black uppercase text-slate-400">
                Min H
                <input value={draft.layout.minHeight} onChange={event => updateLayout({ minHeight: event.currentTarget.value })} className="ml-1 h-5 w-14 rounded border border-slate-200 px-1 text-[9px] font-black normal-case text-slate-700" />
              </label>
              <select aria-label="Section overflow" value={draft.layout.overflow} onChange={event => updateLayout({ overflow: event.currentTarget.value as SectionLayout['overflow'] })} className="h-7 w-20 rounded border border-slate-200 bg-white px-1 text-[9px] font-bold text-slate-700">
                <option value="visible">Visible</option><option value="hidden">Hidden</option><option value="auto">Auto</option>
              </select>
              <select aria-label="Section maximum width" value={draft.maxWidth} onChange={event => updateDraft({ maxWidth: event.currentTarget.value })} className="h-7 w-20 rounded border border-slate-200 bg-white px-1 text-[9px] font-bold text-slate-700">
                <option value="full">Full</option><option value="1440px">1440</option><option value="1280px">1280</option><option value="1024px">1024</option><option value="768px">768</option>
              </select>
              <label className="flex h-7 items-center gap-1 rounded border border-slate-200 bg-white px-1.5 text-[8px] font-black uppercase text-slate-400">
                BG
                <input type="color" value={/^#[0-9a-f]{6}$/i.test(draft.backgroundColor) ? draft.backgroundColor : '#ffffff'} onChange={event => updateDraft({ backgroundColor: event.currentTarget.value })} className="h-5 w-7 rounded border-0 bg-transparent p-0" />
              </label>
              <span className="ml-auto truncate px-1 text-[8px] font-bold text-slate-400">{draft.sectionCode}</span>
            </div>
          </div>
        </div>
      </div>
    )}
  </article>
  );
};

const AfterSectionControl: React.FC<{
  sectionTitle: string;
  subSectionNumber: number;
  separator: SectionSeparator;
  expanded: boolean;
  onToggle: () => void;
  onUpdate: (updates: Partial<SectionSeparator>) => void;
  onRemove: () => void;
}> = ({ sectionTitle, subSectionNumber, separator, expanded, onToggle, onUpdate, onRemove }) => {
  const [codeColumns, setCodeColumns] = useState(separator.codeColumns);
  const [activeCodeColumn, setActiveCodeColumn] = useState(0);
  const [showCustomCss, setShowCustomCss] = useState(false);
  const [draftPreview, setDraftPreview] = useState<{
    columnId: string;
    html: string;
    customCss: string;
  } | null>(null);

  useEffect(() => {
    setCodeColumns(separator.codeColumns);
    setActiveCodeColumn(current => Math.min(current, separator.columns - 1));
  }, [separator.codeColumns, separator.columns]);

  useEffect(() => {
    setDraftPreview(null);
  }, [activeCodeColumn]);

  const activeColumn = codeColumns[activeCodeColumn] ?? codeColumns[0];
  const updateActiveColumn = (updates: Partial<(typeof codeColumns)[number]>) => {
    setCodeColumns(current => current.map((column, index) => (
      index === activeCodeColumn ? { ...column, ...updates } : column
    )));
  };

  const status = !separator.enabled
    ? `Sub-section ${subSectionNumber}`
    : separator.kind === 'space'
      ? `Space · ${separator.size}px`
      : separator.kind === 'divider'
        ? 'Divider'
        : `Code · ${separator.columns} col${separator.columns > 1 ? 's' : ''}`;

  return (
    <div className="relative">
      <div className="flex h-4 items-center gap-1" aria-label={`Sub-section after ${sectionTitle}`}>
        <span className="h-px flex-1 bg-slate-200" />
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={expanded}
          className={`inline-flex h-4 items-center gap-1 rounded-full border px-1.5 text-[7px] font-black uppercase tracking-wide transition ${
            separator.enabled
              ? 'border-orange-200 bg-orange-50 text-orange-700'
              : 'border-slate-200 bg-white text-slate-400 hover:border-orange-200 hover:text-orange-600'
          }`}
        >
          <Plus size={9} className={expanded ? 'rotate-45' : ''} />
          {status}
        </button>
        <span className="h-px flex-1 bg-slate-200" />
      </div>

      {expanded && (
        <div className="mt-0.5 rounded-md border border-orange-100 bg-white p-1">
          <div className="flex min-w-0 flex-wrap items-center gap-1">
            <select
              aria-label="Sub-section type"
              value={separator.enabled ? separator.kind : 'none'}
              onChange={event => {
                const kind = event.currentTarget.value;
                if (kind === 'none') onUpdate({ enabled: false });
                else onUpdate({ enabled: true, kind: kind as SectionSeparator['kind'] });
              }}
              className="h-7 w-28 rounded border border-slate-200 bg-white px-1.5 text-[10px] font-bold text-slate-700"
            >
              <option value="none">None</option>
              <option value="space">Space</option>
              <option value="divider">Divider</option>
              <option value="code">Code</option>
            </select>
            <button type="button" onClick={onRemove} className="ml-auto h-7 rounded border border-rose-100 px-2 text-[9px] font-black text-rose-500 hover:bg-rose-50">
              Remove
            </button>

            {separator.enabled && separator.kind === 'space' && (
              <label className="inline-flex h-7 items-center gap-1 rounded border border-slate-200 px-1.5 text-[9px] font-bold text-slate-500">
                Height
                <input
                  aria-label="Space in pixels"
                  type="number"
                  min="1"
                  max="100"
                  defaultValue={separator.size}
                  onBlur={event => onUpdate({ size: Number(event.currentTarget.value) })}
                  className="h-5 w-12 rounded border border-slate-200 px-1 text-[10px] font-black text-slate-700"
                />
                px
              </label>
            )}

            {separator.enabled && separator.kind === 'divider' && (
              <span className="text-[9px] font-bold text-slate-400">Simple 1px divider</span>
            )}

            {separator.enabled && separator.kind === 'code' && (
              <>
                <select
                  aria-label="Code columns"
                  value={separator.columns}
                  onChange={event => {
                    const columns = Number(event.currentTarget.value) as SectionSeparator['columns'];
                    const normalized = normalizeSectionSeparator({ ...separator, columns, codeColumns });
                    setCodeColumns(normalized.codeColumns);
                    setActiveCodeColumn(current => Math.min(current, columns - 1));
                    onUpdate({
                      columns,
                      codeColumns: normalized.codeColumns,
                      html: normalized.codeColumns[0]?.html ?? '',
                      customCss: normalized.codeColumns[0]?.customCss ?? '',
                    });
                  }}
                  className="h-7 w-20 rounded border border-slate-200 bg-white px-1.5 text-[10px] font-bold text-slate-700"
                >
                  <option value="1">1 column</option>
                  <option value="2">2 columns</option>
                  <option value="3">3 columns</option>
                  <option value="4">4 columns</option>
                </select>
                <div className="flex h-7 items-center overflow-hidden rounded border border-slate-200">
                  {codeColumns.map((column, index) => (
                    <button
                      key={column.id}
                      type="button"
                      onClick={() => {
                        setActiveCodeColumn(index);
                        setShowCustomCss(false);
                      }}
                      className={`h-full min-w-7 border-r border-slate-200 px-1.5 text-[9px] font-black last:border-r-0 ${
                        activeCodeColumn === index
                          ? 'bg-slate-900 text-white'
                          : column.html.trim()
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-white text-slate-400'
                      }`}
                      aria-label={`Edit code column ${index + 1}`}
                    >
                      {index + 1}
                    </button>
                  ))}
                </div>
                <span className="min-w-0 flex-1 truncate text-[9px] font-black uppercase tracking-wide text-slate-500">
                  Column {activeCodeColumn + 1} · HTML/CSS/JS
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!activeColumn) return;
                    setDraftPreview({
                      columnId: activeColumn.id,
                      html: activeColumn.html,
                      customCss: activeColumn.customCss,
                    });
                  }}
                  disabled={!activeColumn?.html.trim() && !activeColumn?.customCss.trim()}
                  className="h-7 rounded border border-emerald-200 bg-emerald-50 px-2 text-[9px] font-black text-emerald-700 hover:bg-emerald-100 disabled:border-slate-200 disabled:bg-white disabled:text-slate-300"
                >
                  View
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomCss(value => !value)}
                  className={`h-7 rounded border px-2 text-[9px] font-black ${
                    showCustomCss || activeColumn?.customCss ? 'border-sky-200 bg-sky-50 text-sky-700' : 'border-slate-200 text-slate-500'
                  }`}
                >
                  CSS{activeColumn?.customCss ? ' •' : ''}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = codeColumns.map((column, index) => (
                      index === activeCodeColumn ? { ...column, html: '', customCss: '' } : column
                    ));
                    setCodeColumns(next);
                    setDraftPreview(null);
                    setShowCustomCss(false);
                    const hasCode = next.some(column => column.html.trim());
                    onUpdate({
                      codeColumns: next,
                      html: next[0]?.html ?? '',
                      customCss: next[0]?.customCss ?? '',
                      enabled: hasCode,
                    });
                  }}
                  disabled={!activeColumn?.html && !activeColumn?.customCss}
                  className="h-7 rounded border border-slate-200 px-2 text-[9px] font-black text-slate-500 disabled:opacity-30"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const hasCode = codeColumns.some(column => column.html.trim().length > 0);
                    if (!hasCode) setShowCustomCss(false);
                    onUpdate({
                      codeColumns,
                      html: codeColumns[0]?.html ?? '',
                      customCss: codeColumns[0]?.customCss ?? '',
                      enabled: hasCode,
                    });
                  }}
                  className="h-7 rounded bg-orange-600 px-2.5 text-[9px] font-black text-white hover:bg-orange-700"
                >
                  Apply
                </button>
              </>
            )}
          </div>

          {separator.enabled && separator.kind === 'code' && (
            <>
              <div className="mt-1 grid grid-cols-1 gap-1 lg:grid-cols-2">
                <textarea
                  aria-label={`Code document column ${activeCodeColumn + 1}`}
                  value={activeColumn?.html ?? ''}
                  maxLength={50_000}
                  onChange={event => updateActiveColumn({ html: event.currentTarget.value })}
                  spellCheck={false}
                  placeholder={'<div>...</div>  <style>...</style>  <script>...</script>'}
                  className="h-36 w-full resize-y rounded border border-slate-200 bg-slate-950 p-2 font-mono text-[11px] font-medium leading-5 text-emerald-300 outline-none focus:border-orange-400"
                />
                <div
                  aria-label={`Draft preview column ${activeCodeColumn + 1}`}
                  className="h-36 overflow-auto rounded border border-slate-200 bg-white"
                >
                  {draftPreview?.columnId === activeColumn?.id && (
                    <SandboxedSectionCode
                      html={draftPreview.html}
                      customCss={draftPreview.customCss}
                      title={`Draft preview column ${activeCodeColumn + 1}`}
                    />
                  )}
                </div>
              </div>
              {showCustomCss && (
                <textarea
                  aria-label="Optional custom CSS"
                  value={activeColumn?.customCss ?? ''}
                  maxLength={20_000}
                  onChange={event => updateActiveColumn({ customCss: event.currentTarget.value })}
                  spellCheck={false}
                  placeholder="Optional final CSS override"
                  className="mt-1 h-24 w-full resize-y rounded border border-slate-200 bg-slate-950 p-2 font-mono text-[11px] font-medium leading-5 text-sky-300 outline-none focus:border-orange-400"
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────
// Main Manager
// ─────────────────────────────────────────────

interface Props {
  notify?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

export const PageSectionManager: React.FC<Props> = ({ notify }) => {
  const send = notify ?? ((m: string) => console.log(m));

  const [sections, setSections] = useState<PageSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<PageSection | null>(null);
  const [busy, setBusy] = useState(false);
  const [pageCategory, setPageCategory] = useState<PageCategoryId>('main');
  const [filterPage, setFilterPage] = useState<string>('home');
  const [error, setError] = useState<string | null>(null);
  const [pageStructure, setPageStructure] = useState<HomeStructureItem[]>(() => (
    buildHomeStructure(sectionService.getPageBuilderSections(Page.HOME))
  ));
  const [expandedSlotId, setExpandedSlotId] = useState<string | null>(null);
  const [expandedSubSectionId, setExpandedSubSectionId] = useState<string | null>(null);
  const [gadgetDisplays, setGadgetDisplays] = useState<GalleryDisplayRecord[] | null>(null);
  const [teamGadgetGroups, setTeamGadgetGroups] = useState<TeamTabGroup[] | null>(null);
  const [postGadgetInstances, setPostGadgetInstances] = useState<PostGadgetConfig[] | null>(null);
  const [projectGadgetInstances, setProjectGadgetInstances] = useState<ProjectGadgetConfig[] | null>(null);
  const activePageCategory = PAGE_CATEGORIES.find(category => category.id === pageCategory) ?? PAGE_CATEGORIES[0];
  const activePageId = PAGE_VALUE_TO_PAGE[filterPage] ?? Page.HOME;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const all = await pageSectionService.listAll();
      setSections(all);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load sections';
      setError(msg);
      send(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const refresh = () => {
      if (!mounted) return;
      setPageStructure(buildHomeStructure(sectionService.getPageBuilderSections(activePageId)));
    };
    sectionService.initialize().then(() => {
      refresh();
    }).catch(() => undefined);
    const unsubscribe = sectionService.subscribe(refresh);
    return () => { mounted = false; unsubscribe(); };
  }, [activePageId]);

  useEffect(() => {
    const refreshProjectGadgets = () => {
      projectGadgetService.list().then(setProjectGadgetInstances).catch(() => setProjectGadgetInstances([]));
    };
    void refreshProjectGadgets();
    window.addEventListener(projectGadgetChangeEvent, refreshProjectGadgets);
    return () => window.removeEventListener(projectGadgetChangeEvent, refreshProjectGadgets);
  }, []);

  useEffect(() => {
    const refreshPostGadgets = () => {
      postGadgetEngine.list().then(setPostGadgetInstances).catch(() => setPostGadgetInstances([]));
    };
    refreshPostGadgets();
    window.addEventListener(postGadgetChangeEvent, refreshPostGadgets);
    return () => window.removeEventListener(postGadgetChangeEvent, refreshPostGadgets);
  }, []);

  useEffect(() => {
    const refreshTeamHealth = () => {
      setTeamGadgetGroups(contentService.getTeamTabGroups());
    };

    contentService.initialize().then(refreshTeamHealth).catch(() => setTeamGadgetGroups([]));
    const unsubscribeContent = contentService.subscribe(refreshTeamHealth);
    const unsubscribeDisplays = galleryRepository.subscribeDisplays(
      displays => setGadgetDisplays(displays),
      () => setGadgetDisplays([]),
    );

    return () => {
      unsubscribeContent();
      unsubscribeDisplays();
    };
  }, []);

  const getHomeGadgetInstances = (slot: HomeStructureItem): GadgetInstanceOption[] => {
    const gadget = getHomeGadget(slot.gadgetId);
    if (!gadget) return [];
    if (gadget.displayKind) {
      const displays = gadgetDisplays ?? [];
      return displays
        .filter(display => display.kind === gadget.displayKind)
        .sort((a, b) => getDisplayInstanceCode(a, displays).localeCompare(getDisplayInstanceCode(b, displays)))
        .map(display => ({
          id: display.id,
          code: getDisplayInstanceCode(display, displays),
          name: display.name,
          status: display.status,
        }));
    }
    if (gadget.id === 'our-team') {
      const groups = [...(teamGadgetGroups ?? [])].sort((a, b) => a.id.localeCompare(b.id));
      return groups.map((group, index) => ({
        id: group.id,
        code: group.instanceCode || formatGadgetInstanceCode(gadget.codePrefix, index + 1),
        name: group.name,
        status: group.displayLocation === 'none' ? 'inactive' : 'active',
      }));
    }
    if (gadget.id === 'post-grid') {
      return [...(postGadgetInstances ?? [])]
        .sort((a, b) => a.instanceCode.localeCompare(b.instanceCode))
        .map(item => ({ id: item.id, code: item.instanceCode, name: item.name, status: item.status }));
    }
    if (gadget.id === 'action-project') {
      return [...(projectGadgetInstances ?? [])]
        .sort((a, b) => a.instanceCode.localeCompare(b.instanceCode))
        .map(item => ({ id: item.id, code: item.instanceCode, name: item.name, status: item.status }));
    }
    return [];
  };

  const getHomeGadgetHealth = (slot: HomeStructureItem): HomeGadgetHealth => {
    const gadget = getHomeGadget(slot.gadgetId);
    if (gadget?.displayKind) {
      if (!gadgetDisplays) return { state: 'checking', label: 'Checking' };
      const display = slot.gadgetInstanceId
        ? gadgetDisplays.find(item => item.id === slot.gadgetInstanceId && item.kind === gadget.displayKind)
        : gadgetDisplays.find(item => item.placement === slot.placement && item.kind === gadget.displayKind && item.status === 'active');
      if (!display) return { state: 'missing', label: 'No instance' };
      return display.status === 'active'
        ? { state: 'ready', label: 'Published' }
        : { state: 'missing', label: 'Draft' };
    }
    if (slot.gadgetId === 'our-team') {
      if (teamGadgetGroups === null) return { state: 'checking', label: 'Checking' };
      const groups = slot.gadgetInstanceId
        ? teamGadgetGroups.filter(group => group.id === slot.gadgetInstanceId)
        : teamGadgetGroups.filter(group => group.displayLocation === 'home' || group.displayLocation === 'both');
      return groups.some(group => group.tabs.some(tab => tab.memberIds.length > 0))
        ? { state: 'ready', label: 'Configured' }
        : { state: 'missing', label: 'Needs team tabs' };
    }
    if (slot.gadgetId === 'post-grid') {
      if (postGadgetInstances === null) return { state: 'checking', label: 'Checking' };
      const instance = slot.gadgetInstanceId
        ? postGadgetInstances.find(item => item.id === slot.gadgetInstanceId)
        : postGadgetInstances.find(item => item.status === 'active');
      if (!instance) return { state: 'missing', label: 'No instance' };
      return instance.status === 'active'
        ? { state: 'ready', label: 'Session ready' }
        : { state: 'missing', label: 'Inactive' };
    }
    if (slot.gadgetId === 'action-project') {
      if (projectGadgetInstances === null) return { state: 'checking', label: 'Checking' };
      const instance = slot.gadgetInstanceId
        ? projectGadgetInstances.find(item => item.id === slot.gadgetInstanceId)
        : projectGadgetInstances.find(item => item.status === 'active');
      if (!instance) return { state: 'missing', label: 'No instance' };
      return instance.status === 'active'
        ? { state: 'ready', label: 'Published' }
        : { state: 'missing', label: 'Inactive' };
    }
    return { state: 'ready', label: 'Built-in' };
  };

  const createPageSectionIdentity = () => {
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase();
    const pageToken = filterPage.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'page';
    return {
      id: `${pageToken}-section-${token.toLowerCase()}`,
      sectionCode: `${pageToken.toUpperCase()}-SECTION-${token}`,
    };
  };

  const handleAddPageSection = (afterSectionId?: string) => {
    const identity = createPageSectionIdentity();
    const gadget = HOME_GADGET_CATALOG[0];
    const pageConfig = sectionService.getPageConfig(activePageId);
    const order = (pageConfig?.sections.reduce((highest, section) => Math.max(highest, section.order), 0) ?? 0) + 1;
    const sectionNumber = afterSectionId
      ? pageStructure.findIndex(section => section.id === afterSectionId) + 2
      : pageStructure.length + 1;
    sectionService.addSection(activePageId, {
      ...identity,
      pageId: activePageId,
      sectionType: gadget.sectionType,
      title: `Section ${sectionNumber}`,
      order,
      visible: false,
      height: 'auto',
      maxWidth: 'full',
      padding: 'none',
      backgroundColor: 'white',
      componentName: gadget.componentName,
      contentKeys: [],
      gadgetId: gadget.id,
      builderManaged: true,
      builderDraft: true,
      layout: normalizeSectionLayout(),
      separator: normalizeSectionSeparator(),
      subSections: [],
    });
    if (afterSectionId) {
      const nextIds = pageStructure.map(section => section.id);
      const afterIndex = nextIds.indexOf(afterSectionId);
      nextIds.splice(afterIndex >= 0 ? afterIndex + 1 : nextIds.length, 0, identity.id);
      sectionService.reorderPageBuilderSections(activePageId, nextIds);
    }
    setExpandedSlotId(identity.id);
    send(`Section ${sectionNumber} added.`, 'success');
  };

  const handleDuplicatePageSection = (id: string) => {
    const source = sectionService.getPageConfig(activePageId)?.sections.find(section => section.id === id);
    if (!source) return;
    const identity = createPageSectionIdentity();
    const pageConfig = sectionService.getPageConfig(activePageId);
    const order = (pageConfig?.sections.reduce((highest, section) => Math.max(highest, section.order), 0) ?? 0) + 1;
    sectionService.addSection(activePageId, {
      ...source,
      ...identity,
      title: `${source.title} Copy`,
      order,
      builderManaged: true,
      builderDraft: true,
      visible: false,
    });
    setExpandedSlotId(identity.id);
    send('Gadget section duplicated.', 'success');
  };

  const handlePageMove = (id: string, direction: -1 | 1) => {
    const index = pageStructure.findIndex(section => section.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= pageStructure.length) return;
    const next = [...pageStructure];
    [next[index], next[target]] = [next[target], next[index]];
    sectionService.reorderPageBuilderSections(activePageId, next.map(section => section.id));
    send('Gadget order updated.', 'success');
  };

  const handleCommitPageSection = async (draft: HomeStructureItem): Promise<HomeStructureItem | null> => {
    const gadget = getHomeGadget(draft.gadgetId);
    if (!gadget) {
      send('Select a valid gadget before saving.', 'error');
      return null;
    }
    const wasDraft = draft.builderDraft;
    const layout = normalizeSectionLayout({ ...draft.layout, gapAfter: 0 });
    try {
      const savedSection = await sectionService.updateSectionAndWait(activePageId, draft.id, {
        visible: draft.visible,
        height: draft.height,
        maxWidth: layout.mode === 'gadget-full-width' ? 'full' : draft.maxWidth,
        padding: 'none',
        backgroundColor: draft.backgroundColor,
        gadgetId: gadget.id,
        gadgetInstanceId: draft.gadgetInstanceId || undefined,
        componentName: gadget.componentName,
        sectionType: gadget.sectionType,
        layout,
        builderManaged: true,
        builderDraft: false,
      });
      if (!savedSection) {
        send('Section could not be found. Reload and try again.', 'error');
        return null;
      }
      const nextStructure = buildHomeStructure(sectionService.getPageBuilderSections(activePageId));
      setPageStructure(nextStructure);
      const saved = nextStructure.find(section => section.id === draft.id) ?? null;
      send(wasDraft ? 'Section saved.' : 'Section updated.', 'success');
      return saved;
    } catch (error) {
      console.error('Section save failed:', error);
      send('Section was not saved. Please try again.', 'error');
      return null;
    }
  };

  const handleAddPageSubSection = (sectionId: string) => {
    const current = sectionService.getPageConfig(activePageId)?.sections.find(section => section.id === sectionId);
    if (!current) return;
    const existing = Array.isArray(current.subSections)
      ? current.subSections.map(normalizeSectionSeparator)
      : current.separator?.enabled ? [normalizeSectionSeparator(current.separator)] : [];
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 6).toLowerCase();
    const created = normalizeSectionSeparator({ id: `subsection-${token}` });
    const subSections = [...existing, created];
    sectionService.updateSection(activePageId, sectionId, {
      subSections,
      separator: subSections[0],
      layout: normalizeSectionLayout({ ...current.layout, gapAfter: 0 }),
    });
    setExpandedSubSectionId(`${sectionId}:${created.id}`);
    send('Sub-section added.', 'success');
  };

  const handlePageSubSectionUpdate = (sectionId: string, subSectionId: string, updates: Partial<SectionSeparator>) => {
    const current = sectionService.getPageConfig(activePageId)?.sections.find(section => section.id === sectionId);
    if (!current) return;
    const existing = Array.isArray(current.subSections)
      ? current.subSections.map(normalizeSectionSeparator)
      : current.separator?.enabled ? [normalizeSectionSeparator(current.separator)] : [];
    const subSections = existing.map(item => (
      item.id === subSectionId ? normalizeSectionSeparator({ ...item, ...updates, id: item.id }) : item
    ));
    sectionService.updateSection(activePageId, sectionId, {
      subSections,
      separator: subSections[0] ?? normalizeSectionSeparator(),
      layout: normalizeSectionLayout({ ...current.layout, gapAfter: 0 }),
    });
    send('Sub-section updated.', 'success');
  };

  const handleRemovePageSubSection = (sectionId: string, subSectionId: string) => {
    const current = sectionService.getPageConfig(activePageId)?.sections.find(section => section.id === sectionId);
    if (!current) return;
    const subSections = (current.subSections ?? [])
      .map(normalizeSectionSeparator)
      .filter(item => item.id !== subSectionId);
    sectionService.updateSection(activePageId, sectionId, {
      subSections,
      separator: subSections[0] ?? normalizeSectionSeparator(),
    });
    setExpandedSubSectionId(null);
    send('Sub-section removed.', 'info');
  };

  const handleSave = async (input: SectionInput) => {
    setBusy(true);
    try {
      await Promise.race([
        pageSectionService.save(input),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Save timed out')), 12000)),
      ]);
      send(input.id ? 'Section updated.' : 'Section created.', 'success');
      setShowForm(false);
      setEditing(null);
      await load();
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      const base = e instanceof Error ? e.message : 'Unknown error';
      const msg = code.includes('permission-denied')
        ? 'Permission denied — check your account role (editor or above required).'
        : base;
      send(`Section was not saved: ${msg}`, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) return;
    try {
      await pageSectionService.remove(id);
      send('Section deleted.', 'info');
      await load();
    } catch (e) {
      send('Delete failed — check your permissions.', 'error');
    }
  };

  const handleDuplicate = async (sec: PageSection) => {
    const input: SectionInput = {
      ...sec,
      id: undefined,
      title: `${sec.title} (Copy)`,
      status: 'draft',
      order: sec.order + 1,
    };
    await handleSave(input);
  };

  const handleMove = async (id: string, direction: -1 | 1) => {
    const idx = sections.findIndex(s => s.id === id);
    if (idx < 0) return;
    const next = [...sections];
    const target = idx + direction;
    if (target < 0 || target >= next.length) return;
    [next[idx].order, next[target].order] = [next[target].order, next[idx].order];
    // Save both
    await Promise.all([
      pageSectionService.save({ ...next[idx] }),
      pageSectionService.save({ ...next[target] }),
    ]).catch(() => send('Reorder failed', 'error'));
    await load();
  };

  // ── Filtered / sorted view ──
  const displayed = useMemo(() => {
    const filtered = sections.filter(s => s.page === filterPage);
    return [...filtered].sort((a, b) => a.order - b.order);
  }, [sections, filterPage]);

  // ── Group by page for overview ──
  const grouped = useMemo(() => {
    const map: Record<string, PageSection[]> = {};
    for (const s of displayed) {
      (map[s.page] ??= []).push(s);
    }
    return map;
  }, [displayed]);

  const openNew = () => { setEditing(null); setShowForm(true); };
  const openEdit = (sec: PageSection) => { setEditing(sec); setShowForm(true); };
  const closeForm = () => { setShowForm(false); setEditing(null); };

  return (
    <div className="space-y-1">
      {/* ── Compact category and page selector ── */}
      <div className="flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
        <select
          aria-label="Page category"
          value={pageCategory}
          onChange={event => {
            const category = PAGE_CATEGORIES.find(item => item.id === event.target.value) ?? PAGE_CATEGORIES[0];
            setPageCategory(category.id);
            setFilterPage(category.pages[0]);
            setExpandedSlotId(null);
            setExpandedSubSectionId(null);
          }}
          className="h-7 w-28 rounded-md border border-slate-200 bg-slate-50 px-2 text-[10px] font-black text-slate-700 outline-none focus:border-orange-400 sm:w-32"
        >
          {PAGE_CATEGORIES.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}
        </select>
        <select
          aria-label="Page"
          value={filterPage}
          onChange={event => {
            setFilterPage(event.target.value);
            setExpandedSlotId(null);
            setExpandedSubSectionId(null);
          }}
          className="h-7 min-w-0 w-36 rounded-md border border-slate-200 bg-white px-2 text-[10px] font-bold text-slate-700 outline-none focus:border-orange-400 sm:w-56"
        >
          {activePageCategory.pages.map(page => {
            const pageId = PAGE_VALUE_TO_PAGE[page];
            const count = pageId ? sectionService.getPageBuilderSections(pageId).length : 0;
            return (
              <option key={page} value={page}>
                {PAGE_LABELS[page] ?? page} ({PAGE_KIND_LABELS[page] ?? 'Page'}) · {count}
              </option>
            );
          })}
        </select>
        <button
          onClick={() => handleAddPageSection()}
          className="ml-auto flex h-7 shrink-0 items-center gap-1 rounded-md bg-orange-600 px-2.5 text-[10px] font-black text-white transition hover:bg-orange-700"
        >
          <Plus size={13} />
          Add section
        </button>
      </div>

      <section className="rounded-lg border border-orange-100 bg-orange-50/20 p-1">
        {pageStructure.length === 0 ? (
          <div className="flex h-9 items-center gap-2 px-2 text-[10px] font-bold text-slate-400">
            <LayoutTemplate size={14} className="text-orange-300" />
            Blank page · add the first section
          </div>
        ) : pageStructure.map((item, index) => (
          <React.Fragment key={item.id}>
            <PageGadgetCard
              slot={item}
              sectionNumber={index + 1}
              expanded={expandedSlotId === item.id}
              onToggle={() => setExpandedSlotId(current => current === item.id ? null : item.id)}
              getInstances={getHomeGadgetInstances}
              getHealth={getHomeGadgetHealth}
              onCommit={handleCommitPageSection}
              onMoveUp={index > 0 ? () => handlePageMove(item.id, -1) : undefined}
              onMoveDown={index < pageStructure.length - 1 ? () => handlePageMove(item.id, 1) : undefined}
              onDuplicate={() => handleDuplicatePageSection(item.id)}
            />
            {item.subSections.map((subSection, subSectionIndex) => {
              const controlId = `${item.id}:${subSection.id}`;
              return (
                <AfterSectionControl
                  key={subSection.id}
                  sectionTitle={`Section ${index + 1}`}
                  subSectionNumber={subSectionIndex + 1}
                  separator={subSection}
                  expanded={expandedSubSectionId === controlId}
                  onToggle={() => setExpandedSubSectionId(current => current === controlId ? null : controlId)}
                  onUpdate={updates => handlePageSubSectionUpdate(item.id, subSection.id, updates)}
                  onRemove={() => handleRemovePageSubSection(item.id, subSection.id)}
                />
              );
            })}
            <div className="flex h-5 items-center gap-1">
              <span className="h-px flex-1 bg-slate-200" />
              <button type="button" onClick={() => handleAddPageSubSection(item.id)} className="h-5 rounded-full border border-slate-200 bg-white px-2 text-[7px] font-black uppercase text-slate-500 hover:border-orange-200 hover:text-orange-600">
                + Add sub-section
              </button>
              <button type="button" onClick={() => handleAddPageSection(item.id)} className="h-5 rounded-full border border-orange-200 bg-orange-50 px-2 text-[7px] font-black uppercase text-orange-700 hover:bg-orange-100">
                + Add section
              </button>
              <span className="h-px flex-1 bg-slate-200" />
            </div>
          </React.Fragment>
        ))}
      </section>
    </div>
  );
};
