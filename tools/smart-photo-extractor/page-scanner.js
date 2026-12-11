/**
 * In-page DOM scanner, universal web HD unwrapper, scrollable container detector,
 * and zero-image-download Facebook / CDN Full-HD URL resolver.
 * Executed inside the active webpage via chrome.scripting.executeScript.
 */
(() => {
  if (window.__smartPhotoExtractorInstalled) {
    return;
  }
  window.__smartPhotoExtractorInstalled = true;

  const FB_PREVIEW_STP =
    /[?&]stp=[^&]*(?:s417x417|p480x480|s320x320|p320x320|s552x414|p552x414|s600x600|p600x600|s370x247|p206x206|c\d+\.\d+\.\d+\.\d+)/i;

  const DIRECT_IMAGE_EXT_RE = /\.(?:jpe?g|png|webp|avif|bmp|tiff?)(?:$|\?)/i;

  const state = {
    lastRouteUrl: normalizeRouteUrl(window.location.href),
    scrolling: false,
    resolvingHd: false,
    stopRequested: false,
    collected: new Map(), // url -> raw item metadata
    upgradedGridUrls: new Map(), // oldGridUrl -> hdUrl
    upgradedFbids: new Map(), // fbid -> hdUrl
    observer: null,
    scrollTicks: 0,
    idleTicks: 0,
    bridgeSeq: 0,
    pendingBridge: new Map(),
  };

  function normalizeRouteUrl(raw) {
    try {
      const u = new URL(raw);
      u.hash = '';
      return u.href;
    } catch {
      return raw || '';
    }
  }

  function checkRouteChangeAndReset() {
    const current = normalizeRouteUrl(window.location.href);
    if (current !== state.lastRouteUrl) {
      state.lastRouteUrl = current;
      state.collected.clear();
      state.upgradedGridUrls.clear();
      state.upgradedFbids.clear();
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.__speBridge !== 'to-isolated') return;
    const pending = state.pendingBridge.get(msg.id);
    if (!pending) return;
    state.pendingBridge.delete(msg.id);
    clearTimeout(pending.timer);
    pending.resolve(msg.result ?? null);
  });

  function callMainWorld(action, payload = null, timeoutMs = 6000) {
    return new Promise((resolve) => {
      const id = `spe_${++state.bridgeSeq}_${Date.now()}`;
      const timer = setTimeout(() => {
        state.pendingBridge.delete(id);
        resolve(null);
      }, timeoutMs);
      state.pendingBridge.set(id, { resolve, timer });
      try {
        window.postMessage(
          {
            __speBridge: 'to-main',
            id,
            action,
            payload,
          },
          window.location.origin,
        );
      } catch {
        clearTimeout(timer);
        state.pendingBridge.delete(id);
        resolve(null);
      }
    });
  }

  function toAbsoluteUrl(raw) {
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (
      !trimmed ||
      trimmed.startsWith('data:') ||
      trimmed.startsWith('blob:') ||
      trimmed.startsWith('javascript:')
    ) {
      return '';
    }
    try {
      const url = new URL(trimmed, window.location.href);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return '';
      return url.href;
    } catch {
      return '';
    }
  }

  function unwrapProxyAndCdnUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    try {
      const parsed = new URL(rawUrl, window.location.href);
      if (parsed.pathname.includes('/_next/image')) {
        const inner = parsed.searchParams.get('url');
        if (inner) {
          const resolved = new URL(inner, parsed.origin);
          if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
            return resolved.href;
          }
        }
      }
      if (/^i\d\.wp\.com$/i.test(parsed.hostname)) {
        const clean = new URL(parsed.href);
        clean.searchParams.delete('resize');
        clean.searchParams.delete('fit');
        clean.searchParams.delete('w');
        clean.searchParams.delete('h');
        return clean.href;
      }
      if (/images\.unsplash\.com$/i.test(parsed.hostname) || /images\.pexels\.com$/i.test(parsed.hostname)) {
        const w = Number.parseInt(parsed.searchParams.get('w') || '0', 10);
        if (w > 0 && w < 1600) {
          const clean = new URL(parsed.href);
          clean.searchParams.set('w', '2400');
          clean.searchParams.delete('h');
          return clean.href;
        }
      }
      return parsed.href;
    } catch {
      return rawUrl;
    }
  }

  function buildCdnUpgradeCandidate(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    try {
      const parsed = new URL(rawUrl);
      if (parsed.hostname.includes('fbcdn.net')) return '';
      const wpStripped = parsed.pathname.replace(/-\d{2,4}x\d{2,4}(?=\.(?:jpe?g|png|webp|avif)$)/i, '');
      if (wpStripped !== parsed.pathname) {
        const next = new URL(parsed.href);
        next.pathname = wpStripped;
        return next.href;
      }
      if (/cdn\.shopify\.com$/i.test(parsed.hostname) || /\/cdn\/shop\//i.test(parsed.pathname)) {
        const shopStripped = parsed.pathname.replace(
          /_(?:\d+x\d*|\d*x\d+|pico|icon|thumb|small|compact|medium|large|grande|1024x1024|2048x2048)(?=\.(?:jpe?g|png|webp|avif)$)/i,
          '',
        );
        if (shopStripped !== parsed.pathname || parsed.searchParams.has('width')) {
          const next = new URL(parsed.href);
          next.pathname = shopStripped;
          next.searchParams.delete('width');
          next.searchParams.delete('height');
          return next.href;
        }
      }
    } catch {
      return '';
    }
    return '';
  }

  function pickBestFromSrcset(srcset) {
    if (!srcset || typeof srcset !== 'string') return '';
    const parts = srcset.split(/,\s+(?=(?:https?:|\/\/|\/|\.)\S+)/);
    let bestUrl = '';
    let bestScore = -1;

    for (const part of parts) {
      const tokens = part.trim().split(/\s+/);
      const candidate = toAbsoluteUrl(tokens[0]);
      if (!candidate) continue;

      let score = 0;
      const descriptor = tokens[1] || '';
      if (descriptor.endsWith('w')) {
        score = Number.parseFloat(descriptor) || 0;
      } else if (descriptor.endsWith('x')) {
        score = (Number.parseFloat(descriptor) || 1) * 1000;
      } else {
        score = 1;
      }

      if (score >= bestScore) {
        bestScore = score;
        bestUrl = candidate;
      }
    }
    return bestUrl;
  }

  function isFacebookHost() {
    return /(?:^|\.)facebook\.com$/i.test(window.location.hostname);
  }

  function getPageAlbumSet() {
    if (!isFacebookHost()) return '';
    try {
      const url = new URL(window.location.href);
      if (url.pathname.includes('/media/set') || url.searchParams.has('set')) {
        return url.searchParams.get('set') || '';
      }
    } catch {
      // Ignore malformed location.
    }
    return '';
  }

  function extractFbidFromUrl(rawHref) {
    if (!rawHref) return '';
    try {
      const parsed = new URL(rawHref, window.location.href);
      const fbid = parsed.searchParams.get('fbid');
      if (fbid) return fbid;
      const pathMatch = parsed.pathname.match(/\/photos\/(?:[^/]+\/)?(\d{8,})/);
      if (pathMatch) return pathMatch[1];
    } catch {
      // Ignore invalid link.
    }
    return '';
  }

  function getLinkPhotoMetadata(el) {
    const link = el.closest?.('a[href]');
    if (!link) return { photoPageUrl: '', fbid: '', setToken: '', directImageHref: '', outsideAlbumScope: false };
    const href = link.getAttribute('href') || '';
    const abs = toAbsoluteUrl(href);

    let directImageHref = '';
    if (abs && DIRECT_IMAGE_EXT_RE.test(abs) && !abs.includes('fbcdn.net')) {
      directImageHref = unwrapProxyAndCdnUrl(abs);
    }

    const isPhotoLink =
      href.includes('/photo') ||
      href.includes('fbid=') ||
      /\/photos\//i.test(href);

    if (!isPhotoLink || !abs) {
      return { photoPageUrl: '', fbid: '', setToken: '', directImageHref, outsideAlbumScope: false };
    }

    const fbid = extractFbidFromUrl(abs);
    const albumSet = getPageAlbumSet();
    let linkSet = '';
    let outsideAlbumScope = false;
    try {
      linkSet = new URL(abs).searchParams.get('set') || '';
      if (albumSet && linkSet && albumSet.startsWith('a.') && linkSet.startsWith('a.') && linkSet !== albumSet) {
        outsideAlbumScope = true;
      }
    } catch {
      // Ignore.
    }
    return { photoPageUrl: abs, fbid, setToken: linkSet || albumSet, directImageHref, outsideAlbumScope };
  }

  function isElementCircular(el, rect) {
    try {
      const checkEl = (node) => {
        if (!node || node.nodeType !== 1) return false;
        const style = window.getComputedStyle(node);
        const radius = style.borderTopLeftRadius || '';
        const px = Number.parseFloat(radius);
        const minSide = Math.min(rect.width, rect.height);
        if (radius.includes('%') && px >= 45) return true;
        if (minSide > 0 && minSide <= 180 && px >= minSide * 0.45) return true;
        return false;
      };
      if (rect.width <= 180 && rect.height <= 180 && Math.abs(rect.width - rect.height) <= 12) {
        if (checkEl(el) || checkEl(el.parentElement)) return true;
      }
    } catch {
      // Ignore computed style errors.
    }
    return false;
  }

  function isPageCoverElement(el) {
    if (el.getAttribute?.('data-imgperflogname') === 'profileCoverPhoto') return true;
    if (el.closest?.('[data-imgperflogname="profileCoverPhoto"]')) return true;
    const aria = (
      el.getAttribute?.('aria-label') ||
      el.closest?.('[aria-label]')?.getAttribute?.('aria-label') ||
      ''
    ).toLowerCase();
    if (aria.includes('cover photo')) return true;
    return false;
  }

  function hasAvatarContext(el, rect, alt) {
    if (el.tagName?.toLowerCase() === 'image') return true;
    const labelText = [
      alt,
      el.getAttribute?.('aria-label') || '',
      el.parentElement?.getAttribute?.('aria-label') || '',
      el.closest?.('a')?.getAttribute?.('aria-label') || '',
    ]
      .join(' ')
      .toLowerCase();

    if (
      labelText.includes('profile picture') ||
      labelText.includes('profile photo') ||
      labelText.includes('avatar') ||
      labelText.includes('your profile')
    ) {
      return true;
    }

    const link = el.closest?.('a');
    if (
      link &&
      rect.width > 0 &&
      rect.width <= 96 &&
      rect.height <= 96 &&
      Math.abs(rect.width - rect.height) <= 8
    ) {
      const href = link.getAttribute('href') || '';
      if (href && !href.includes('/photo') && !href.includes('fbid=')) {
        return true;
      }
    }
    return false;
  }

  function isInsideNavOrChrome(el) {
    return Boolean(el.closest?.('nav, header, footer, [role="banner"], [role="navigation"]'));
  }

  function collectElementsDeep(root, selector) {
    const out = [];
    const queue = [root];
    while (queue.length > 0) {
      const current = queue.shift();
      if (!current?.querySelectorAll) continue;
      out.push(...current.querySelectorAll(selector));
      for (const el of current.querySelectorAll('*')) {
        if (el.shadowRoot) {
          queue.push(el.shadowRoot);
        }
      }
    }
    return out;
  }

  function upsertCandidate(item) {
    if (!item || !item.url) return;
    if (state.upgradedGridUrls.has(item.url)) {
      return;
    }
    if (item.fbid && state.upgradedFbids.has(item.fbid) && !item.hdResolved) {
      return;
    }

    const prev = state.collected.get(item.url);
    if (!prev) {
      state.collected.set(item.url, item);
      return;
    }
    const prevArea = (prev.naturalWidth || 0) * (prev.naturalHeight || 0);
    const nextArea = (item.naturalWidth || 0) * (item.naturalHeight || 0);
    if (item.hdResolved || nextArea > prevArea) {
      state.collected.set(item.url, { ...prev, ...item });
    } else {
      if (!prev.alt && item.alt) prev.alt = item.alt;
      if (!prev.thumbUrl && item.thumbUrl) prev.thumbUrl = item.thumbUrl;
      if (!prev.photoPageUrl && item.photoPageUrl) prev.photoPageUrl = item.photoPageUrl;
      if (!prev.fbid && item.fbid) prev.fbid = item.fbid;
    }
  }

  function getAttrCandidatesFromNode(node) {
    if (!node?.getAttribute) return [];
    const attrs = [
      'data-full',
      'data-full-src',
      'data-orig-file',
      'data-original',
      'data-large_image',
      'data-zoom-image',
      'data-hi-res-src',
      'data-pswp-src',
      'data-mfp-src',
      'data-fancybox-href',
      'data-src',
      'data-lazy-src',
    ];
    const urls = [];
    const srcsetAttr = node.getAttribute('data-srcset');
    if (srcsetAttr) {
      const best = pickBestFromSrcset(srcsetAttr);
      if (best) urls.push(best);
    }
    for (const attr of attrs) {
      const val = toAbsoluteUrl(node.getAttribute(attr));
      if (val) urls.push(val);
    }
    return urls;
  }

  function scanDom() {
    checkRouteChangeAndReset();
    const albumSet = getPageAlbumSet();
    const isFb = isFacebookHost();

    const imgs = collectElementsDeep(document, 'img');
    for (const img of imgs) {
      const rect = img.getBoundingClientRect();
      const linkMeta = getLinkPhotoMetadata(img);
      const cachedThumb = toAbsoluteUrl(img.currentSrc) || toAbsoluteUrl(img.getAttribute('src'));
      const attrWrapper = img.closest('a, figure, [data-full], [data-zoom-image], [data-large_image], [data-pswp-src]');

      const candidates = [
        linkMeta.directImageHref,
        ...getAttrCandidatesFromNode(img),
        ...(attrWrapper && attrWrapper !== img ? getAttrCandidatesFromNode(attrWrapper) : []),
        pickBestFromSrcset(img.getAttribute('srcset')),
        toAbsoluteUrl(img.currentSrc),
        toAbsoluteUrl(img.getAttribute('src')),
      ];

      const picture = img.closest('picture');
      if (picture) {
        for (const source of picture.querySelectorAll('source')) {
          const fromSource = pickBestFromSrcset(source.getAttribute('srcset') || source.getAttribute('data-srcset'));
          if (fromSource) candidates.unshift(fromSource);
        }
      }

      const rawBest = candidates.find(Boolean);
      if (!rawBest) continue;

      const bestUrl = isFb ? rawBest : unwrapProxyAndCdnUrl(rawBest);
      const upgradeCandidateUrl = isFb ? '' : buildCdnUpgradeCandidate(bestUrl);
      const alt = (img.getAttribute('alt') || img.getAttribute('aria-label') || '').trim().slice(0, 160);
      const isCover = isPageCoverElement(img);
      const inDialog = Boolean(img.closest('[role="dialog"]'));
      const inMain = Boolean(img.closest('[role="main"]'));
      const outsideAlbum =
        Boolean(albumSet) &&
        !inDialog &&
        (linkMeta.outsideAlbumScope || (!linkMeta.photoPageUrl && !inMain));

      const natW = img.naturalWidth || 0;
      const natH = img.naturalHeight || 0;
      const isFbPreview = isFb && FB_PREVIEW_STP.test(bestUrl);
      const preResolved =
        Boolean(linkMeta.directImageHref) ||
        (!isFb && bestUrl !== cachedThumb && Boolean(cachedThumb)) ||
        (isFb && !isFbPreview && Math.max(natW, natH) >= 720 && !linkMeta.photoPageUrl);

      upsertCandidate({
        url: bestUrl,
        thumbUrl: cachedThumb || '',
        naturalWidth: natW,
        naturalHeight: natH,
        renderWidth: Math.round(rect.width),
        renderHeight: Math.round(rect.height),
        alt,
        isCircular: isElementCircular(img, rect),
        inAvatarContext: hasAvatarContext(img, rect, alt),
        inNavOrChrome: isInsideNavOrChrome(img),
        isPageCover: isCover || (isFb && outsideAlbum),
        photoPageUrl: linkMeta.photoPageUrl,
        fbid: linkMeta.fbid,
        setToken: linkMeta.setToken,
        upgradeCandidateUrl,
        hdResolved: preResolved,
        sourceType: linkMeta.directImageHref ? 'link' : img.getAttribute('srcset') ? 'srcset' : 'img',
      });
    }

    const svgImages = collectElementsDeep(document, 'svg image');
    for (const svgImg of svgImages) {
      const href = svgImg.getAttribute('xlink:href') || svgImg.getAttribute('href') || '';
      const url = toAbsoluteUrl(href);
      if (!url) continue;
      const rect = svgImg.getBoundingClientRect();
      upsertCandidate({
        url,
        thumbUrl: url,
        naturalWidth: 0,
        naturalHeight: 0,
        renderWidth: Math.round(rect.width),
        renderHeight: Math.round(rect.height),
        alt: svgImg.closest('svg')?.getAttribute('aria-label') || '',
        isCircular: true,
        inAvatarContext: true,
        inNavOrChrome: isInsideNavOrChrome(svgImg),
        isPageCover: false,
        sourceType: 'svg-image',
      });
    }

    if (!isFb) {
      // Scan computed CSS background-image on visible content containers on non-Facebook sites
      const bgCandidates = collectElementsDeep(document, '[style*="background-image"], div, section, figure, article, a');
      const maxBgInspect = Math.min(bgCandidates.length, 450);
      for (let i = 0; i < maxBgInspect; i += 1) {
        const node = bgCandidates[i];
        const rect = node.getBoundingClientRect();
        if (rect.width < 140 || rect.height < 140) continue;
        let bg = node.style?.backgroundImage || '';
        if (!bg || bg === 'none') {
          try {
            bg = window.getComputedStyle(node).backgroundImage || '';
          } catch {
            bg = '';
          }
        }
        if (!bg || !bg.includes('url(')) continue;
        const match = bg.match(/url\((['"]?)(.*?)\1\)/i);
        const abs = toAbsoluteUrl(match?.[2]);
        if (!abs) continue;
        const cleanUrl = unwrapProxyAndCdnUrl(abs);
        upsertCandidate({
          url: cleanUrl,
          thumbUrl: abs,
          naturalWidth: 0,
          naturalHeight: 0,
          renderWidth: Math.round(rect.width),
          renderHeight: Math.round(rect.height),
          alt: (node.getAttribute('aria-label') || '').trim().slice(0, 160),
          isCircular: isElementCircular(node, rect),
          inAvatarContext: false,
          inNavOrChrome: isInsideNavOrChrome(node),
          isPageCover: isPageCoverElement(node),
          upgradeCandidateUrl: buildCdnUpgradeCandidate(cleanUrl),
          sourceType: 'bg',
        });
      }

      // Extract JSON-LD structured images
      for (const ld of document.querySelectorAll('script[type="application/ld+json"]')) {
        try {
          const data = JSON.parse(ld.textContent || '');
          const queue = [data];
          while (queue.length > 0) {
            const cur = queue.shift();
            if (!cur || typeof cur !== 'object') continue;
            if (Array.isArray(cur)) {
              queue.push(...cur);
              continue;
            }
            for (const key of ['contentUrl', 'image', 'thumbnailUrl']) {
              const val = cur[key];
              if (typeof val === 'string') {
                const abs = toAbsoluteUrl(val);
                if (abs) {
                  upsertCandidate({
                    url: unwrapProxyAndCdnUrl(abs),
                    thumbUrl: '',
                    naturalWidth: Number(cur.width) || 0,
                    naturalHeight: Number(cur.height) || 0,
                    renderWidth: 0,
                    renderHeight: 0,
                    alt: typeof cur.caption === 'string' ? cur.caption.slice(0, 160) : '',
                    isCircular: false,
                    inAvatarContext: false,
                    inNavOrChrome: false,
                    isPageCover: false,
                    sourceType: 'json-ld',
                  });
                }
              } else if (val && typeof val === 'object') {
                queue.push(val);
              }
            }
          }
        } catch {
          // Ignore invalid JSON-LD.
        }
      }
    }

    return Array.from(state.collected.values());
  }

  function findScrollTarget() {
    const docScroller = document.scrollingElement || document.documentElement;
    if (docScroller && docScroller.scrollHeight > window.innerHeight + 40) {
      return {
        getScrollHeight: () => docScroller.scrollHeight,
        scrollStep: () => window.scrollBy({ top: Math.max(500, Math.round(window.innerHeight * 0.85)), behavior: 'smooth' }),
        atBottom: () => window.scrollY + window.innerHeight >= docScroller.scrollHeight - 24,
      };
    }

    // Fallback: locate the largest inner scrollable container
    let bestEl = null;
    let bestOverflow = 0;
    for (const node of document.querySelectorAll('div, main, section')) {
      const style = window.getComputedStyle(node);
      if (style.overflowY !== 'auto' && style.overflowY !== 'scroll') continue;
      const delta = node.scrollHeight - node.clientHeight;
      if (delta > 80 && delta > bestOverflow) {
        bestOverflow = delta;
        bestEl = node;
      }
    }
    if (bestEl) {
      return {
        getScrollHeight: () => bestEl.scrollHeight,
        scrollStep: () => bestEl.scrollBy({ top: Math.max(450, Math.round(bestEl.clientHeight * 0.85)), behavior: 'smooth' }),
        atBottom: () => bestEl.scrollTop + bestEl.clientHeight >= bestEl.scrollHeight - 24,
      };
    }

    return {
      getScrollHeight: () => docScroller.scrollHeight,
      scrollStep: () => window.scrollBy({ top: 650, behavior: 'smooth' }),
      atBottom: () => window.scrollY + window.innerHeight >= docScroller.scrollHeight - 24,
    };
  }

  function emitProgress(done = false, extra = {}) {
    try {
      chrome.runtime.sendMessage({
        type: 'SPE_SCAN_UPDATE',
        pageUrl: window.location.href,
        pageTitle: document.title,
        scrolling: state.scrolling,
        resolvingHd: state.resolvingHd,
        done,
        items: Array.from(state.collected.values()),
        ...extra,
      });
    } catch {
      // Side panel might be closed.
    }
  }

  function startObserver() {
    if (state.observer || !document.body) return;
    let timer = null;
    state.observer = new MutationObserver(() => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        if (state.scrolling) {
          scanDom();
          emitProgress(false);
        }
      }, 350);
    });
    state.observer.observe(document.body, { childList: true, subtree: true });
  }

  function stopObserver() {
    if (state.observer) {
      state.observer.disconnect();
      state.observer = null;
    }
  }

  async function startAutoScroll() {
    checkRouteChangeAndReset();
    if (state.scrolling) return { started: true, alreadyRunning: true };
    state.scrolling = true;
    state.stopRequested = false;
    state.scrollTicks = 0;
    state.idleTicks = 0;

    startObserver();
    scanDom();
    emitProgress(false);

    const scroller = findScrollTarget();
    const maxTicks = 120;

    (async () => {
      try {
        while (!state.stopRequested && state.scrollTicks < maxTicks) {
          state.scrollTicks += 1;
          const prevCount = state.collected.size;
          const prevHeight = scroller.getScrollHeight();

          scroller.scrollStep();
          await new Promise(resolve => setTimeout(resolve, 950));
          if (state.stopRequested) break;

          scanDom();
          const newCount = state.collected.size;
          const newHeight = scroller.getScrollHeight();

          if (newCount === prevCount && newHeight === prevHeight && scroller.atBottom()) {
            state.idleTicks += 1;
          } else {
            state.idleTicks = 0;
          }

          emitProgress(false);
          if (state.idleTicks >= 4) break;
        }
      } finally {
        state.scrolling = false;
        state.stopRequested = false;
        stopObserver();
        scanDom();
        emitProgress(true);
      }
    })();

    return { started: true };
  }

  function stopAutoScroll() {
    state.stopRequested = true;
    state.scrolling = false;
    state.resolvingHd = false;
    stopObserver();
    const items = scanDom();
    emitProgress(true);
    return { stopped: true, count: items.length };
  }

  function unescapeJsonUrl(raw) {
    return raw
      .replace(/\\\//g, '/')
      .replace(/\\u0026/gi, '&')
      .replace(/\\u0025/gi, '%')
      .replace(/&amp;/g, '&');
  }

  function isValidFbHdCandidate(url, width, height) {
    if (!url || !url.includes('fbcdn.net')) return false;
    if (url.includes('t39.30808-1') || url.includes('t1.30497-1')) return false;
    if (/\/(?:p|s)(?:40|50|60|80|100|120|160|200|240|320|417)x/i.test(url)) return false;
    if (FB_PREVIEW_STP.test(url)) return false;
    if (width > 0 && height > 0 && Math.max(width, height) <= 560) return false;
    return true;
  }

  function collectHdCandidatesFromTree(root, fbid, out) {
    if (!root || typeof root !== 'object') return;
    const stack = [{ node: root, depth: 0, matchedFbid: false }];
    const seen = new WeakSet();

    while (stack.length > 0) {
      const { node, depth, matchedFbid } = stack.pop();
      if (!node || typeof node !== 'object' || depth > 40) continue;
      if (seen.has(node)) continue;
      seen.add(node);

      if (Array.isArray(node)) {
        for (let i = node.length - 1; i >= 0; i -= 1) {
          const item = node[i];
          if (item && typeof item === 'object') {
            stack.push({ node: item, depth: depth + 1, matchedFbid });
          }
        }
        continue;
      }

      const idMatches =
        Boolean(fbid) &&
        (String(node.id || '') === String(fbid) || String(node.fbid || '') === String(fbid));
      const inTargetBranch = matchedFbid || idMatches;
      const alt = typeof node.accessibility_caption === 'string' ? node.accessibility_caption : '';

      const fields = [
        ['viewer_image', 6],
        ['full_image', 6],
        ['photo_image', 5],
        ['image', 3],
      ];
      for (const [key, basePriority] of fields) {
        const imgObj = node[key];
        if (imgObj && typeof imgObj === 'object' && typeof imgObj.uri === 'string') {
          const url = imgObj.uri;
          const width = Number(imgObj.width) || 0;
          const height = Number(imgObj.height) || 0;
          if (url.includes('fbcdn.net')) {
            const urlMatchesFbid = Boolean(fbid) && url.includes(fbid);
            out.push({
              url,
              width,
              height,
              alt,
              priority: basePriority + (inTargetBranch ? 4 : 0) + (urlMatchesFbid ? 2 : 0),
              isGridPreview: !isValidFbHdCandidate(url, width, height),
            });
          }
        }
      }

      for (const k of Object.keys(node)) {
        const child = node[k];
        if (child && typeof child === 'object') {
          stack.push({ node: child, depth: depth + 1, matchedFbid: inTargetBranch });
        }
      }
    }
  }

  function extractBalancedJsonObjects(html, candidates) {
    const markerRe = /"(viewer_image|full_image|photo_image|image)"\s*:\s*\{/g;
    const priorityMap = { viewer_image: 6, full_image: 6, photo_image: 5, image: 3 };
    let match;
    while ((match = markerRe.exec(html)) !== null) {
      const keyName = match[1];
      const braceStart = match.index + match[0].length - 1;
      let depth = 0;
      let inStr = false;
      let escaped = false;
      let endIdx = -1;
      const limit = Math.min(html.length, braceStart + 3500);
      for (let i = braceStart; i < limit; i += 1) {
        const ch = html[i];
        if (inStr) {
          if (escaped) {
            escaped = false;
          } else if (ch === '\\') {
            escaped = true;
          } else if (ch === '"') {
            inStr = false;
          }
          continue;
        }
        if (ch === '"') {
          inStr = true;
        } else if (ch === '{') {
          depth += 1;
        } else if (ch === '}') {
          depth -= 1;
          if (depth === 0) {
            endIdx = i;
            break;
          }
        }
      }
      if (endIdx <= braceStart) continue;
      const snippet = html.slice(braceStart, endIdx + 1);
      try {
        const obj = JSON.parse(snippet);
        if (typeof obj.uri === 'string' && obj.uri.includes('fbcdn.net')) {
          const width = Number(obj.width) || 0;
          const height = Number(obj.height) || 0;
          candidates.push({
            url: obj.uri,
            width,
            height,
            alt: '',
            priority: priorityMap[keyName] || 2,
            isGridPreview: !isValidFbHdCandidate(obj.uri, width, height),
          });
        }
      } catch {
        const uriMatch = snippet.match(/"uri"\s*:\s*"(https?:\\\/\\\/[^"]+)"/);
        if (uriMatch) {
          const url = unescapeJsonUrl(uriMatch[1]);
          const wMatch = snippet.match(/"width"\s*:\s*(\d+)/);
          const hMatch = snippet.match(/"height"\s*:\s*(\d+)/);
          const width = wMatch ? Number.parseInt(wMatch[1], 10) : 0;
          const height = hMatch ? Number.parseInt(hMatch[1], 10) : 0;
          candidates.push({
            url,
            width,
            height,
            alt: '',
            priority: priorityMap[keyName] || 2,
            isGridPreview: !isValidFbHdCandidate(url, width, height),
          });
        }
      }
    }
  }

  function parseHdCandidateFromHtml(html, fbid) {
    const candidates = [];

    // 1. Parse complete <script type="application/json"> Relay payloads cleanly
    const scriptRe = /<script[^>]+type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let sMatch;
    while ((sMatch = scriptRe.exec(html)) !== null) {
      const jsonText = sMatch[1];
      if (!jsonText.includes('fbcdn.net')) continue;
      try {
        collectHdCandidatesFromTree(JSON.parse(jsonText), fbid, candidates);
      } catch {
        // Ignore partial/malformed script tags.
      }
    }

    // 2. Fallback brace-balanced extractor with no artificial 600-char limit
    if (candidates.length === 0) {
      extractBalancedJsonObjects(html, candidates);
    }

    // 3. OpenGraph fallback
    const ogMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    if (ogMatch) {
      const ogUrl = unescapeJsonUrl(ogMatch[1]);
      candidates.push({
        url: ogUrl,
        width: 0,
        height: 0,
        alt: '',
        priority: 1,
        isGridPreview: !isValidFbHdCandidate(ogUrl, 0, 0),
      });
    }

    const valid = candidates.filter(c => {
      if (!c.url || !c.url.includes('fbcdn.net')) return false;
      if (c.url.includes('t39.30808-1') || c.url.includes('t1.30497-1')) return false;
      if (/\/(?:p|s)(?:40|50|60|80|100|120|160|200|240|320|417)x/i.test(c.url)) return false;
      if (fbid && c.url.includes(fbid)) c.priority += 2;
      return true;
    });

    valid.sort((a, b) => {
      if (a.isGridPreview !== b.isGridPreview) return a.isGridPreview ? 1 : -1;
      const areaDiff = (b.width * b.height) - (a.width * a.height);
      if (areaDiff !== 0) return areaDiff;
      return b.priority - a.priority;
    });

    const top = valid[0] || null;
    if (top && top.isGridPreview && top.priority < 5) {
      return null;
    }
    return top;
  }

  function applyHdUpgrade(oldItem, hdUrl, width, height, alt) {
    const thumbUrl = oldItem.thumbUrl || oldItem.url;
    state.collected.delete(oldItem.url);
    state.upgradedGridUrls.set(oldItem.url, hdUrl);
    if (oldItem.fbid) {
      state.upgradedFbids.set(oldItem.fbid, hdUrl);
    }
    state.collected.set(hdUrl, {
      ...oldItem,
      url: hdUrl,
      thumbUrl,
      naturalWidth: width || oldItem.naturalWidth,
      naturalHeight: height || oldItem.naturalHeight,
      alt: alt || oldItem.alt,
      hdResolved: true,
      hdFailed: false,
    });
  }

  function markHdFailed(item) {
    const existing = state.collected.get(item.url);
    if (existing && !existing.hdResolved) {
      existing.hdFailed = true;
    }
  }

  /**
   * Stream HTML and abort early as soon as a valid HD JSON block is found,
   * avoiding downloading unnecessary trailing megabytes of HTML.
   */
  async function tryFetchHdForItem(item) {
    if (!item.photoPageUrl) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(item.photoPageUrl, {
        credentials: 'include',
        headers: { Accept: 'text/html,application/xhtml+xml' },
        signal: controller.signal,
      });
      if (!response.ok) return null;

      if (!response.body?.getReader) {
        const html = await response.text();
        return parseHdCandidateFromHtml(html, item.fbid);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let scanOffset = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (value) {
          buffer += decoder.decode(value, { stream: !done });
          // Check only when a closing </script> arrives after scanOffset
          const closeIdx = buffer.lastIndexOf('</script>');
          if (closeIdx > scanOffset) {
            const candidate = parseHdCandidateFromHtml(buffer.slice(0, closeIdx + 9), item.fbid);
            if (candidate && !candidate.isGridPreview) {
              controller.abort();
              return candidate;
            }
            scanOffset = closeIdx;
          }
        }
        if (done || buffer.length > 2_500_000) {
          break;
        }
      }

      return parseHdCandidateFromHtml(buffer, item.fbid);
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async function verifyCdnHeadCandidate(candidateUrl) {
    if (!candidateUrl) return false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      const res = await fetch(candidateUrl, { method: 'HEAD', signal: controller.signal });
      if (!res.ok) return false;
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      return ct.startsWith('image/');
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async function runLightboxHdWalk(targets) {
    const firstTarget = targets[0];
    if (!firstTarget?.photoPageUrl) return 0;

    const links = Array.from(document.querySelectorAll('a[href]'));
    const startAnchor = links.find(a => {
      const href = a.getAttribute('href') || '';
      if (firstTarget.fbid && href.includes(firstTarget.fbid)) return true;
      return toAbsoluteUrl(href) === firstTarget.photoPageUrl;
    });
    if (!startAnchor) return 0;

    startAnchor.scrollIntoView({ behavior: 'instant', block: 'center' });
    await new Promise(r => setTimeout(r, 120));

    const targetByFbid = new Map();
    for (const item of targets) {
      if (item.fbid) targetByFbid.set(item.fbid, item);
    }

    startAnchor.click();
    let upgraded = 0;
    let lastSrc = '';
    let consecutiveMisses = 0;
    const visitedFbids = new Set();
    const maxSteps = targets.length + 6;

    try {
      for (let step = 0; step < maxSteps && !state.stopRequested; step += 1) {
        let viewerImg = null;
        // Wait at most 2.4 seconds (16 * 150ms) per photo so we fail fast if lightbox never opens
        for (let wait = 0; wait < 16 && !state.stopRequested; wait += 1) {
          const scope = document.querySelector('[role="dialog"]') || document.querySelector('div[role="main"]') || document;
          const imgs = Array.from(scope.querySelectorAll('img[data-visualcompletion="media-vc-image"], img'));
          const candidate = imgs.find(img => {
            const src = img.currentSrc || img.src || '';
            if (!src || !src.includes('fbcdn.net')) return false;
            if (src === lastSrc) return false;
            if (img.naturalWidth < 450 && img.naturalHeight < 450) return false;
            if (FB_PREVIEW_STP.test(src) || /t39\.30808-1/.test(src)) return false;
            return true;
          });
          if (candidate && candidate.complete && candidate.naturalWidth > 0) {
            viewerImg = candidate;
            break;
          }
          await new Promise(r => setTimeout(r, 150));
        }

        if (viewerImg) {
          consecutiveMisses = 0;
          const src = viewerImg.currentSrc || viewerImg.src;
          lastSrc = src;
          const currentFbid = extractFbidFromUrl(window.location.href);

          if (currentFbid && visitedFbids.has(currentFbid)) {
            break;
          }
          if (currentFbid) visitedFbids.add(currentFbid);

          const matchedItem = (currentFbid && targetByFbid.get(currentFbid)) || targets[step];
          if (matchedItem) {
            applyHdUpgrade(
              matchedItem,
              src,
              viewerImg.naturalWidth,
              viewerImg.naturalHeight,
              viewerImg.alt || matchedItem.alt,
            );
            upgraded += 1;
            emitProgress(false, { hdDone: upgraded, hdTotal: targets.length });
          }
        } else {
          consecutiveMisses += 1;
          if (consecutiveMisses >= 3) {
            break;
          }
        }

        if (visitedFbids.size >= targets.length) break;

        const nextBtn =
          document.querySelector('[role="dialog"] [aria-label="Next photo" i]') ||
          document.querySelector('[role="dialog"] [aria-label="Next" i]') ||
          document.querySelector('[aria-label="Next photo" i]');
        if (nextBtn) {
          nextBtn.click();
        } else {
          document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, bubbles: true }));
        }
        await new Promise(r => setTimeout(r, 320));
      }
    } finally {
      const closeBtn = document.querySelector('[role="dialog"] [aria-label="Close" i]');
      if (closeBtn) {
        closeBtn.click();
      } else {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true }));
      }
    }

    return upgraded;
  }

  async function resolveFullHd(options = {}) {
    checkRouteChangeAndReset();
    if (state.resolvingHd) return { started: true, alreadyRunning: true };
    scanDom();

    const allowLightbox = Boolean(options.allowLightbox);
    const retryFailed = Boolean(options.retryFailed);

    const allPending = Array.from(state.collected.values()).filter(
      item =>
        !item.isPageCover &&
        !item.isCircular &&
        !item.inAvatarContext &&
        !item.hdResolved &&
        (item.photoPageUrl || item.fbid || item.upgradeCandidateUrl) &&
        (retryFailed || !item.hdFailed),
    );

    if (!allPending.length) {
      emitProgress(true, { hdDone: 0, hdTotal: 0 });
      return { started: false, total: 0 };
    }

    state.resolvingHd = true;
    state.stopRequested = false;
    emitProgress(false, { hdDone: 0, hdTotal: allPending.length });

    (async () => {
      let upgraded = 0;
      let notice = '';
      try {
        // Tier 0 (0 extra bytes): Apply any HD URLs already captured by MAIN-world Relay/GraphQL hook
        const mainStatus = isFacebookHost() ? await callMainWorld('getStatus') : null;
        const cachedByFbid = mainStatus?.byFbid || {};
        const remaining = [];

        for (const item of allPending) {
          if (item.fbid && cachedByFbid[item.fbid]?.url) {
            const c = cachedByFbid[item.fbid];
            applyHdUpgrade(item, c.url, c.width, c.height, c.alt || item.alt);
            upgraded += 1;
          } else {
            remaining.push(item);
          }
        }
        if (upgraded > 0) {
          emitProgress(false, { hdDone: upgraded, hdTotal: allPending.length });
        }

        // Non-Facebook CDN HEAD probe (headers only, 0 image bytes)
        const webTargets = remaining.filter(i => !i.photoPageUrl && i.upgradeCandidateUrl);
        if (webTargets.length > 0 && !state.stopRequested) {
          let wIdx = 0;
          const workerCount = Math.min(4, webTargets.length);
          await Promise.all(
            Array.from({ length: workerCount }, async () => {
              while (!state.stopRequested) {
                const idx = wIdx++;
                if (idx >= webTargets.length) break;
                const item = webTargets[idx];
                const ok = await verifyCdnHeadCandidate(item.upgradeCandidateUrl);
                if (ok) {
                  applyHdUpgrade(item, item.upgradeCandidateUrl, 0, 0, item.alt);
                  upgraded += 1;
                } else {
                  markHdFailed(item);
                }
              }
            }),
          );
          emitProgress(false, { hdDone: upgraded, hdTotal: allPending.length });
        }

        // Facebook album targets
        const fbTargets = remaining.filter(i => i.photoPageUrl || i.fbid);
        let unresolvedFb = fbTargets;

        // Tier 1: Lightweight GraphQL JSON query (~5 KB per photo, 0 images downloaded)
        if (unresolvedFb.length > 0 && mainStatus?.hasGraphqlConfig && !state.stopRequested) {
          const first = unresolvedFb[0];
          const probeRes = await callMainWorld('queryPhotoHd', {
            fbid: first.fbid,
            mediasetToken: first.setToken || getPageAlbumSet(),
          });
          if (probeRes?.candidate?.url) {
            applyHdUpgrade(first, probeRes.candidate.url, probeRes.candidate.width, probeRes.candidate.height, probeRes.candidate.alt || first.alt);
            upgraded += 1;
            emitProgress(false, { hdDone: upgraded, hdTotal: allPending.length });

            const nextWave = [];
            let gIdx = 1;
            let lastEmit = Date.now();
            const workerCount = Math.min(4, unresolvedFb.length - 1);
            await Promise.all(
              Array.from({ length: workerCount }, async () => {
                while (!state.stopRequested) {
                  const idx = gIdx++;
                  if (idx >= unresolvedFb.length) break;
                  const item = unresolvedFb[idx];
                  const res = await callMainWorld('queryPhotoHd', {
                    fbid: item.fbid,
                    mediasetToken: item.setToken || getPageAlbumSet(),
                  });
                  if (res?.candidate?.url) {
                    applyHdUpgrade(item, res.candidate.url, res.candidate.width, res.candidate.height, res.candidate.alt || item.alt);
                    upgraded += 1;
                  } else {
                    nextWave.push(item);
                  }
                  const now = Date.now();
                  if (now - lastEmit >= 400) {
                    lastEmit = now;
                    emitProgress(false, { hdDone: upgraded, hdTotal: allPending.length });
                  }
                }
              }),
            );
            unresolvedFb = nextWave;
          }
        }

        // Tier 2: Streaming early-abort HTML JSON parser (0 images downloaded)
        if (unresolvedFb.length > 0 && !state.stopRequested) {
          const probe = await tryFetchHdForItem(unresolvedFb[0]);
          if (probe && probe.url && probe.url !== unresolvedFb[0].url) {
            applyHdUpgrade(unresolvedFb[0], probe.url, probe.width, probe.height, probe.alt || unresolvedFb[0].alt);
            upgraded += 1;
            emitProgress(false, { hdDone: upgraded, hdTotal: allPending.length });

            const stillUnresolved = [];
            let nextIdx = 1;
            let lastEmit = Date.now();
            const workerCount = Math.min(4, unresolvedFb.length - 1);
            await Promise.all(
              Array.from({ length: workerCount }, async () => {
                while (!state.stopRequested) {
                  const index = nextIdx++;
                  if (index >= unresolvedFb.length) break;
                  const item = unresolvedFb[index];
                  const hd = await tryFetchHdForItem(item);
                  if (hd && hd.url && hd.url !== item.url) {
                    applyHdUpgrade(item, hd.url, hd.width, hd.height, hd.alt || item.alt);
                    upgraded += 1;
                  } else {
                    markHdFailed(item);
                    stillUnresolved.push(item);
                  }
                  const now = Date.now();
                  if (now - lastEmit >= 400) {
                    lastEmit = now;
                    emitProgress(false, { hdDone: upgraded, hdTotal: allPending.length });
                  }
                }
              }),
            );
            unresolvedFb = stillUnresolved;
          } else if (allowLightbox && !state.stopRequested) {
            // Tier 3: Optional explicit Lightbox fallback (only when user opted in)
            const lbUpgraded = await runLightboxHdWalk(unresolvedFb);
            upgraded += lbUpgraded;
            unresolvedFb = unresolvedFb.filter(item => !state.upgradedFbids.has(item.fbid));
            for (const item of unresolvedFb) markHdFailed(item);
          } else {
            for (const item of unresolvedFb) markHdFailed(item);
            notice =
              'Zero-download mode: Facebook withheld SSR HD metadata for remaining items. Open 1 photo on Facebook to unlock live GraphQL, or enable Lightbox fallback in Settings.';
          }
        }
      } finally {
        state.resolvingHd = false;
        state.stopRequested = false;
        emitProgress(true, { hdDone: upgraded, hdTotal: allPending.length, hdNotice: notice });
      }
    })();

    return { started: true, total: allPending.length };
  }

  function clearCollected() {
    state.collected.clear();
    state.upgradedGridUrls.clear();
    state.upgradedFbids.clear();
    return { cleared: true };
  }

  window.__smartPhotoExtractor = {
    scanNow: () => ({
      pageUrl: window.location.href,
      pageTitle: document.title,
      scrolling: state.scrolling,
      resolvingHd: state.resolvingHd,
      items: scanDom(),
    }),
    startAutoScroll,
    stopAutoScroll,
    resolveFullHd,
    clearCollected,
    getStatus: () => ({
      pageUrl: window.location.href,
      pageTitle: document.title,
      scrolling: state.scrolling,
      resolvingHd: state.resolvingHd,
      count: state.collected.size,
    }),
  };
})();
