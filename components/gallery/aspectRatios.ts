export const CARD_ASPECT_OPTIONS = [
  { value: 'square', label: '1:1 Square' },
  { value: 'landscape', label: '4:3 Landscape' },
  { value: 'photo', label: '3:2 Photo' },
  { value: 'wide', label: '16:9 Widescreen' },
  { value: 'cinematic', label: '21:9 Cinematic' },
  { value: 'banner', label: '4:1 Panoramic' },
  { value: 'portrait', label: '3:4 Portrait' },
  { value: 'social', label: '4:5 Social' },
  { value: 'poster', label: '2:3 Poster' },
  { value: 'auto', label: 'Original (No crop)' },
] as const;

export const WIDE_BANNER_RATIOS = [
  { id: 'ratio-4-1', ratio: '4 / 1', value: 4, defaultHeight: 450, label: '4:1 Panoramic (1920×480)' },
  { id: 'ratio-standard', ratio: '1792 / 500', value: 1792 / 500, defaultHeight: 500, label: 'Standard Hero (1792×500)' },
  { id: 'ratio-16-5', ratio: '16 / 5', value: 16 / 5, defaultHeight: 560, label: '16:5 Wide (1920×600)' },
  { id: 'ratio-3-1', ratio: '3 / 1', value: 3, defaultHeight: 597, label: '3:1 Balanced (1920×640)' },
  { id: 'ratio-21-9', ratio: '21 / 9', value: 21 / 9, defaultHeight: 768, label: '21:9 Cinematic (1920×820)' },
  { id: 'ratio-16-9', ratio: '16 / 9', value: 16 / 9, defaultHeight: 1008, label: '16:9 Widescreen (1920×1080)' },
  { id: 'ratio-4-3', ratio: '4 / 3', value: 4 / 3, defaultHeight: 1344, label: '4:3 Classic Frame' },
] as const;

export const inferWideRatioIdFromHeight = (
  height: number,
  widthMode: 'full' | 'custom' = 'full',
  width = 870,
): string => {
  if (widthMode === 'custom') {
    const target = width / Math.max(120, height);
    const closest = WIDE_BANNER_RATIOS.reduce((best, cur) =>
      Math.abs(cur.value - target) < Math.abs(best.value - target) ? cur : best,
    );
    return closest.id;
  }
  const closest = WIDE_BANNER_RATIOS.reduce((best, cur) =>
    Math.abs(cur.defaultHeight - height) < Math.abs(best.defaultHeight - height) ? cur : best,
  );
  return closest.id;
};

export const resolveWideRatioSpec = (
  ratioId?: string | null,
  height = 560,
  widthMode: 'full' | 'custom' = 'full',
  width = 870,
) => {
  const direct = ratioId
    ? WIDE_BANNER_RATIOS.find(opt => opt.id === ratioId || opt.ratio === ratioId)
    : undefined;
  if (direct) return direct;
  const fallbackId = inferWideRatioIdFromHeight(height, widthMode, width);
  return WIDE_BANNER_RATIOS.find(opt => opt.id === fallbackId) ?? WIDE_BANNER_RATIOS[2];
};

export const BANNER_SIZE_OPTIONS = [
  { value: 'compact', label: 'Compact strip (192px)' },
  { value: 'cinematic', label: 'Cinematic banner (320px)' },
  { value: 'hero', label: 'Large hero (520px)' },
  { value: 'ratio-4-1', label: '4:1 Panoramic (1920×480 / 2048×512)' },
  { value: 'ratio-standard', label: 'Standard Hero (1792×500 / 1920×540)' },
  { value: 'ratio-16-5', label: '16:5 Editorial (1920×600)' },
  { value: 'ratio-21-9', label: '21:9 Cinematic' },
  { value: 'ratio-16-9', label: '16:9 Widescreen' },
] as const;

export const VIDEO_ASPECT_OPTIONS = [
  { value: 'wide', label: '16:9 Widescreen' },
  { value: 'landscape', label: '4:3 Classic' },
  { value: 'square', label: '1:1 Square' },
  { value: 'social', label: '4:5 Social' },
  { value: 'vertical', label: '9:16 Vertical / Reels' },
] as const;

export const cardAspectClass = (aspect?: string, fallback = 'aspect-square'): string => {
  switch (aspect) {
    case 'square':
    case '1:1':
      return 'aspect-square';
    case 'landscape':
    case '4:3':
      return 'aspect-[4/3]';
    case 'photo':
    case '3:2':
      return 'aspect-[3/2]';
    case 'wide':
    case '16:9':
      return 'aspect-[16/9]';
    case 'cinematic':
    case '21:9':
      return 'aspect-[21/9]';
    case 'banner':
    case '4:1':
      return 'aspect-[4/1]';
    case 'portrait':
    case '3:4':
      return 'aspect-[3/4]';
    case 'social':
    case '4:5':
      return 'aspect-[4/5]';
    case 'poster':
    case '2:3':
      return 'aspect-[2/3]';
    case 'auto':
      return 'aspect-[4/3]';
    default:
      return fallback;
  }
};

export const bannerSizeClass = (size?: string): string => {
  switch (size) {
    case 'hero':
      return 'h-72 md:h-[520px]';
    case 'compact':
      return 'h-36 md:h-48';
    case 'ratio-4-1':
      return 'aspect-[4/1]';
    case 'ratio-standard':
      return 'aspect-[1792/500]';
    case 'ratio-16-5':
      return 'aspect-[16/5]';
    case 'ratio-21-9':
      return 'aspect-[21/9]';
    case 'ratio-16-9':
      return 'aspect-[16/9]';
    case 'cinematic':
    default:
      return 'h-56 md:h-80';
  }
};

export const bannerTargetRatio = (size?: string): number => {
  switch (size) {
    case 'ratio-4-1':
      return 4;
    case 'ratio-standard':
      return 1792 / 500;
    case 'ratio-16-5':
      return 16 / 5;
    case 'ratio-21-9':
      return 21 / 9;
    case 'ratio-16-9':
      return 16 / 9;
    case 'hero':
      return 1280 / 520;
    case 'compact':
      return 1280 / 192;
    case 'cinematic':
    default:
      return 1280 / 320;
  }
};

export const videoAspectClass = (aspect?: string): string => {
  switch (aspect) {
    case 'landscape':
    case '4:3':
      return 'aspect-[4/3]';
    case 'square':
    case '1:1':
      return 'aspect-square';
    case 'social':
    case '4:5':
      return 'aspect-[4/5]';
    case 'vertical':
    case '9:16':
      return 'aspect-[9/16]';
    case 'wide':
    case '16:9':
    default:
      return 'aspect-video';
  }
};

export const aspectToRatioString = (aspect?: string, fallback = '4/3'): string => {
  switch (aspect) {
    case 'square':
    case '1:1':
      return '1/1';
    case 'landscape':
    case '4:3':
      return '4/3';
    case 'photo':
    case '3:2':
      return '3/2';
    case 'wide':
    case '16:9':
      return '16/9';
    case 'cinematic':
    case '21:9':
      return '21/9';
    case 'banner':
    case '4:1':
      return '4/1';
    case 'portrait':
    case '3:4':
      return '3/4';
    case 'social':
    case '4:5':
      return '4/5';
    case 'poster':
    case '2:3':
      return '2/3';
    default:
      return fallback;
  }
};
