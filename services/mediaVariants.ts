import type { MediaFileRecord, MediaVariant } from '../domain/media';

/**
 * The media API currently publishes 32, 320, 640, 1280 and 1920px variants.
 * Keep selection width-based instead of relying on a particular key so older
 * records and future variant sets stay responsive as well.
 */
export type MediaVariantUsage = 'thumbnail' | 'card' | 'display';

type MediaWithVariants = Pick<MediaFileRecord, 'original' | 'variants' | 'width' | 'height'>;

const targetWidths: Record<MediaVariantUsage, number> = {
  thumbnail: 320,
  card: 640,
  display: 1280,
};

const variantsFor = (file: MediaWithVariants): MediaVariant[] =>
  Object.values(file.variants || {})
    .filter((variant): variant is MediaVariant => Boolean(variant?.url) && Number(variant.width) > 0)
    .sort((a, b) => a.width - b.width);

/** Select the smallest generated variant that can satisfy the rendered use. */
export const mediaVariantUrl = (
  file: MediaWithVariants | null | undefined,
  usage: MediaVariantUsage = 'card',
): string => {
  if (!file) return '';
  const variants = variantsFor(file);
  const target = targetWidths[usage];
  return variants.find(variant => variant.width >= target)?.url
    || variants.at(-1)?.url
    || file.original?.url
    || '';
};

/** URLs persisted in display manifests for their distinct rendering contexts. */
export const displayMediaUrls = (file: MediaWithVariants) => ({
  thumbnailUrl: mediaVariantUrl(file, 'thumbnail'),
  cardUrl: mediaVariantUrl(file, 'card'),
  displayUrl: mediaVariantUrl(file, 'display'),
  width: file.width || file.original?.width,
  height: file.height || file.original?.height,
});
