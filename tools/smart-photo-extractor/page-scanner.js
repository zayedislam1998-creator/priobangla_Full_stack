/**
 * In-page DOM scanner and auto-scroll collector.
 * Executed inside the active webpage via chrome.scripting.executeScript.
 * Exposes window.__smartPhotoExtractor for scan, auto-scroll, and status operations.
 */
(() => {
  if (window.__smartPhotoExtractorInstalled) {
    return;
  }
  window.__smartPhotoExtractorInstalled = true;

  const state = {
    scrolling: false,
    stopRequested: false,
    collected: new Map(), // url -> raw item metadata
    observer: null,
    scrollTicks: 0,
    idleTicks: 0,
    lastHeight: 0,
  };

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

  function pickBestFromSrcset(srcset) {
    if (!srcset || typeof srcset !== 'string') return '';
    // Split candidates only at whitespace before a new URL start, preserving commas inside URLs.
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

  function hasAvatarContext(el, rect, alt) {
    if (el.tagName?.toLowerCase() === 'image') {
      // SVG <image> elements on Facebook and modern apps are predominantly circular user avatars.
      return true;
    }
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

    // Small square images inside user profile links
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

  function upsertCandidate(item) {
    if (!item || !item.url) return;
    const prev = state.collected.get(item.url);
    if (!prev) {
      state.collected.set(item.url, item);
      return;
    }
    // Upgrade metadata if newly measured dimensions are larger/clearer
    const prevArea = (prev.naturalWidth || 0) * (prev.naturalHeight || 0);
    const nextArea = (item.naturalWidth || 0) * (item.naturalHeight || 0);
    if (nextArea > prevArea) {
      state.collected.set(item.url, { ...prev, ...item });
    } else if (!prev.alt && item.alt) {
      prev.alt = item.alt;
    }
  }

  function scanDom() {
    // 1. Standard <img> elements + <picture><source> + lazy data attributes
    const imgs = document.querySelectorAll('img');
    for (const img of imgs) {
      const rect = img.getBoundingClientRect();
      const candidates = [
        pickBestFromSrcset(img.getAttribute('srcset')),
        toAbsoluteUrl(img.currentSrc),
        toAbsoluteUrl(img.getAttribute('src')),
        toAbsoluteUrl(img.getAttribute('data-src')),
        toAbsoluteUrl(img.getAttribute('data-original')),
        toAbsoluteUrl(img.getAttribute('data-full')),
        toAbsoluteUrl(img.getAttribute('data-lazy-src')),
      ];

      // Check <picture> sources if present
      const picture = img.closest('picture');
      if (picture) {
        for (const source of picture.querySelectorAll('source')) {
          const fromSource = pickBestFromSrcset(source.getAttribute('srcset'));
          if (fromSource) candidates.unshift(fromSource);
        }
      }

      const bestUrl = candidates.find(Boolean);
      if (!bestUrl) continue;

      const alt = (img.getAttribute('alt') || img.getAttribute('aria-label') || '').trim().slice(0, 160);
      upsertCandidate({
        url: bestUrl,
        naturalWidth: img.naturalWidth || 0,
        naturalHeight: img.naturalHeight || 0,
        renderWidth: Math.round(rect.width),
        renderHeight: Math.round(rect.height),
        alt,
        isCircular: isElementCircular(img, rect),
        inAvatarContext: hasAvatarContext(img, rect, alt),
        inNavOrChrome: isInsideNavOrChrome(img),
        sourceType: img.getAttribute('srcset') ? 'srcset' : 'img',
      });
    }

    // 2. SVG <image> elements (captured so All Detected can expose them if desired, tagged as avatar)
    const svgImages = document.querySelectorAll('svg image');
    for (const svgImg of svgImages) {
      const href =
        svgImg.getAttribute('xlink:href') ||
        svgImg.getAttribute('href') ||
        '';
      const url = toAbsoluteUrl(href);
      if (!url) continue;
      const rect = svgImg.getBoundingClientRect();
      upsertCandidate({
        url,
        naturalWidth: 0,
        naturalHeight: 0,
        renderWidth: Math.round(rect.width),
        renderHeight: Math.round(rect.height),
        alt: svgImg.closest('svg')?.getAttribute('aria-label') || '',
        isCircular: true,
        inAvatarContext: true,
        inNavOrChrome: isInsideNavOrChrome(svgImg),
        sourceType: 'svg-image',
      });
    }

    // 3. Large background-image elements (e.g. gallery cards using CSS background-image)
    const bgEls = document.querySelectorAll('[style*="background-image"]');
    for (const el of bgEls) {
      const rect = el.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 120) continue;
      const bg = el.style.backgroundImage || '';
      const match = bg.match(/url\((['"]?)(.*?)\1\)/i);
      const url = toAbsoluteUrl(match?.[2]);
      if (!url) continue;
      upsertCandidate({
        url,
        naturalWidth: 0,
        naturalHeight: 0,
        renderWidth: Math.round(rect.width),
        renderHeight: Math.round(rect.height),
        alt: (el.getAttribute('aria-label') || '').trim().slice(0, 160),
        isCircular: isElementCircular(el, rect),
        inAvatarContext: false,
        inNavOrChrome: isInsideNavOrChrome(el),
        sourceType: 'bg',
      });
    }

    return Array.from(state.collected.values());
  }

  function findScrollTarget() {
    const docScroller = document.scrollingElement || document.documentElement;
    if (docScroller && docScroller.scrollHeight > window.innerHeight + 40) {
      return {
        type: 'window',
        getScrollHeight: () => docScroller.scrollHeight,
        scrollStep: () => window.scrollBy({ top: Math.max(500, Math.round(window.innerHeight * 0.85)), behavior: 'smooth' }),
        atBottom: () => window.scrollY + window.innerHeight >= docScroller.scrollHeight - 24,
      };
    }

    // Fallback for modal / nested scroll containers
    let bestEl = null;
    let bestScrollable = 0;
    for (const el of document.querySelectorAll('div, main, section')) {
      const diff = el.scrollHeight - el.clientHeight;
      if (diff > bestScrollable && el.clientHeight > 300) {
        const style = window.getComputedStyle(el);
        if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
          bestScrollable = diff;
          bestEl = el;
        }
      }
    }

    if (bestEl) {
      return {
        type: 'element',
        getScrollHeight: () => bestEl.scrollHeight,
        scrollStep: () => bestEl.scrollBy({ top: Math.max(400, Math.round(bestEl.clientHeight * 0.85)), behavior: 'smooth' }),
        atBottom: () => bestEl.scrollTop + bestEl.clientHeight >= bestEl.scrollHeight - 24,
      };
    }

    return {
      type: 'window',
      getScrollHeight: () => docScroller.scrollHeight,
      scrollStep: () => window.scrollBy({ top: 650, behavior: 'smooth' }),
      atBottom: () => window.scrollY + window.innerHeight >= docScroller.scrollHeight - 24,
    };
  }

  function emitProgress(done = false) {
    try {
      chrome.runtime.sendMessage({
        type: 'SPE_SCAN_UPDATE',
        pageUrl: window.location.href,
        pageTitle: document.title,
        scrolling: state.scrolling,
        done,
        items: Array.from(state.collected.values()),
      });
    } catch {
      // Side panel might be closed; ignore.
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
    if (state.scrolling) {
      return { started: true, alreadyRunning: true };
    }
    state.scrolling = true;
    state.stopRequested = false;
    state.scrollTicks = 0;
    state.idleTicks = 0;
    state.lastHeight = 0;

    startObserver();
    scanDom();
    emitProgress(false);

    const scroller = findScrollTarget();
    const maxTicks = 120; // Safety ceiling (~2 minutes max)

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

          // Wait up to 4 consecutive idle checks at the bottom before finishing
          if (state.idleTicks >= 4) {
            break;
          }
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
    stopObserver();
    const items = scanDom();
    emitProgress(true);
    return { stopped: true, count: items.length };
  }

  function clearCollected() {
    state.collected.clear();
    return { cleared: true };
  }

  window.__smartPhotoExtractor = {
    scanNow: () => ({
      pageUrl: window.location.href,
      pageTitle: document.title,
      scrolling: state.scrolling,
      items: scanDom(),
    }),
    startAutoScroll,
    stopAutoScroll,
    clearCollected,
    getStatus: () => ({
      pageUrl: window.location.href,
      pageTitle: document.title,
      scrolling: state.scrolling,
      count: state.collected.size,
    }),
  };
})();
