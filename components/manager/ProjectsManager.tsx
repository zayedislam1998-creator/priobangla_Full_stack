import { useEffect, useRef, useState } from 'react';
import { ClipboardList, Copy, ExternalLink, FolderKanban, Image as ImageIcon, LayoutGrid, Plus, Upload, X } from 'lucide-react';
import type { MediaAlbumRecord } from '../../domain/media';
import { applicationStatusLabel, medicalProjectSlug, reviewOptions, type ApplicationStatus, type ProjectApplicationRecord, type ProjectDraft, type ProjectRecord, type ProjectStatus } from '../../domain/projects';
import { mediaService, type MediaFile } from '../../services/mediaService';
import { projectApplicationService } from '../../services/projectApplicationService';
import { projectRepository } from '../../services/projectRepository';
import { AlbumPicker } from '../ui/AlbumPicker';
import { libraryButton, libraryInput, libraryPrimary, MediaPicker, filePreview } from '../ui/MediaPicker';
import { ProjectGadgetManager } from './ProjectGadgetManager';

type Notice = (message: string, type?: 'success' | 'info' | 'error') => void;
const statuses: Record<ProjectStatus, string> = { DRAFT: 'Draft', PUBLISHED: 'Published', ARCHIVED: 'Archived' };
const blank: ProjectDraft = { slug: '', title: '', description: '', kind: 'GENERAL', status: 'DRAFT', acceptingApplications: false, coverId: null, imageIds: [], albumIds: [] };
const toSlug = (value: string) => value.normalize('NFKD').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);

export function ProjectsManager({ notify }: { notify: Notice }) {
  const [tab, setTab] = useState<'projects' | 'visualizer' | 'applications'>('projects');
  const [editing, setEditing] = useState<ProjectRecord | 'new' | null>(null);
  const [revision, setRevision] = useState(0);
  return <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b bg-slate-50/50 px-5 py-4">
      <div className="flex items-center gap-3"><span className="rounded-xl bg-orange-50 p-2.5 text-orange-600 ring-1 ring-orange-100"><FolderKanban size={20}/></span><div><h2 className="text-lg font-black text-slate-900">Projects &amp; Visualizer</h2><p className="text-xs font-medium text-slate-500">Create projects, manage galleries, and configure homepage showcase designs</p></div></div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={tab === 'projects'} className={tab === 'projects' ? libraryPrimary : libraryButton} onClick={() => setTab('projects')}>Projects</button>
        <button type="button" aria-pressed={tab === 'visualizer'} className={tab === 'visualizer' ? libraryPrimary : libraryButton} onClick={() => { setEditing(null); setTab('visualizer'); }}><LayoutGrid size={16}/> Project Visualizer</button>
        <button type="button" aria-pressed={tab === 'applications'} className={tab === 'applications' ? libraryPrimary : libraryButton} onClick={() => { setEditing(null); setTab('applications'); }}><ClipboardList size={16}/> Applications</button>
        {tab === 'projects' && !editing && <button type="button" className={libraryButton} onClick={() => setEditing('new')}><Plus size={16}/> New project</button>}
      </div>
    </header>
    {tab === 'visualizer' ? (
      <div className="p-5 bg-slate-50/40"><ProjectGadgetManager notify={notify} /></div>
    ) : tab === 'applications' ? <ApplicationReview notify={notify}/> : editing ? <ProjectEditor key={editing === 'new' ? 'new' : editing.id}
      initial={editing === 'new' ? null : editing} cancel={() => setEditing(null)} onSaved={project => {
        setEditing(null); setRevision(value => value + 1); notify('Project ' + (project.status === 'PUBLISHED' ? 'published.' : project.status === 'ARCHIVED' ? 'archived.' : 'saved as draft.'));
      }}/> : <ManagedProjects key={revision} edit={setEditing}/>}
  </section>;
}

function ManagedProjects({ edit }: { edit: (project: ProjectRecord) => void }) {
  const [items, setItems] = useState<ProjectRecord[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const generation = useRef(0);

  useEffect(() => {
    const request = ++generation.current;
    const abort = new AbortController();
    setLoading(true); setError(''); setCursor(null);
    const timer = window.setTimeout(() => {
      projectRepository.listManaged(q, undefined, abort.signal)
        .then(page => { if (request === generation.current) { setItems(page.items); setCursor(page.cursor); } })
        .catch(cause => { if (request === generation.current) setError(cause.message); })
        .finally(() => { if (request === generation.current) setLoading(false); });
    }, q ? 200 : 0);
    return () => { generation.current++; window.clearTimeout(timer); abort.abort(); };
  }, [q]);

  async function more() {
    if (!cursor) return;
    const request = generation.current;
    setLoading(true);
    try {
      const page = await projectRepository.listManaged(q, cursor);
      if (request === generation.current) { setItems(current => [...current, ...page.items]); setCursor(page.cursor); }
    } catch (cause) { if (request === generation.current) setError((cause as Error).message); }
    finally { if (request === generation.current) setLoading(false); }
  }

  return <div className="space-y-4 p-5">
    <label className="block max-w-sm text-sm font-semibold">Search projects<input type="search" maxLength={120} className={libraryInput + ' mt-1'} value={q} onChange={event => setQ(event.target.value)}/></label>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {loading && <p role="status" className="text-sm text-slate-500">Loading projects…</p>}
    {!loading && !error && !items.length && <p className="rounded-xl border border-dashed bg-slate-50 p-8 text-center text-sm text-slate-500">{q ? 'No matching projects.' : 'No projects yet. Create a draft to get started.'}</p>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map(item => {
      const thumb = item.cover?.variants.w320?.url ?? item.cover?.original.url ?? item.images[0]?.variants.w320?.url ?? item.images[0]?.original.url ?? '';
      const photoCount = (item.cover ? 1 : 0) + item.images.length;
      return <button key={item.id} type="button" className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-orange-400 hover:shadow-md" onClick={() => edit(item)}>
        <div className="relative h-32 w-full bg-slate-100 overflow-hidden">
          {thumb ? <img src={thumb} alt={item.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : <div className="flex h-full w-full items-center justify-center text-slate-300"><ImageIcon size={28}/></div>}
          <span className={`absolute right-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide ${item.status === 'PUBLISHED' ? 'bg-emerald-600 text-white' : item.status === 'ARCHIVED' ? 'bg-slate-700 text-white' : 'bg-amber-100 text-amber-800'}`}>{statuses[item.status]}</span>
        </div>
        <div className="flex flex-1 flex-col p-4">
          <h3 className="break-words text-base font-black text-slate-900 group-hover:text-orange-600">{item.title}</h3>
          <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-orange-700">/projects/{item.slug}</p>
          <p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.description || 'No description yet.'}</p>
          <div className="mt-auto pt-3 flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span>{item.kind === 'MEDICAL_SUPPORT' ? 'Medical Support' : 'General project'}</span>
            <span>{photoCount} photo{photoCount === 1 ? '' : 's'} · {item.albums.length} album{item.albums.length === 1 ? '' : 's'}</span>
          </div>
        </div>
      </button>;
    })}</div>
    {cursor && <button type="button" className={libraryButton} disabled={loading} onClick={() => void more()}>Load more projects</button>}
  </div>;
}

function ProjectEditor({ initial, cancel, onSaved }: { initial: ProjectRecord | null; cancel: () => void; onSaved: (project: ProjectRecord) => void }) {
  const initialIsUuid = Boolean(initial && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(initial.slug));
  const [draft, setDraft] = useState<ProjectDraft>(() => initial ? {
    slug: initialIsUuid ? toSlug(initial.title) : initial.slug,
    title: initial.title, description: initial.description, kind: initial.kind, status: initial.status,
    acceptingApplications: initial.acceptingApplications, coverId: initial.cover?.id ?? null,
    imageIds: initial.images.map(image => image.id), albumIds: initial.albums.map(album => album.id),
  } : { ...blank });
  const [slugTouched, setSlugTouched] = useState(Boolean(initial && !initialIsUuid));
  const [cover, setCover] = useState(initial?.cover?.variants.w640?.url ?? initial?.cover?.original.url ?? '');
  const [images, setImages] = useState(() => initial?.images.map(image => ({ id: image.id, url: image.variants.w320?.url ?? image.original.url, name: image.name })) ?? []);
  const [albums, setAlbums] = useState<MediaAlbumRecord[]>(initial?.albums ?? []);
  const [picker, setPicker] = useState<'cover' | 'images' | null>(null);
  const [chooseAlbums, setChooseAlbums] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<'cover' | 'images' | null>(null);
  const [error, setError] = useState('');
  const coverInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof ProjectDraft>(key: K, value: ProjectDraft[K]) => setDraft(current => ({ ...current, [key]: value }));

  function toggleAlbum(album: MediaAlbumRecord) {
    const next = albums.some(item => item.id === album.id) ? albums.filter(item => item.id !== album.id) : [...albums, album];
    if (next.length > 24) { setError('Choose up to 24 albums.'); return; }
    setAlbums(next); set('albumIds', next.map(item => item.id));
  }

  function selectImages(files: MediaFile[]) {
    const next = [...images, ...files.filter(file => !images.some(image => image.id === file.id)).map(file => ({ id: file.id, url: filePreview(file), name: file.name }))];
    if (next.length > 24) throw new Error('Choose up to 24 images.');
    setImages(next); set('imageIds', next.map(item => item.id));
  }

  async function quickUpload(target: 'cover' | 'images', fileList: FileList | null) {
    const incoming = fileList ? Array.from(fileList) : [];
    if (!incoming.length) return;
    setUploadingTarget(target);
    setError('');
    try {
      const uploaded: MediaFile[] = [];
      for (const file of incoming) {
        uploaded.push(await mediaService.uploadFile(file, ''));
      }
      if (target === 'cover' && uploaded[0]) {
        setCover(uploaded[0].variants?.w640?.url ?? uploaded[0].url);
        set('coverId', uploaded[0].id);
      } else if (target === 'images' && uploaded.length) {
        selectImages(uploaded);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed.');
    } finally {
      setUploadingTarget(null);
      if (coverInputRef.current) coverInputRef.current.value = '';
      if (galleryInputRef.current) galleryInputRef.current.value = '';
    }
  }

  return <form className="space-y-4 bg-slate-50/40 p-5" onSubmit={async event => {
    event.preventDefault(); setBusy(true); setError('');
    try { onSaved(await projectRepository.save(initial?.id ?? null, draft)); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }}>
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
      <div>
        <h3 className="text-base font-black text-slate-900">{initial ? 'Edit Project' : 'Create New Project'}</h3>
        <p className="text-xs text-slate-500">Fill details on the left and upload or pick gallery media on the right.</p>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy} className={libraryButton} onClick={cancel}>Cancel</button>
        <button type="submit" disabled={busy || uploadingTarget !== null} className={libraryPrimary}>
          {busy ? 'Saving…' : draft.status === 'PUBLISHED' ? 'Publish project' : draft.status === 'ARCHIVED' ? 'Archive project' : 'Save draft'}
        </button>
      </div>
    </div>

    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{error}</p>}

    <fieldset disabled={busy} className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.95fr)]">
      {/* Left Column: Core Project Details */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
          Project name
          <input
            required
            maxLength={255}
            placeholder="e.g. International Mother Language Day 2026"
            value={draft.title}
            onChange={e => {
              const title = e.target.value;
              setDraft(current => ({
                ...current,
                title,
                ...(!slugTouched && current.kind !== 'MEDICAL_SUPPORT' ? { slug: toSlug(title) } : {}),
              }));
            }}
            className={libraryInput + ' mt-1.5 font-semibold'}
          />
        </label>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-600">Project Page URL</span>
            <div className="flex items-center gap-2">
              {draft.kind !== 'MEDICAL_SUPPORT' && (
                <button
                  type="button"
                  onClick={() => {
                    setSlugTouched(false);
                    set('slug', toSlug(draft.title));
                  }}
                  className="text-[11px] font-bold text-orange-700 hover:underline"
                >
                  Auto from title
                </button>
              )}
              {(draft.slug || initial?.slug) && (
                <>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(`${window.location.origin}/projects/${draft.kind === 'MEDICAL_SUPPORT' ? medicalProjectSlug : (draft.slug || initial?.slug)}`)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 hover:text-slate-900"
                  >
                    <Copy size={12} /> Copy URL
                  </button>
                  {initial?.status === 'PUBLISHED' && (
                    <a
                      href={`/projects/${draft.kind === 'MEDICAL_SUPPORT' ? medicalProjectSlug : (draft.slug || initial.slug)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:underline"
                    >
                      <ExternalLink size={12} /> Open page
                    </a>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="mt-1.5 flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
            <span className="border-r border-slate-200 bg-slate-100 px-2.5 py-2 font-mono text-xs text-slate-500">/projects/</span>
            <input
              disabled={draft.kind === 'MEDICAL_SUPPORT'}
              maxLength={140}
              value={draft.kind === 'MEDICAL_SUPPORT' ? medicalProjectSlug : (draft.slug ?? '')}
              onChange={e => {
                setSlugTouched(true);
                set('slug', toSlug(e.target.value));
              }}
              placeholder="auto-generated-from-title"
              className="min-w-0 flex-1 px-2.5 py-2 font-mono text-xs font-semibold text-slate-800 outline-none disabled:bg-slate-50"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
            Project type
            <select
              disabled={Boolean(initial)}
              value={draft.kind}
              onChange={e => {
                const kind = e.target.value as ProjectDraft['kind'];
                setDraft(current => ({
                  ...current,
                  kind,
                  slug: kind === 'MEDICAL_SUPPORT' ? medicalProjectSlug : toSlug(current.title),
                }));
              }}
              className={libraryInput + ' mt-1.5'}
            >
              <option value="GENERAL">General project</option>
              <option value="MEDICAL_SUPPORT">Medical Support</option>
            </select>
          </label>
          <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
            Publication status
            <select value={draft.status} onChange={e => set('status', e.target.value as ProjectStatus)} className={libraryInput + ' mt-1.5'}>
              {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>

        <label className="block text-xs font-bold uppercase tracking-wide text-slate-600">
          Description &amp; Summary
          <textarea rows={6} maxLength={12000} placeholder="Write a concise summary and project details…" value={draft.description} onChange={e => set('description', e.target.value)} className={libraryInput + ' mt-1.5 resize-y'}/>
        </label>

        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs font-bold text-slate-700">
          <input type="checkbox" checked={draft.acceptingApplications} onChange={e => set('acceptingApplications', e.target.checked)} className="h-4 w-4 accent-orange-600"/>
          Accept applications when published
        </label>
      </div>

      {/* Right Column: Compact Cover, Gallery & Albums */}
      <div className="space-y-3">
        {/* Cover Image Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wide text-slate-700">Cover Image</h4>
            {cover && <button type="button" className="text-[11px] font-bold text-rose-600 hover:underline" onClick={() => { setCover(''); set('coverId', null); }}>Remove</button>}
          </div>
          <div className="mt-2.5 flex items-center gap-3">
            <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {cover ? <img src={cover} alt="Project cover" className="h-full w-full object-cover"/> : <div className="flex h-full w-full items-center justify-center text-slate-300"><ImageIcon size={22}/></div>}
            </div>
            <div className="flex flex-1 flex-col gap-1.5">
              <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={e => void quickUpload('cover', e.target.files)} />
              <button type="button" disabled={uploadingTarget === 'cover'} className={libraryPrimary + ' w-full py-1.5 text-xs'} onClick={() => coverInputRef.current?.click()}>
                <Upload size={14}/> {uploadingTarget === 'cover' ? 'Uploading…' : 'Upload from PC'}
              </button>
              <button type="button" className={libraryButton + ' w-full py-1.5 text-xs'} onClick={() => setPicker('cover')}>
                <ImageIcon size={14}/> Choose from Library
              </button>
            </div>
          </div>
        </section>

        {/* Project Gallery Photos Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wide text-slate-700">Project Gallery ({images.length}/24)</h4>
            <div className="flex gap-1.5">
              <input ref={galleryInputRef} type="file" accept="image/*" multiple className="hidden" onChange={e => void quickUpload('images', e.target.files)} />
              <button type="button" disabled={uploadingTarget === 'images'} className="inline-flex items-center gap-1 rounded-lg bg-orange-50 px-2.5 py-1 text-[11px] font-black text-orange-700 hover:bg-orange-100" onClick={() => galleryInputRef.current?.click()}>
                <Upload size={12}/> {uploadingTarget === 'images' ? 'Uploading…' : 'Upload'}
              </button>
              <button type="button" className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50" onClick={() => setPicker('images')}>
                <ImageIcon size={12}/> Library
              </button>
            </div>
          </div>
          {images.length > 0 ? (
            <div className="mt-2.5 grid max-h-40 grid-cols-4 gap-2 overflow-y-auto pr-1">
              {images.map(image => (
                <div key={image.id} className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                  <img src={image.url} alt={image.name} className="h-full w-full object-cover"/>
                  <button type="button" aria-label={'Remove ' + image.name} className="absolute right-1 top-1 rounded bg-slate-900/80 p-0.5 text-white opacity-90 hover:bg-rose-600" onClick={() => { const next = images.filter(item => item.id !== image.id); setImages(next); set('imageIds', next.map(item => item.id)); }}>
                    <X size={11}/>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-center text-[11px] text-slate-500">
              Upload or pick photos for this project’s moving card gallery.
            </p>
          )}
        </section>

        {/* Linked Albums Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-black uppercase tracking-wide text-slate-700">Linked Albums ({albums.length})</h4>
            <button type="button" className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100" onClick={() => setChooseAlbums(value => !value)}>
              {chooseAlbums ? 'Done' : '+ Link album'}
            </button>
          </div>
          {albums.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {albums.map(album => (
                <button key={album.id} type="button" className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-800 hover:bg-orange-100" title={'Unlink ' + album.name} onClick={() => toggleAlbum(album)}>
                  {album.name} <X size={11}/>
                </button>
              ))}
            </div>
          )}
          {chooseAlbums && <div className="mt-2.5"><AlbumPicker selected={draft.albumIds} onToggle={toggleAlbum}/></div>}
        </section>
      </div>
    </fieldset>

    {picker && <MediaPicker kind="photo" multiple={picker === 'images'} onClose={() => setPicker(null)} onPick={files => {
      if (picker === 'cover') { setCover(files[0].variants?.w640?.url ?? files[0].url); set('coverId', files[0].id); }
      else selectImages(files);
      setPicker(null);
    }}/>}
  </form>;
}

function ApplicationReview({ notify }: { notify: Notice }) {
  const [rows, setRows] = useState<ProjectApplicationRecord[]>([]);
  const [status, setStatus] = useState<ApplicationStatus | ''>('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const generation = useRef(0);
  useEffect(() => {
    const request = ++generation.current;
    const abort = new AbortController();
    setLoading(true); setError(''); setCursor(null);
    projectApplicationService.list(status || undefined, undefined, abort.signal)
      .then(page => { if (request === generation.current) { setRows(page.items); setCursor(page.cursor); } })
      .catch(cause => { if (request === generation.current) setError(cause.message); })
      .finally(() => { if (request === generation.current) setLoading(false); });
    return () => { generation.current++; abort.abort(); };
  }, [status, revision]);

  async function more() {
    if (!cursor) return;
    const request = generation.current;
    setLoading(true);
    try {
      const page = await projectApplicationService.list(status || undefined, cursor);
      if (request === generation.current) { setRows(current => [...current, ...page.items]); setCursor(page.cursor); }
    } catch (cause) { if (request === generation.current) setError((cause as Error).message); }
    finally { if (request === generation.current) setLoading(false); }
  }

  return <div className="space-y-4 p-5">
    <div className="flex flex-wrap items-end gap-2"><label className="block max-w-sm text-sm font-semibold">Application status<select className={libraryInput + ' mt-1'} value={status} onChange={event => setStatus(event.target.value as ApplicationStatus | '')}><option value="">All statuses</option>{Object.entries(applicationStatusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><button type="button" className={libraryButton} onClick={() => setRevision(value => value + 1)}>Refresh</button></div>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {loading && <p role="status" className="text-sm text-slate-500">Loading applications…</p>}
    {!loading && !error && !rows.length && <p className="rounded-xl border border-dashed bg-slate-50 p-8 text-sm text-slate-500">No applications in this view.</p>}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{rows.map(row => <article key={row.id} className="min-w-0 space-y-2 rounded-xl border p-4">
      <p className="text-xs font-semibold text-orange-800">{row.projectTitle}</p><h3 className="break-words font-bold">{row.name}</h3>
      <p className="text-sm text-slate-600 break-all">{row.email}</p>{row.phone && <p className="text-sm text-slate-600">{row.phone}</p>}{row.location && <p className="text-sm text-slate-600">{row.location}</p>}
      <p className="text-xs text-slate-500">{new Date(row.submittedAt).toLocaleString()} · {applicationStatusLabel[row.status]}</p>
      <code className="block break-all text-xs text-slate-500">{row.id}</code>
      <div className="flex flex-wrap gap-1">{reviewOptions[row.status].map(decision => <button key={decision} type="button" className={libraryButton} disabled={Boolean(busy)} onClick={async () => {
        setBusy(row.id); setError('');
        try {
          const updated = await projectApplicationService.review(row.id, row.status, decision);
          setRows(current => status && updated.status !== status ? current.filter(item => item.id !== row.id) : current.map(item => item.id === row.id ? updated : item));
          notify('Application marked ' + applicationStatusLabel[decision].toLowerCase() + '.');
        } catch (cause) { setError((cause as Error).message); }
        finally { setBusy(''); }
      }}>{decision === 'IN_REVIEW' ? 'Start review' : decision === 'APPROVED' ? 'Approve' : 'Decline'}</button>)}</div>
    </article>)}</div>
    {cursor && <button type="button" className={libraryButton} disabled={loading} onClick={() => void more()}>Load more applications</button>}
  </div>;
}
