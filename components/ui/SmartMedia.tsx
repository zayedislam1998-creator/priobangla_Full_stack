import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaVariant } from '../../domain/media';

interface Props extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'width' | 'height'> {
  src: string;
  variants?: Record<string, MediaVariant>;
  width?: number;
  height?: number;
  sizes?: string;
  priority?: boolean;
  dominantColor?: string;
  fit?: 'cover' | 'contain';
}

const MAX_CONCURRENT = 16;
let activeLoads = 0;
interface LoadJob {
  cancelled: boolean;
  started: boolean;
  released: boolean;
  start: () => void;
}

const queue: LoadJob[] = [];

const runQueuedLoads = () => {
  while (activeLoads < MAX_CONCURRENT && queue.length > 0) {
    const next = queue.shift();
    if (!next || next.cancelled) continue;
    next.started = true;
    activeLoads += 1;
    next.start();
  }
};

const schedule = (job: LoadJob) => {
  if (job.cancelled) return;
  // Safety timeout to prevent queue starvation from unresponsive or hanging network requests
  setTimeout(() => {
    if (job.started && !job.released) {
      release(job);
    }
  }, 5000);
  if (activeLoads < MAX_CONCURRENT) {
    job.started = true;
    activeLoads += 1;
    job.start();
    return;
  }
  queue.push(job);
};

const release = (job: LoadJob) => {
  if (!job.started || job.released) return;
  job.released = true;
  activeLoads = Math.max(0, activeLoads - 1);
  runQueuedLoads();
};

const cancel = (job: LoadJob) => {
  if (job.cancelled) return;
  job.cancelled = true;
  if (job.started) {
    release(job);
    return;
  }
  const index = queue.indexOf(job);
  if (index >= 0) queue.splice(index, 1);
};

export const SmartMedia: React.FC<Props> = ({ src, variants, width, height, sizes = '100vw', priority = false, dominantColor = '#e2e8f0', fit = 'cover', alt = '', className = '', onLoad, onError, ...imgProps }) => {
  const normalizedVariants: Record<string, MediaVariant> = variants ?? {};
  const host = useRef<HTMLSpanElement>(null);
  const selected = normalizedVariants.w1280?.url || normalizedVariants.w640?.url || normalizedVariants.w320?.url || src;
  const placeholder = normalizedVariants.w32?.url;
  const byFormat = useMemo(() => Object.values(normalizedVariants).filter(item => item.url && item.width).reduce<Record<string, MediaVariant[]>>((all, item) => {
    const format = (item.format || item.url.split('.').pop()?.split('?')[0] || 'source').toLowerCase();
    (all[format] ||= []).push(item);
    return all;
  }, {}), [variants]);
  const fallbackVariants = useMemo(() => Object.entries(byFormat).filter(([format]) => format !== 'avif' && format !== 'webp').flatMap(([, items]) => items), [byFormat]);
  const variantSignature = useMemo(() => Object.entries(normalizedVariants).map(([name, item]) => `${name}:${item.url}:${item.width}:${item.height}:${item.format ?? ''}`).sort().join('|'), [variants]);
  const resourceKey = `${src}|${selected}|${variantSignature}`;
  const [requestedKey, setRequestedKey] = useState(() => priority ? resourceKey : '');
  const [decodedKey, setDecodedKey] = useState('');
  const [failedKey, setFailedKey] = useState('');
  const requestedKeyRef = useRef(requestedKey);
  const currentJob = useRef<{ key: string; job: LoadJob } | null>(null);
  const fallbackAttemptedKey = useRef<string | null>(null);
  requestedKeyRef.current = requestedKey;

  const requested = priority || requestedKey === resourceKey;
  const decoded = decodedKey === resourceKey;
  const failed = failedKey === resourceKey;
  const srcSet = (items: MediaVariant[]) => items.slice().sort((a, b) => a.width - b.width).map(item => `${item.url} ${item.width}w`).join(', ');

  const settleCurrentLoad = (key: string) => {
    const activeJob = currentJob.current;
    if (!activeJob || activeJob.key !== key) return;
    release(activeJob.job);
    currentJob.current = null;
  };

  useEffect(() => {
    let disposed = false;
    let observer: IntersectionObserver | null = null;

    const requestImage = () => {
      if (disposed || currentJob.current?.key === resourceKey || requestedKeyRef.current === resourceKey) return;
      const job: LoadJob = {
        cancelled: false,
        started: false,
        released: false,
        start: () => {
          if (!disposed) setRequestedKey(resourceKey);
        },
      };
      currentJob.current = { key: resourceKey, job };
      schedule(job);
    };

    if (priority) {
      setRequestedKey(resourceKey);
    } else if (requestedKeyRef.current !== resourceKey) {
      const element = host.current;
      if (!element || typeof IntersectionObserver === 'undefined') {
        requestImage();
      } else {
        observer = new IntersectionObserver(entries => {
          if (!entries.some(entry => entry.isIntersecting)) return;
          observer?.disconnect();
          requestImage();
        }, { rootMargin: '600px 0px' });
        observer.observe(element);
      }
    }

    return () => {
      disposed = true;
      observer?.disconnect();
      const activeJob = currentJob.current;
      if (activeJob?.key === resourceKey) {
        cancel(activeJob.job);
        currentJob.current = null;
      }
    };
  }, [priority, resourceKey]);

  return <span ref={host} className={`relative block overflow-hidden ${className}`} style={{ backgroundColor: dominantColor, aspectRatio: width && height ? `${width}/${height}` : undefined }}>
    {requested && placeholder && !decoded && <img src={placeholder} alt="" aria-hidden="true" className={`absolute inset-0 h-full w-full scale-110 ${fit === 'cover' ? 'object-cover' : 'object-contain'} blur-lg`} />}
    {requested && <picture>
      {!failed && byFormat.avif?.length ? <source type="image/avif" srcSet={srcSet(byFormat.avif)} sizes={sizes}/> : null}
      {!failed && byFormat.webp?.length ? <source type="image/webp" srcSet={srcSet(byFormat.webp)} sizes={sizes}/> : null}
      <img key={resourceKey} {...imgProps} src={failed ? src : selected} srcSet={!failed && fallbackVariants.length ? srcSet(fallbackVariants) : undefined} sizes={sizes} width={width} height={height} alt={alt} loading="eager" fetchPriority={priority ? 'high' : 'auto'} decoding="async" className={`h-full w-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} transition-opacity duration-150 ${priority || decoded ? 'opacity-100' : 'opacity-0'}`} onLoad={event => { setDecodedKey(resourceKey); settleCurrentLoad(resourceKey); onLoad?.(event); }} onError={event => {
        if (selected !== src && fallbackAttemptedKey.current !== resourceKey) {
          fallbackAttemptedKey.current = resourceKey;
          setFailedKey(resourceKey);
        } else {
          setFailedKey(resourceKey);
          settleCurrentLoad(resourceKey);
        }
        onError?.(event);
      }}/>
    </picture>}
    {failed && (
      <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 p-2 text-center text-slate-400">
        <svg className="h-6 w-6 text-slate-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
        <span className="mt-1 line-clamp-1 text-[10px] text-slate-400">{alt || 'Image'}</span>
      </div>
    )}
  </span>;
};

export default SmartMedia;
