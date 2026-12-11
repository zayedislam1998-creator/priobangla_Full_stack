import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  FolderKanban,
  Images,
  Search,
  Share2,
  X,
} from 'lucide-react';
import type { MediaAlbumRecord } from '../domain/media';
import type { ProjectRecord } from '../domain/projects';
import { projectRepository } from '../services/projectRepository';
import { Page } from '../types';
import { PublishedAlbumItems } from './gallery/PublishedAlbumItems';
import { PageBanner } from './PageContent';
import { ProjectApplicationForm, ProjectStatusForm } from './project/ProjectApplicationForm';
import { libraryButton } from './ui/MediaPicker';
import SmartMedia from './ui/SmartMedia';

interface ProjectsPageProps {
  onNavigate: (page: Page) => void;
  projectSlug?: string | null;
  onOpenProject?: (slug: string | null) => void;
}

export function ProjectsPage({ onNavigate, projectSlug = null, onOpenProject }: ProjectsPageProps) {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (projectSlug) return;
    const abort = new AbortController();
    const load = (showSpinner: boolean) => {
      if (showSpinner) {
        setLoading(true);
        setError('');
      }
      projectRepository
        .list(undefined, abort.signal)
        .then(page => {
          if (!abort.signal.aborted) {
            setProjects(page.items);
            setCursor(page.cursor);
          }
        })
        .catch(cause => {
          if (!abort.signal.aborted && showSpinner) setError(cause.message);
        })
        .finally(() => {
          if (!abort.signal.aborted && showSpinner) setLoading(false);
        });
    };
    load(true);
    const onProjectsChanged = () => load(false);
    window.addEventListener('prio-projects-changed', onProjectsChanged);
    return () => {
      abort.abort();
      window.removeEventListener('prio-projects-changed', onProjectsChanged);
    };
  }, [projectSlug]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return projects;
    return projects.filter(item =>
      `${item.title} ${item.description} ${item.kind}`.toLowerCase().includes(term),
    );
  }, [projects, search]);

  async function more() {
    if (!cursor) return;
    setLoading(true);
    setError('');
    try {
      const page = await projectRepository.list(cursor);
      setProjects(current => [...current, ...page.items.filter(item => !current.some(project => project.id === item.id))]);
      setCursor(page.cursor);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const openProject = (project: ProjectRecord) => {
    if (project.kind === 'MEDICAL_SUPPORT') {
      onNavigate(Page.MEDICAL_SUPPORT);
      return;
    }
    onOpenProject?.(project.slug);
  };

  if (projectSlug) {
    return (
      <ProjectDetailPage
        slug={projectSlug}
        onNavigate={onNavigate}
        onBack={() => onOpenProject?.(null)}
      />
    );
  }

  return (
    <>
      <PageBanner
        title="Projects"
        subtitle="Community initiatives, cultural programs, publications, and support services."
        bgImage="/images/prio-bangla-logo-cutout.png"
        icon={<FolderKanban size={28} />}
      />
      <div className="mx-auto max-w-6xl space-y-4 sm:space-y-6 px-3 sm:px-4 py-5 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="px-1 sm:px-2">
            <h2 className="text-sm sm:text-base font-black text-slate-900">All Published Projects</h2>
            <p className="text-[11px] sm:text-xs text-slate-500">Select any project to open its dedicated project page.</p>
          </div>
          <label className="relative w-full sm:min-w-60 sm:max-w-xs">
            <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search projects…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs sm:text-sm font-semibold text-slate-800 outline-none focus:border-orange-500 focus:bg-white"
            />
          </label>
        </div>

        {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-800">{error}</p>}
        {loading && (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3">
            {[0, 1, 2, 3].map(item => (
              <div key={item} className="h-52 sm:h-72 animate-pulse rounded-2xl border border-slate-200 bg-slate-100" />
            ))}
          </div>
        )}
        {!loading && !error && !filtered.length && (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-12 text-center text-sm font-semibold text-slate-600">
            {search ? 'No projects matched your search.' : 'No published projects yet.'}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:gap-5 lg:grid-cols-3">
          {filtered.map(project => {
            const isMedical = project.kind === 'MEDICAL_SUPPORT';
            return (
              <article
                key={project.id}
                onClick={() => openProject(project)}
                className="group flex cursor-pointer flex-col overflow-hidden rounded-xl sm:rounded-2xl border border-slate-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-lg"
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                  {project.cover ? (
                    <SmartMedia
                      src={project.cover.original.url}
                      variants={project.cover.variants}
                      alt={project.cover.alt || project.title}
                      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
                    />
                  ) : (
                    <div className="grid h-full w-full place-items-center bg-gradient-to-br from-orange-50 to-slate-100 text-orange-300">
                      <FolderKanban size={30} />
                    </div>
                  )}
                  <span
                    className={`absolute left-2 top-2 sm:left-3 sm:top-3 rounded-full px-2 py-0.5 sm:px-2.5 text-[8px] sm:text-[10px] font-black uppercase tracking-wider shadow-sm ${
                      isMedical ? 'bg-emerald-600 text-white' : 'bg-slate-900/85 text-white backdrop-blur-sm'
                    }`}
                  >
                    {isMedical ? 'Healthcare' : 'Project'}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-2.5 sm:p-5">
                  <h3 className="line-clamp-2 text-xs sm:text-lg font-black leading-snug text-slate-900 transition-colors group-hover:text-orange-600">
                    {project.title}
                  </h3>
                  <p className="mt-1 sm:mt-2 line-clamp-2 sm:line-clamp-3 text-[10.5px] sm:text-sm leading-relaxed text-slate-600">
                    {project.description || 'Explore program overview, updates, and community participation details.'}
                  </p>
                  <div className="mt-auto flex justify-center pt-2.5 sm:pt-5">
                    <button
                      type="button"
                      onClick={event => {
                        event.stopPropagation();
                        openProject(project);
                      }}
                      className="inline-flex w-full max-w-[210px] items-center justify-center gap-1.5 sm:gap-2 rounded-full bg-gradient-to-r from-[#FF007A] to-[#FF1F8B] px-3 py-1.5 sm:px-5 sm:py-2.5 text-[10.5px] sm:text-xs font-extrabold tracking-wide text-white shadow-[0_10px_24px_-4px_rgba(255,0,122,0.45)] transition-all duration-300 hover:-translate-y-0.5 hover:from-[#E6006E] hover:to-[#FF0A7E] hover:shadow-[0_14px_28px_-4px_rgba(255,0,122,0.6)]"
                    >
                      <Eye size={13} className="shrink-0" />
                      <span className="truncate">View Project</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {cursor && (
          <div className="flex justify-center">
            <button type="button" disabled={loading} className={libraryButton} onClick={() => void more()}>
              Load more projects
            </button>
          </div>
        )}

        <ProjectStatusForm />
      </div>
    </>
  );
}

function ProjectDetailPage({
  slug,
  onNavigate,
  onBack,
}: {
  slug: string;
  onNavigate: (page: Page) => void;
  onBack: () => void;
}) {
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [album, setAlbum] = useState<MediaAlbumRecord | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const abort = new AbortController();
    setLoading(true);
    setError('');
    setProject(null);
    setAlbum(null);
    setLightboxIndex(null);
    const load = (showSpinner: boolean) => {
      projectRepository
        .get(slug, abort.signal)
        .then(record => {
          if (!abort.signal.aborted) {
            if (record?.kind === 'MEDICAL_SUPPORT') {
              onNavigate(Page.MEDICAL_SUPPORT);
              return;
            }
            setProject(record);
          }
        })
        .catch(cause => {
          if (!abort.signal.aborted && showSpinner) setError(cause.message || 'Could not load project.');
        })
        .finally(() => {
          if (!abort.signal.aborted && showSpinner) setLoading(false);
        });
    };
    load(true);
    const onProjectsChanged = () => load(false);
    window.addEventListener('prio-projects-changed', onProjectsChanged);
    return () => {
      abort.abort();
      window.removeEventListener('prio-projects-changed', onProjectsChanged);
    };
  }, [slug]);

  const copyShareUrl = async () => {
    const url = window.location.href;
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
        <div className="h-6 w-48 animate-pulse rounded bg-slate-200" />
        <div className="h-72 animate-pulse rounded-3xl bg-slate-100" />
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
          <div className="h-64 animate-pulse rounded-2xl bg-slate-100" />
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="rounded-3xl border border-slate-200 bg-white p-10 shadow-sm">
          <FolderKanban size={42} className="mx-auto text-slate-300" />
          <h1 className="mt-4 text-2xl font-black text-slate-900">
            {error ? 'Project could not be loaded' : 'Project not found'}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {error || 'This project may be unpublished or moved.'}
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-slate-900 px-6 py-2.5 text-xs font-black text-white hover:bg-slate-800"
          >
            <ArrowLeft size={15} /> Back to all projects
          </button>
        </div>
      </div>
    );
  }

  const isMedical = project.kind === 'MEDICAL_SUPPORT';

  return (
    <div className="bg-slate-50/60 pb-14">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-500" aria-label="Breadcrumb">
              <button type="button" onClick={() => onNavigate(Page.HOME)} className="hover:text-orange-600">
                Home
              </button>
              <span>/</span>
              <button type="button" onClick={onBack} className="hover:text-orange-600">
                Projects
              </button>
              <span>/</span>
              <span className="text-slate-900">{project.title}</span>
            </nav>

            <div className="flex items-center gap-2">
              <button type="button" onClick={onBack} className={libraryButton + ' text-xs'}>
                <ArrowLeft size={14} /> All Projects
              </button>
              <button type="button" onClick={() => void copyShareUrl()} className={libraryButton + ' text-xs'}>
                {copied ? <Check size={14} className="text-emerald-600" /> : <Share2 size={14} />}
                {copied ? 'Link Copied' : 'Share'}
              </button>
            </div>
          </div>

          <div className="mt-6 grid items-center gap-8 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-orange-100 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-orange-800">
                  {isMedical ? 'Healthcare Initiative' : 'Community Project'}
                </span>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-emerald-800">
                  Active &amp; Published
                </span>
              </div>
              <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-950 sm:text-5xl">
                {project.title}
              </h1>
              {project.description && (
                <p className="mt-4 line-clamp-4 text-base leading-relaxed text-slate-600">
                  {project.description}
                </p>
              )}
              <div className="mt-6 flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500">
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 font-mono text-slate-700">
                  /projects/{project.slug}
                </span>
                {project.acceptingApplications && (
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1.5 text-emerald-800">
                    <CalendarCheck size={14} /> Accepting applications
                  </span>
                )}
              </div>
            </div>

            {project.cover && (
              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-lg">
                <div className="aspect-[16/10] w-full">
                  <SmartMedia
                    priority
                    src={project.cover.original.url}
                    variants={project.cover.variants}
                    alt={project.cover.alt || project.title}
                    className="h-full w-full"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto mt-8 grid max-w-6xl items-start gap-8 px-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.95fr)]">
        <div className="space-y-8">
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-xl font-black text-slate-900">Project Overview</h2>
            {project.description ? (
              <div className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-slate-700">
                {project.description}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">
                Detailed project notes will be updated by the Prio Bangla team soon.
              </p>
            )}
          </section>

          {project.images.length > 0 && (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8" aria-label="Project gallery">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xl font-black text-slate-900">Project Gallery</h2>
                <span className="text-xs font-bold text-slate-500">{project.images.length} photo(s)</span>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {project.images.map((image, idx) => (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="group aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
                  >
                    <SmartMedia
                      src={image.variants.w640?.url ?? image.original.url}
                      variants={image.variants}
                      alt={image.alt || image.name}
                      className="h-full w-full transition-transform duration-500 group-hover:scale-105"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}

          {project.albums.length > 0 && (
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-black text-slate-900">Linked Media Albums</h2>
                {album && (
                  <button type="button" className={libraryButton + ' text-xs'} onClick={() => setAlbum(null)}>
                    <ArrowLeft size={14} /> All project albums
                  </button>
                )}
              </div>
              {album ? (
                <div className="mt-4">
                  <PublishedAlbumItems key={album.id} album={album} />
                </div>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {project.albums.map(item => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setAlbum(item)}
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left transition hover:border-orange-300 hover:bg-orange-50/50"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-700">
                          <Images size={18} />
                        </span>
                        <span className="min-w-0">
                          <strong className="block truncate text-sm font-black text-slate-900">{item.name}</strong>
                          <span className="text-xs text-slate-500">{item.itemCount} items</span>
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-black text-slate-900">Project Information</h2>
            <dl className="mt-4 space-y-2.5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <dt className="font-semibold text-slate-500">Category</dt>
                <dd className="font-black text-slate-900">{isMedical ? 'Medical Support' : 'Community Project'}</dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <dt className="font-semibold text-slate-500">Status</dt>
                <dd className="font-black text-emerald-700">Published</dd>
              </div>
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <dt className="font-semibold text-slate-500">Media</dt>
                <dd className="font-bold text-slate-800">{project.images.length} photo(s) · {project.albums.length} album(s)</dd>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <dt className="font-semibold text-slate-500">Direct URL</dt>
                <dd className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-orange-700">
                  <span className="max-w-[150px] truncate">/projects/{project.slug}</span>
                  <button type="button" onClick={() => void copyShareUrl()} aria-label="Copy project link" className="rounded p-1 hover:bg-slate-100">
                    {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                  </button>
                </dd>
              </div>
            </dl>
          </div>

          {project.acceptingApplications ? (
            <div className="rounded-3xl border border-orange-200 bg-white p-6 shadow-sm">
              <ProjectApplicationForm project={project} />
            </div>
          ) : (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-black text-slate-900">Get Involved</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Interested in collaborating, volunteering, or learning more about this project? Reach out to our team directly.
              </p>
              <button
                type="button"
                onClick={() => onNavigate(Page.CONTACT)}
                className="mt-4 inline-flex w-full items-center justify-center rounded-full bg-slate-900 px-5 py-2.5 text-xs font-black text-white hover:bg-slate-800"
              >
                Contact Prio Bangla Team
              </button>
            </div>
          )}

          <ProjectStatusForm />
        </aside>
      </div>

      {lightboxIndex !== null && project.images[lightboxIndex] && (
        <div
          className="fixed inset-0 z-[130] grid place-items-center bg-slate-950/90 p-4 backdrop-blur-sm"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close lightbox"
            className="absolute right-5 top-5 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
          >
            <X size={20} />
          </button>
          {project.images.length > 1 && (
            <>
              <button
                type="button"
                onClick={event => {
                  event.stopPropagation();
                  setLightboxIndex(current => (current === null ? 0 : (current - 1 + project.images.length) % project.images.length));
                }}
                aria-label="Previous photo"
                className="absolute left-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
              >
                <ChevronLeft size={28} />
              </button>
              <button
                type="button"
                onClick={event => {
                  event.stopPropagation();
                  setLightboxIndex(current => (current === null ? 0 : (current + 1) % project.images.length));
                }}
                aria-label="Next photo"
                className="absolute right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
              >
                <ChevronRight size={28} />
              </button>
            </>
          )}
          <img
            src={project.images[lightboxIndex].original.url}
            alt={project.images[lightboxIndex].alt || project.title}
            onClick={e => e.stopPropagation()}
            className="max-h-[85vh] max-w-[90vw] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
