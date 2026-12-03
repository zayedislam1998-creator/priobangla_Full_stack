import React, { useEffect, useState } from 'react';
import type { Canvas } from '../domain/visual';
import { validLink } from '../domain/visual';
import { useNavigation } from '../lib/NavigationContext';
import { eventRepository } from '../services/eventRepository';
import type { EventMode, EventRecord } from '../domain/events';
import { Page } from '../types';
import { cmsApi } from '../services/cmsApi';
import type { GalleryDisplayRecord } from '../domain/media';
import { GalleryDisplayRenderer } from './gallery/DisplayRenderer';
import { HomePostGrid } from './post/PostGridGadget';
import { HomeActionProject } from './project/ActionProjectGadget';

const palette = {
  paper: { backgroundColor: '#f5f6f1', color: '#163831' },
  forest: { backgroundColor: '#084d40', color: '#fff' },
  sunset: { backgroundColor: '#9a3412', color: '#fff' },
  ink: { backgroundColor: '#142437', color: '#fff' },
};
const imageUrl = (id: string) => '/api/library/files/' + id + '/content';
type Fields = Record<string, string>;
const grid = (p: Fields) =>
  ({ '--visual-cols': p.columns, '--visual-mobile': p.mobile, gap: Number(p.gap ?? 16) }) as React.CSSProperties;

function EventCards({ p }: { p: Fields }) {
  const [events, set] = useState<EventRecord[] | null>(null);
  const [error, fail] = useState(false);
  const { onNavigate } = useNavigation();
  useEffect(() => {
    const controller = new AbortController();
    set(null);
    fail(false);
    eventRepository
      .list({ mode: p.mode as EventMode, limit: Number(p.limit) }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) set(data.items);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [p.mode, p.limit]);
  return (
    <section className="mx-auto max-w-7xl px-5 py-8">
      <h2 className="mb-5 text-3xl font-bold">{p.title}</h2>
      {error ? (
        'Events could not load.'
      ) : !events ? (
        'Loading events…'
      ) : !events.length ? (
        'No events to show.'
      ) : (
        <div className="visual-grid" style={grid(p)}>
          {events.map((e) => (
            <article key={e.id} className="overflow-hidden rounded-xl border bg-white text-slate-900">
              {e.cover && (
                <img
                  loading="lazy"
                  src={e.cover.variants.w640?.url ?? e.cover.original.url}
                  alt=""
                  className="aspect-video w-full object-cover"
                />
              )}
              <div className="p-5">
                <time className="text-sm font-semibold text-emerald-800" dateTime={e.startsAt}>
                  {new Date(e.startsAt).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: e.timeZone })}
                </time>
                <h3 className="my-2 text-xl font-bold">{e.title}</h3>
                <p>{e.location}</p>
              </div>
            </article>
          ))}
        </div>
      )}
      <button className="mt-4 font-semibold underline" onClick={() => onNavigate(Page.EVENTS)}>
        All events
      </button>
    </section>
  );
}

function Gallery({ id }: { id: string }) {
  const [display, set] = useState<GalleryDisplayRecord | null>();
  useEffect(() => {
    let active = true;
    set(undefined);
    cmsApi
      .get<GalleryDisplayRecord>('display', id)
      .then((v) => {
        if (active) set(v);
      })
      .catch(() => {
        if (active) set(null);
      });
    return () => {
      active = false;
    };
  }, [id]);
  return display?.status === 'active' ? (
    <GalleryDisplayRenderer display={display} kind={display.kind} />
  ) : (
    <p>{display === undefined ? 'Loading gallery…' : 'Gallery unavailable.'}</p>
  );
}

export function VisualBlock({
  kind,
  p,
  children,
  original,
  slot: Slot,
}: {
  kind: string;
  p: Fields;
  children?: React.ReactNode;
  original?: React.ReactNode;
  slot?: React.ElementType;
}) {
  const { onNavigate, onNavigatePath } = useNavigation();
  const colors = palette[p.theme as keyof typeof palette];
  const style = { fontSize: Number(p.size), textAlign: p.align as React.CSSProperties['textAlign'] };
  switch (kind) {
    case 'Original':
      return (
        <>
          {original ?? (
            <div className="rounded-xl border border-dashed p-6 text-center">
              Original page content · Open Preview to see it
            </div>
          )}
        </>
      );
    case 'Container':
    case 'Grid': {
      const Layout = Slot ?? 'div';
      const options = { className: kind === 'Grid' ? 'visual-grid' : 'grid', style: grid(p) };
      return (
        <section
          className={p.motion === 'lift' ? 'visual-lift' : ''}
          style={{
            ...colors,
            padding: Number(p.padding),
            borderRadius: Number(p.radius),
            border: p.border === 'line' ? '1px solid #94a3b8' : undefined,
          }}
        >
          {Slot ? <Layout {...options} /> : <div {...options}>{children}</div>}
        </section>
      );
    }
    case 'Banner':
      return (
        <section
          className="relative isolate overflow-hidden px-6 py-16 md:py-24"
          style={{ ...colors, textAlign: style.textAlign }}
        >
          {p.mediaId && (
            <>
              <img
                alt=""
                src={imageUrl(p.mediaId)}
                className="absolute inset-0 -z-20 h-full w-full object-cover"
              />
              <div className="absolute inset-0 -z-10" style={{ ...colors, opacity: 0.78 }} />
            </>
          )}
          <div className="mx-auto max-w-6xl">
            <h2 className="text-4xl font-bold tracking-tight md:text-6xl">{p.title}</h2>
            <p className="mt-4 whitespace-pre-line text-lg">{p.description}</p>
          </div>
        </section>
      );
    case 'Heading':
      return (
        <h2 style={style} className="font-bold leading-tight">
          {p.text}
        </h2>
      );
    case 'Text':
      return (
        <p style={style} className="whitespace-pre-wrap leading-relaxed">
          {p.text}
        </p>
      );
    case 'Image':
      return p.mediaId ? (
        <img loading="lazy" className="h-auto w-full" src={imageUrl(p.mediaId)} alt={p.alt} />
      ) : (
        <p className="p-6">Choose a library image</p>
      );
    case 'Button':
      return (
        <div>
          <a
            className="inline-block rounded-lg px-5 py-3 font-bold"
            style={colors}
            href={validLink(p.href) ? p.href : undefined}
            onClick={event => {
              if (/^\/(?!\/)/.test(p.href)) {
                event.preventDefault();
                onNavigatePath(p.href);
              }
            }}
          >
            {p.label}
          </a>
        </div>
      );
    case 'Events':
      return <EventCards p={p} />;
    case 'Posts':
    case 'Projects':
    case 'Gallery':
      if (!p.source) return <p className="p-5">Select a published {kind} source</p>;
      return (
        <div className="visual-source" data-empty={kind + ' unavailable'}>
          {kind === 'Posts' ? (
            <HomePostGrid instanceId={p.source} />
          ) : kind === 'Projects' ? (
            <HomeActionProject instanceId={p.source} onNavigate={onNavigate} />
          ) : (
            <Gallery id={p.source} />
          )}
        </div>
      );
    default:
      return null;
  }
}

export function VisualCanvas({ canvas, original }: { canvas: Canvas; original?: React.ReactNode }) {
  return (
    <>
      {canvas.content.map(({ type, props }) => (
        <VisualBlock key={props.id} kind={type} p={props as Fields} original={original}>
          {props.items && <VisualCanvas canvas={{ content: props.items }} />}
        </VisualBlock>
      ))}
    </>
  );
}
