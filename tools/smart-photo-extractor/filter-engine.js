/**
 * Smart Photo Filter Engine
 * Classifies raw extracted image candidates into Real Photos vs. filtered clutter
 * (avatars, page covers, grid-cropped thumbnails, UI sprites, emojis, duplicates)
 * while preserving the highest-resolution version of duplicate assets.
 */

export const SIZE_PRESETS = {
  any: { label: 'Any Size', minLongEdge: 0, minShortEdge: 0, minArea: 0 },
  balanced: { label: 'Standard (450px+)', minLongEdge: 450, minShortEdge: 220, minArea: 120000 },
  hd: { label: 'Full HD (720px+)', minLongEdge: 720, minShortEdge: 360, minArea: 320000 },
  uhd: { label: 'Large HD (1000px+)', minLongEdge: 1000, minShortEdge: 500, minArea: 650000 },
};

const STATIC_UI_HOST_PATTERNS = [
  /^static\.xx\.fbcdn\.net$/i,
  /^z-m-static\.xx\.fbcdn\.net$/i,
  /^static\.cdninstagram\.com$/i,
];

const FB_AVATAR_PATH_PATTERNS = [
  /\/t39\.30808-1\//i,
  /\/t1\.30497-1\//i,
];

const STATIC_UI_PATH_PATTERNS = [
  /\/rsrc\.php\//i,
  /\/images\/emoji\.php\//i,
  /\/emoji(?:\.|\/|-|_)/i,
  /\/favicon(?:\.|\/|-|_)/i,
  /\/sprite(?:s)?(?:\.|\/|-|_)/i,
  /\/badge(?:s)?(?:\.|\/|-|_)/i,
  /\/reaction(?:s)?(?:\.|\/|-|_)/i,
  /(?:^|\/)(?:blank|spacer|pixel|transparent|1x1)\.(?:gif|png|webp|jpg)$/i,
  /\.svg(?:$|\?)/i,
];

const AVATAR_TEXT_PATTERNS = [
  /\bprofile\s*(?:photo|picture|image|pic)\b/i,
  /\bavatar\b/i,
  /\buser\s*icon\b/i,
];

const UI_TEXT_PATTERNS = [
  /^(?:like|love|care|haha|wow|sad|angry)$/i,
  /\bverified\s*account\b/i,
];

const FB_PREVIEW_STP_PATTERN =
  /[?&]stp=[^&]*(?:s417x417|p480x480|s320x320|p320x320|s552x414|p552x414|s600x600|p600x600|s370x247|p206x206|c\d+\.\d+\.\d+\.\d+)/i;

/**
 * Extract crop/resize dimensions from Facebook or CMS image URLs
 * (e.g., p50x50, s417x417, p960x960, or -300x200.jpg).
 */
export function extractUrlDimensionHint(urlString) {
  try {
    const match = urlString.match(/(?:^|[/_?&=-])(?:p|s)(\d{2,4})x(\d{2,4})(?:[/_&.-]|$)/i);
    if (match) {
      return {
        width: Number.parseInt(match[1], 10),
        height: Number.parseInt(match[2], 10),
      };
    }
    const wpMatch = urlString.match(/-(\d{2,4})x(\d{2,4})(?=\.(?:jpe?g|png|webp|avif)(?:$|\?))/i);
    if (wpMatch) {
      return {
        width: Number.parseInt(wpMatch[1], 10),
        height: Number.parseInt(wpMatch[2], 10),
      };
    }
  } catch {
    // Ignore malformed patterns.
  }
  return null;
}

/**
 * Unwrap proxy image URLs (such as Next.js /_next/image) or derive deterministic
 * full-resolution URL candidates for common CMS/CDN patterns without downloading files.
 */
export function unwrapProxyAndCdnUrl(rawUrl, pageUrl = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const base = pageUrl || rawUrl;
    const parsed = new URL(rawUrl, base);

    // Unwrap Next.js image optimization proxy: /_next/image?url=...&w=...
    if (parsed.pathname.includes('/_next/image')) {
      const inner = parsed.searchParams.get('url');
      if (inner) {
        const resolved = new URL(inner, parsed.origin);
        if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
          return resolved.href;
        }
      }
    }

    // WordPress Jetpack Photon / i*.wp.com
    if (/^i\d\.wp\.com$/i.test(parsed.hostname)) {
      const clean = new URL(parsed.href);
      clean.searchParams.delete('resize');
      clean.searchParams.delete('fit');
      clean.searchParams.delete('w');
      clean.searchParams.delete('h');
      return clean.href;
    }

    // Unsplash / Pexels small-width query params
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

/**
 * Derive an unresized candidate URL for common CMS thumbnails (WordPress/Shopify)
 * to verify via lightweight HEAD request rather than guessing blindly.
 */
export function buildCdnUpgradeCandidate(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  try {
    const parsed = new URL(rawUrl);
    if (parsed.hostname.includes('fbcdn.net')) {
      // Never mutate signed fbcdn URLs; signed hashes (oh/oe) require exact URLs from Relay/DOM.
      return '';
    }

    // WordPress dimension suffix: photo-300x200.jpg -> photo.jpg
    const wpStripped = parsed.pathname.replace(/-\d{2,4}x\d{2,4}(?=\.(?:jpe?g|png|webp|avif)$)/i, '');
    if (wpStripped !== parsed.pathname) {
      const next = new URL(parsed.href);
      next.pathname = wpStripped;
      return next.href;
    }

    // Shopify size suffix: photo_400x400.jpg or _medium.jpg -> photo.jpg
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

/**
 * Detect Facebook cropped/resized grid and feed thumbnails (e.g. s417x417, p480x480, s552x414)
 * that are low-res previews rather than full-resolution photos.
 */
export function isGridCropThumbnail(item, dims) {
  const url = item.url || '';
  if (item.hdResolved) return false;
  if (/fbcdn\.net/i.test(url)) {
    const hint = extractUrlDimensionHint(url);
    if (hint && Math.max(hint.width, hint.height) <= 480) {
      return true;
    }
    if (FB_PREVIEW_STP_PATTERN.test(url)) {
      if (Math.max(dims.width, dims.height) <= 600 || Boolean(item.photoPageUrl || item.fbid)) {
        return true;
      }
    }
  }
  if (
    dims.width > 0 &&
    dims.width === dims.height &&
    dims.width <= 450 &&
    Boolean(item.photoPageUrl)
  ) {
    return true;
  }
  return false;
}

export function isPendingHdCandidate(item) {
  if (!item) return false;
  return Boolean(item.photoPageUrl || item.fbid || item.upgradeCandidateUrl) &&
    !item.hdResolved &&
    !item.isPageCover &&
    !item.isCircular &&
    !item.inAvatarContext;
}

/**
 * Derive a stable deduplication key so multiple crops/sizes of the same photo
 * collapse to the highest-resolution candidate.
 */
export function getAssetDedupeKey(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.hostname.includes('fbcdn.net')) {
      const fbFilenameMatch = url.pathname.match(/(\d+_\d+_\d+_[a-z])(?:\.[a-z0-9]+)?$/i);
      if (fbFilenameMatch) {
        return `fb:${fbFilenameMatch[1]}`;
      }
      const lastSegment = url.pathname.split('/').filter(Boolean).pop();
      if (lastSegment) {
        return `fbpath:${lastSegment}`;
      }
    }
    const pathname = url.pathname;
    if (pathname && pathname !== '/' && !/\/(?:image|img|photo|proxy|resize)$/i.test(pathname)) {
      return `path:${url.origin}${pathname}`;
    }
    return `exact:${url.href}`;
  } catch {
    return `raw:${rawUrl}`;
  }
}

export function getEffectiveDimensions(item) {
  const natW = Number(item.naturalWidth) || 0;
  const natH = Number(item.naturalHeight) || 0;
  const renW = Number(item.renderWidth) || 0;
  const renH = Number(item.renderHeight) || 0;
  const hint = extractUrlDimensionHint(item.url);

  const width = Math.max(natW, hint?.width || 0, natW === 0 ? renW : 0);
  const height = Math.max(natH, hint?.height || 0, natH === 0 ? renH : 0);
  return { width, height, area: width * height };
}

function isValidImportUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !parsed.port &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

function matchesAspectFilter(dims, aspectFilter) {
  if (!aspectFilter || aspectFilter === 'all') return true;
  if (dims.width <= 0 || dims.height <= 0) return true;
  const ratio = dims.width / dims.height;
  if (aspectFilter === 'landscape') return ratio > 1.12;
  if (aspectFilter === 'portrait') return ratio < 0.89;
  if (aspectFilter === 'square') return ratio >= 0.89 && ratio <= 1.12;
  return true;
}

/**
 * Evaluate and classify all raw items under the active filter settings.
 */
export function evaluateItems(rawItems, options = {}) {
  const {
    preset = 'balanced',
    hideUiAndAvatars = true,
    hideGridCrops = true,
    deduplicate = true,
    hdOnly = false,
    aspectFilter = 'all',
    searchQuery = '',
    forceIncludedUrls = new Set(),
  } = options;

  const sizeRule = SIZE_PRESETS[preset] || SIZE_PRESETS.balanced;
  const query = searchQuery.trim().toLowerCase();

  const evaluated = rawItems.map(item => {
    const reasons = [];
    const dims = getEffectiveDimensions(item);
    const longEdge = Math.max(dims.width, dims.height);
    const shortEdge = Math.min(dims.width, dims.height);

    let parsedUrl = null;
    try {
      parsedUrl = new URL(item.url);
    } catch {
      // Handled below.
    }

    if (!isValidImportUrl(item.url) || !parsedUrl) {
      reasons.push('Unsupported URL');
    }

    const host = parsedUrl?.hostname || '';
    const fullUrl = item.url;
    const altText = (item.alt || '').trim();

    if (hideUiAndAvatars) {
      if (
        STATIC_UI_HOST_PATTERNS.some(re => re.test(host)) ||
        STATIC_UI_PATH_PATTERNS.some(re => re.test(fullUrl))
      ) {
        if (/emoji/i.test(fullUrl)) {
          reasons.push('Emoji / Reaction');
        } else {
          reasons.push('UI / Static Asset');
        }
      }

      if (UI_TEXT_PATTERNS.some(re => re.test(altText))) {
        reasons.push('UI / Reaction');
      }

      if (
        item.isCircular ||
        item.inAvatarContext ||
        FB_AVATAR_PATH_PATTERNS.some(re => re.test(fullUrl)) ||
        AVATAR_TEXT_PATTERNS.some(re => re.test(altText))
      ) {
        reasons.push('Avatar / Profile');
      }

      if (item.isPageCover) {
        reasons.push('Page Cover / Header');
      }

      if (item.inNavOrChrome && longEdge < 500) {
        reasons.push('Nav / Header UI');
      }

      if (dims.width > 0 && dims.height > 0 && dims.width <= 4 && dims.height <= 4) {
        reasons.push('Tracking Pixel');
      }
    }

    if (hideGridCrops && isGridCropThumbnail(item, dims)) {
      reasons.push('Grid Crop');
    }

    if (hdOnly && !item.hdResolved && Boolean(item.photoPageUrl || item.fbid)) {
      reasons.push('Unresolved Preview');
    }

    if (sizeRule.minLongEdge > 0) {
      if (dims.width === 0 && dims.height === 0) {
        if (item.renderWidth > 0 && item.renderWidth < 100 && item.renderHeight < 100) {
          reasons.push('Too Small');
        }
      } else if (
        longEdge < sizeRule.minLongEdge ||
        shortEdge < sizeRule.minShortEdge ||
        dims.area < sizeRule.minArea
      ) {
        reasons.push('Too Small');
      }
    }

    if (!matchesAspectFilter(dims, aspectFilter)) {
      reasons.push('Aspect Mismatch');
    }

    const dedupeKey = getAssetDedupeKey(item.url);
    const isPendingHd = isPendingHdCandidate(item);

    return {
      ...item,
      effectiveWidth: dims.width,
      effectiveHeight: dims.height,
      effectiveArea: dims.area,
      dedupeKey,
      isPendingHd,
      reasons,
    };
  });

  if (deduplicate) {
    const bestByKey = new Map();
    for (const entry of evaluated) {
      if (!isValidImportUrl(entry.url)) continue;
      const existing = bestByKey.get(entry.dedupeKey);
      if (!existing) {
        bestByKey.set(entry.dedupeKey, entry);
        continue;
      }
      const existingPenalty = existing.reasons.length > 0 ? 1 : 0;
      const entryPenalty = entry.reasons.length > 0 ? 1 : 0;
      const existingHdRank = existing.hdResolved ? 1 : 0;
      const entryHdRank = entry.hdResolved ? 1 : 0;
      if (
        entryPenalty < existingPenalty ||
        (entryPenalty === existingPenalty && entryHdRank > existingHdRank) ||
        (entryPenalty === existingPenalty && entryHdRank === existingHdRank && entry.effectiveArea > existing.effectiveArea)
      ) {
        bestByKey.set(entry.dedupeKey, entry);
      }
    }

    for (const entry of evaluated) {
      const winner = bestByKey.get(entry.dedupeKey);
      if (winner && winner.url !== entry.url) {
        entry.reasons.push('Duplicate Asset');
      }
    }
  }

  return evaluated
    .map(entry => {
      const forced = forceIncludedUrls.has(entry.url);
      const isReal = forced || entry.reasons.length === 0;
      return {
        ...entry,
        isReal,
        forced,
      };
    })
    .filter(entry => {
      if (!query) return true;
      return (
        entry.url.toLowerCase().includes(query) ||
        (entry.alt && entry.alt.toLowerCase().includes(query))
      );
    });
}
