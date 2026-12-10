import React, { useEffect, useState } from 'react';
import { BookOpen, Globe, Layers, LayoutTemplate, Plus, Save, Trash2, X } from 'lucide-react';
import { PAGE_OPTIONS, SECTION_TYPE_META, makeSlot, type PageSection, type SectionInput, type SectionType } from '../../../services/pageSectionService';
import type { DisplayLoadStrategy } from '../../../domain/media';
import { mediaService, type MediaFolder } from '../../../services/mediaService';
import { MediaPicker } from '../../ui/MediaPicker';
import { PromptModal, type PromptModalState } from '../../ui/PromptModal';
import { AlbumPicker } from './AlbumPicker';
import { blankForm, STYLE_OPTIONS, TYPE_ICONS } from './pageSectionConstants';

// ─────────────────────────────────────────────
// Section Form
// ─────────────────────────────────────────────

export const SectionForm: React.FC<{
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
  const [promptModal, setPromptModal] = useState<PromptModalState | null>(null);
  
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
                  setPromptModal({
                    title: 'Add Video Tab',
                    label: 'New Tab Name',
                    placeholder: 'e.g. Cultural Performances',
                    submitLabel: 'Add Tab',
                    onSubmit: label => {
                      const id = 'tab-' + Date.now();
                      set('tabs', [...(form.tabs || []), { id, label, videoUrls: [] }]);
                      setActiveTabId(id);
                    },
                  });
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
      <PromptModal prompt={promptModal} onClose={() => setPromptModal(null)} />
    </div>
  );
};
