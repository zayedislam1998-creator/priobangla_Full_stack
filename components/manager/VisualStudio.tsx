import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Puck, type Config, type Field } from '@puckeditor/core';
import '@puckeditor/core/puck.css';
import { definitions, inspectCanvas, pages, type Studio, type Canvas, type Block } from '../../domain/visual';
import { VisualBlock, VisualCanvas } from '../VisualBlocks';
import { MediaPicker, libraryButton, libraryPrimary } from '../ui/MediaPicker';
import { localRequest } from '../../services/libraryApi';
import { cmsApi, emitCmsSync } from '../../services/cmsApi';
import { NavigationContext } from '../../lib/NavigationContext';
import { Page } from '../../types';
import { HomePage } from '../HomePage';
import { EventsPage } from '../EventsPage';
import { GalleryPage } from '../GalleryPage';
import { ProjectsPage } from '../ProjectsPage';
import { PageBuilderPrelude } from '../PageBuilderPrelude';

type Template = { title: string; canvas: Canvas };
type Source = { id: string; name: string; status: string };
const base = '/api/cms/visual/';
const noop = () => {};
const starter: Template = {
  title: 'Banner + Events',
  canvas: {
    content: [
      {
        type: 'Banner',
        props: {
          id: 'banner',
          title: 'Prio Bangla',
          description: 'Community, arts and culture',
          theme: 'forest',
          align: 'center',
          mediaId: '',
        },
      },
      {
        type: 'Events',
        props: { id: 'events', title: 'Upcoming events', mode: 'upcoming', limit: '6', columns: '3', mobile: '1' },
      },
    ],
  },
};
function Original({ page }: { page: string }) {
  if (page === 'Home') return <HomePage onNavigate={noop} />;
  return (
    <>
      <PageBuilderPrelude page={page as Page} />
      {page === 'Events' ? (
        <EventsPage />
      ) : page === 'Projects' ? (
        <ProjectsPage onNavigate={noop} />
      ) : (
        <GalleryPage />
      )}
    </>
  );
}

function Photo({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [open, show] = useState(false);
  return (
    <div>
      {value && (
        <img alt="" className="mb-2 h-20 w-full object-cover" src={'/api/library/files/' + value + '/content'} />
      )}
      <button className={libraryButton} onClick={() => show(true)}>
        Choose image
      </button>
      {value && (
        <button className={libraryButton} onClick={() => onChange('')}>
          Clear
        </button>
      )}
      {open &&
        createPortal(
          <MediaPicker
            kind="photo"
            onClose={() => show(false)}
            onPick={(files) => {
              onChange(files[0].id);
              show(false);
            }}
          />,
          document.body,
        )}
    </div>
  );
}

function makeConfig(sources: Record<string, Source[]>): Config {
  const components: Config['components'] = {};
  for (const [kind, spec] of Object.entries(definitions)) {
    const fields: Record<string, Field> = {};
    const defaults: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(spec)) {
      if (Array.isArray(field)) {
        fields[key] = { type: 'select', options: field.map((value) => ({ label: value, value })) };
        defaults[key] =
          ({ columns: '3', gap: '16', padding: '24', limit: '6', radius: '12' } as Record<string, string>)[key] ??
          field[0];
      } else if (field === 'slot') {
        fields[key] = { type: 'slot', disallow: ['Original'] };
        defaults[key] = [];
      } else if (field === 'photo') {
        fields[key] = {
          type: 'custom',
          label: 'Library image',
          render: ({ value, onChange }) => <Photo value={value} onChange={onChange} />,
        };
        defaults[key] = '';
      } else if (key === 'source') {
        fields[key] = {
          type: 'select',
          options: [
            { label: 'Choose published gadget', value: '' },
            ...(sources[field] ?? []).map((s) => ({ label: s.name || s.id, value: s.id })),
          ],
        };
        defaults[key] = '';
      } else {
        fields[key] = { type: field === 'textarea' ? 'textarea' : 'text' };
        defaults[key] =
          (
            {
              title: kind === 'Events' ? 'Community events' : 'Prio Bangla',
              text: kind === 'Heading' ? 'Section title' : 'Write your story here.',
              label: 'Learn more',
              href: '/',
            } as Record<string, string>
          )[key] ?? '';
      }
    }
    components[kind] = {
      fields,
      defaultProps: defaults,
      render: ({ items, ...props }) => (
        <VisualBlock
          kind={kind}
          p={props as unknown as Record<string, string>}
          slot={items as React.ElementType}
        />
      ),
    };
  }
  return {
    components,
    categories: {
      layout: { title: 'Layout', components: ['Container', 'Grid', 'Original'] },
      content: { title: 'Content', components: ['Banner', 'Heading', 'Text', 'Image', 'Button'] },
      live: { title: 'Live gadgets', components: ['Events', 'Posts', 'Projects', 'Gallery'] },
    },
  };
}
function cloneBlocks(list: Block[]): Block[] {
  return list.map(({ type, props }) => ({
    type,
    props: {
      ...props,
      id: type + '-' + crypto.randomUUID(),
      ...(props.items && { items: cloneBlocks(props.items) }),
    },
  }));
}

export default function VisualStudio({ canPublish }: { canPublish: boolean }) {
  const [page, select] = useState('Home');
  const [config, configure] = useState<Config>();
  const [state, set] = useState<Studio>();
  const [canvas, edit] = useState<Canvas>({ content: [] });
  const [templates, list] = useState<Template[]>([starter]);
  const [message, tell] = useState('');
  const [busy, wait] = useState(false);
  const [preview, view] = useState('');
  const [generation, reset] = useState(0);
  const [full, expand] = useState(false);
  const dirty = !!state && JSON.stringify(state.draft) !== JSON.stringify(canvas);
  const route = base + page.toLowerCase();
  useEffect(() => {
    let active = true;
    Promise.all(
      (['post-gadget', 'project-gadget', 'display'] as const).map(async (kind) => [
        kind,
        (await cmsApi.list<Source>(kind)).filter((item) => item.status === 'active'),
      ]),
    )
      .then((entries) => {
        if (active) configure(makeConfig(Object.fromEntries(entries)));
      })
      .catch(() => {
        if (active) {
          configure(makeConfig({}));
          tell('Sources unavailable. Reload before editing live gadgets.');
        }
      });
    localRequest<Template[]>(base + 'templates')
      .then((t) => {
        if (active) list([starter, ...t]);
      })
      .catch(() => {
        if (active) tell('Could not load templates.');
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    set(undefined);
    tell('');
    view('');
    localRequest<Studio>(route + '?manage=1')
      .then((s) => {
        if (!active) return;
        if (s.version !== 1) throw Error('Unsupported layout version.');
        inspectCanvas(s.draft);
        set(s);
        edit(s.draft);
      })
      .catch((e) => {
        if (active) tell(e.message);
      });
    return () => {
      active = false;
    };
  }, [route]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const leave = (e: Event) => {
      if (!confirm('Discard unsaved changes?')) e.preventDefault();
    };
    window.addEventListener('visual-leave', leave);
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('visual-leave', leave);
    };
  }, [dirty]);
  function replace(data: Canvas) {
    edit(data);
    reset((n) => n + 1);
    view('');
  }
  async function save(action: string) {
    if (!state || busy) return;
    if (action === 'template') {
      const title = window.prompt('Name this reusable layout (Original is excluded)');
      if (!title?.trim()) return;
      wait(true);
      try {
        const copy = { content: canvas.content.filter((b) => b.type !== 'Original') };
        const result = await localRequest<Template>(base + 'templates', 'PUT', { title, canvas: copy });
        list((t) => [...t, result]);
        tell('Template saved. Page draft unchanged.');
      } catch (e) {
        tell((e as Error).message);
      } finally {
        wait(false);
      }
      return;
    }
    if (
      action !== 'save' &&
      !window.confirm(
        (
          {
            publish: 'Publish this layout on ' + page + '?',
            restore: 'Replace the draft and publish the previous version?',
            disable: 'Show the original page and keep the saved draft?',
          } as Record<string, string>
        )[action],
      )
    )
      return;
    wait(true);
    tell('Saving…');
    try {
      const next = await localRequest<Studio>(route, 'PUT', { action, revision: state.revision, canvas });
      set(next);
      if (action !== 'save') emitCmsSync('prio-visual-changed');
      if (action === 'restore') replace(next.draft);
      tell(
        (
          {
            save: 'Draft saved',
            publish: 'Published',
            disable: 'Original page active',
            restore: 'Previous version restored',
          } as Record<string, string>
        )[action],
      );
    } catch (e) {
      tell((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const ui = (
    <NavigationContext.Provider value={{ currentPage: page as Page, projectSlug: null, articleSlug: null, onNavigate: noop, onNavigatePath: noop }}>
      <div className={full ? 'fixed inset-0 z-[200] overflow-auto bg-slate-100' : 'min-w-0'}>
        <fieldset
          disabled={busy}
          className="flex flex-wrap items-center gap-2 rounded-t-xl border bg-white p-3 text-sm"
        >
          <select
            aria-label="Page"
            className={libraryButton}
            value={page}
            onChange={(e) => {
              if (!dirty || confirm('Discard unsaved changes?')) select(e.target.value);
            }}
          >
            {pages.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <button className={libraryButton} onClick={() => expand(!full)}>
            {full ? 'Exit full screen' : 'Full screen'}
          </button>
          {state && (
            <>
              <button className={libraryButton} onClick={() => view(preview ? '' : 'draft')}>
                {preview ? 'Edit' : 'Preview'}
              </button>
              <button className={libraryButton} onClick={() => view('compare')}>
                Compare
              </button>
              <button className={libraryButton} onClick={() => save('template')}>
                Save template
              </button>
              <select
                aria-label="Insert template"
                className={libraryButton}
                value=""
                onChange={(e) => {
                  const t = templates[Number(e.target.value)];
                  if (t) replace({ content: [...cloneBlocks(t.canvas.content), ...canvas.content] });
                }}
              >
                <option value="">Insert template</option>
                {templates.map((t, i) => (
                  <option key={i} value={i}>
                    {t.title}
                  </option>
                ))}
              </select>
              <button className={libraryButton} onClick={() => save('save')}>
                Save draft
              </button>
              {canPublish && (
                <>
                  <button className={libraryPrimary} onClick={() => save('publish')}>
                    Publish
                  </button>
                  {state.previous && (
                    <button className={libraryButton} onClick={() => save('restore')}>
                      Restore previous
                    </button>
                  )}
                  {state.live && (
                    <button className={libraryButton} onClick={() => save('disable')}>
                      Use original
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </fieldset>
        <div className="flex flex-wrap gap-3 border-x bg-slate-50 px-4 py-2 text-xs text-slate-700">
          {state && (
            <span>
              {state.live ? 'Visual layout live' : 'Original live'} · v{state.revision}{' '}
              {dirty ? '· Unsaved changes' : ''}
            </span>
          )}
          <strong role="status">{message}</strong>
        </div>
        {state && !preview && (
          <details className="border bg-white px-4 py-2 text-sm">
            <summary className="cursor-pointer font-semibold">Page order · {canvas.content.length} blocks</summary>
            <p className="my-2 text-slate-600">
              Original keeps the existing page in place. Remove it only to replace the entire page body.
            </p>
            {canvas.content.map((b, i) => (
              <div key={b.props.id} className="flex items-center gap-2 py-1">
                <span className="flex-1">
                  {i + 1}. {b.type} {String(b.props.title || b.props.text || '').slice(0, 38)}
                </span>
                {[-1, 1].map((step) => (
                  <button
                    key={step}
                    className={libraryButton}
                    disabled={busy || !canvas.content[i + step]}
                    onClick={() => {
                      const content = canvas.content.slice();
                      content.splice(i, 1);
                      content.splice(i + step, 0, b);
                      replace({ content });
                    }}
                  >
                    {step < 0 ? 'Move up' : 'Move down'}
                  </button>
                ))}
              </div>
            ))}
          </details>
        )}
        {state && config && (
          <div inert={busy}>
            <div hidden={!!preview}>
              <Puck
                key={page + generation}
                config={config}
                data={canvas}
                height={full ? 'calc(100dvh - 130px)' : '76vh'}
                headerTitle={page}
                renderHeaderActions={() => <span className="text-xs">Visual Builder</span>}
                onChange={(data) => {
                  edit({ content: data.content as Block[] });
                  tell('');
                }}
              />
            </div>
            {preview && (
              <div
                className={'grid gap-4 bg-slate-100 p-2 ' + (preview === 'compare' ? 'lg:grid-cols-2' : '')}
                onClickCapture={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                }}
              >
                {preview === 'compare' && (
                  <div className="min-w-0 overflow-auto bg-white">
                    <h3 className="bg-emerald-900 p-2 text-white">Current public page</h3>
                    {state.live ? (
                      <VisualCanvas canvas={state.live} original={<Original page={page} />} />
                    ) : (
                      <Original page={page} />
                    )}
                  </div>
                )}
                <div className="min-w-0 overflow-auto bg-white">
                  <h3 className="bg-slate-800 p-2 text-white">Draft</h3>
                  <VisualCanvas canvas={canvas} original={<Original page={page} />} />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </NavigationContext.Provider>
  );
  return ui;
}
