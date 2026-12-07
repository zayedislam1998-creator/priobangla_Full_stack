/**
 * Smart Photo Filter Engine
 * Classifies raw extracted image candidates into Real Photos vs. filtered clutter
 * (avatars, UI sprites, emojis, small thumbnails, tracking pixels, duplicates)
 * while preserving the highest-resolution version of duplicate assets.
 */

export const SIZE_PRESETS = {
  any: { label: 'Any Size', minLongEdge: 0, minShortEdge: 0, minArea: 0 },
  balanced: { label: 'Balanced (250px+)', minLongEdge: 250, minShortEdge: 140, minArea: 42000 },
  album: { label: 'Album Grid (350px+)', minLongEdge: 350, minShortEdge: 180, minArea: 80000 },
  hd: { label: 'HD Only (720px+)', minLongEdge: 720, minShortEdge: 360, minArea: 320000 },
};

const STATIC_UI_HOST_PATTERNS = [
  /^static\.xx\.fbcdn\.net$/i,
  /^z-m-static\.xx\.fbcdn\.net$/i,
  /^static\.cdninstagram\.com$/i,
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

/**
 * Extract Facebook crop/resize hint from URL (e.g., p50x50, s160x160, p960x960).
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
  } catch {
    // Ignore malformed patterns.
  }
  return null;
}

/**
 * Derive a stable deduplication key so multiple crops/sizes of the same photo
 * collapse to the highest-resolution candidate.
 */
export function getAssetDedupeKey(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.hostname.includes('fbcdn.net')) {
      // Standard Facebook asset filenames look like: 472910234_1023456789_987654321_n.jpg
      const fbFilenameMatch = url.pathname.match(/(\d+_\d+_\d+_[a-z])(?:\.[a-z0-9]+)?$/i);
      if (fbFilenameMatch) {
        return `fb:${fbFilenameMatch[1]}`;
      }
      const lastSegment = url.pathname.split('/').filter(Boolean).pop();
      if (lastSegment) {
        return `fbpath:${lastSegment}`;
      }
    }
    // Generic CDN deduplication by origin + pathname (ignoring cache/resize query params unless path is generic)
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

/**
 * Evaluate and classify all raw items under the active filter settings.
 */
export function evaluateItems(rawItems, options = {}) {
  const {
    preset = 'balanced',
    hideUiAndAvatars = true,
    deduplicate = true,
    searchQuery = '',
    forceIncludedUrls = new Set(),
  } = options;

  const sizeRule = SIZE_PRESETS[preset] || SIZE_PRESETS.balanced;
  const query = searchQuery.trim().toLowerCase();

  // First pass: evaluate intrinsic rules per item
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
        AVATAR_TEXT_PATTERNS.some(re => re.test(altText))
      ) {
        reasons.push('Avatar / Profile');
      }

      if (item.inNavOrChrome && longEdge < 500) {
        reasons.push('Nav / Header UI');
      }

      if (dims.width > 0 && dims.height > 0 && dims.width <= 4 && dims.height <= 4) {
        reasons.push('Tracking Pixel');
      }
    }

    // Check size preset (only when dimensions are known, or if clearly tiny in DOM)
    if (sizeRule.minLongEdge > 0) {
      if (dims.width === 0 && dims.height === 0) {
        // Unknown dimensions (e.g. still loading or background image without natural dims)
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

    const dedupeKey = getAssetDedupeKey(item.url);

    return {
      ...item,
      effectiveWidth: dims.width,
      effectiveHeight: dims.height,
      effectiveArea: dims.area,
      dedupeKey,
      reasons,
    };
  });

  // Second pass: deduplicate keeping highest-resolution candidate
  if (deduplicate) {
    const bestByKey = new Map();
    for (const entry of evaluated) {
      if (!isValidImportUrl(entry.url)) continue;
      const existing = bestByKey.get(entry.dedupeKey);
      if (!existing) {
        bestByKey.set(entry.dedupeKey, entry);
        continue;
      }
      // Prefer non-filtered, then higher resolution, then earlier DOM order
      const existingPenalty = existing.reasons.length > 0 ? 1 : 0;
      const entryPenalty = entry.reasons.length > 0 ? 1 : 0;
      if (
        entryPenalty < existingPenalty ||
        (entryPenalty === existingPenalty && entry.effectiveArea > existing.effectiveArea)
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

  // Final status & search filtering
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
