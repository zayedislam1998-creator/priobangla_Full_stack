import React, { useEffect, useId, useMemo, useRef, useState } from 'react';

const HEIGHT_MESSAGE = 'prio-section-code-height';
const MIN_HEIGHT = 1;
const MAX_HEIGHT = 8_000;
const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' http: https: blob:",
  "style-src 'unsafe-inline' http: https:",
  'img-src data: blob: http: https:',
  'font-src data: http: https:',
  'media-src blob: http: https:',
  'connect-src http: https:',
  'frame-src http: https:',
  'worker-src blob:',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const escapeStyleEndTag = (value: string): string => value.replace(/<\/style/gi, '<\\/style');
const insertBeforeClosingTag = (document: string, tag: 'head' | 'body', content: string): string => {
  const closing = new RegExp(`</${tag}\\s*>`, 'i');
  return closing.test(document)
    ? document.replace(closing, `${content}</${tag}>`)
    : `${document}${content}`;
};

export const buildSandboxDocument = (source: string, customCss: string, channel: string): string => {
  const securityHead = `<meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="viewport" content="width=device-width,initial-scale=1"><style data-prio-base>html,body{margin:0;padding:0;width:100%;}*,*::before,*::after{box-sizing:border-box;}img,video,audio,canvas,svg{max-width:100%;}</style>`;
  const overrideStyle = customCss.trim()
    ? `<style data-prio-custom-css>${escapeStyleEndTag(customCss)}</style>`
    : '';
  const resizeBridge = `<script data-prio-resize>(function(){var channel=${JSON.stringify(channel)},queued=false;function send(){queued=false;var d=document.documentElement,b=document.body,h=Math.max(d?d.scrollHeight:0,d?d.offsetHeight:0,b?b.scrollHeight:0,b?b.offsetHeight:0,1);parent.postMessage({type:${JSON.stringify(HEIGHT_MESSAGE)},channel:channel,height:h},'*');}function schedule(){if(!queued){queued=true;requestAnimationFrame(send);}}addEventListener('load',schedule);addEventListener('resize',schedule);if(window.ResizeObserver){new ResizeObserver(schedule).observe(document.documentElement);}if(window.MutationObserver){new MutationObserver(schedule).observe(document.documentElement,{subtree:true,childList:true,attributes:true,characterData:true});}schedule();})();</script>`;
  const raw = source.slice(0, 50_000);
  const looksLikeDocument = /<!doctype|<html[\s>]|<head[\s>]|<body[\s>]/i.test(raw);

  if (!looksLikeDocument) {
    return `<!doctype html><html><head>${securityHead}${overrideStyle}</head><body>${raw}${resizeBridge}</body></html>`;
  }

  let document = raw;
  const openingHead = /<head(?:\s[^>]*)?>/i;
  if (openingHead.test(document)) {
    document = document.replace(openingHead, match => `${match}${securityHead}`);
  } else {
    const openingHtml = /<html(?:\s[^>]*)?>/i;
    document = openingHtml.test(document)
      ? document.replace(openingHtml, match => `${match}<head>${securityHead}</head>`)
      : `<head>${securityHead}</head>${document}`;
  }
  document = insertBeforeClosingTag(document, 'head', overrideStyle);
  document = insertBeforeClosingTag(document, 'body', resizeBridge);
  return document;
};

export const SandboxedSectionCode: React.FC<{ html: string; customCss: string; title?: string }> = ({
  html,
  customCss,
  title = 'Custom section code',
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const channel = useId();
  const [height, setHeight] = useState(120);
  const srcDoc = useMemo(
    () => buildSandboxDocument(html, customCss, channel),
    [channel, customCss, html],
  );

  useEffect(() => {
    setHeight(120);
  }, [srcDoc]);

  useEffect(() => {
    const receiveHeight = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as { type?: unknown; channel?: unknown; height?: unknown } | null;
      if (!data || data.type !== HEIGHT_MESSAGE || data.channel !== channel) return;
      const next = Math.round(Number(data.height));
      if (!Number.isFinite(next)) return;
      setHeight(Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, next)));
    };
    window.addEventListener('message', receiveHeight);
    return () => window.removeEventListener('message', receiveHeight);
  }, [channel]);

  return (
    <iframe
      ref={iframeRef}
      title={title}
      srcDoc={srcDoc}
      sandbox="allow-scripts"
      scrolling={height >= MAX_HEIGHT ? 'auto' : 'no'}
      className="block w-full border-0 bg-transparent"
      style={{ height }}
      data-sandboxed-section-code
    />
  );
};
