export type MobileDisplayMode = 'grid' | 'slider';
export type MobileColumns = 1 | 2 | 3 | 4;
export type MobileRows = 0 | 1 | 2 | 3 | 4;

export interface MobileLayoutConfig {
  mode: MobileDisplayMode;
  columns: MobileColumns;
  /** 0 means show all items; 1..4 limits initial visible rows on mobile (with Load More). */
  rows: MobileRows;
}

export interface MobileLayoutInput {
  mode?: unknown;
  mobileLayout?: unknown;
  columns?: unknown;
  mobileColumns?: unknown;
  mobCols?: unknown;
  rows?: unknown;
  mobileRows?: unknown;
}

export const normalizeMobileLayout = (
  raw: MobileLayoutInput | null | undefined,
  defaults: MobileLayoutConfig,
  allowedColumns: readonly MobileColumns[] = [1, 2, 3],
): MobileLayoutConfig => {
  const rawMode = raw?.mode ?? raw?.mobileLayout;
  const mode: MobileDisplayMode = rawMode === 'slider' || rawMode === 'grid' ? rawMode : defaults.mode;

  const numericCols = Number(raw?.columns ?? raw?.mobileColumns ?? raw?.mobCols);
  const columns: MobileColumns = allowedColumns.includes(numericCols as MobileColumns)
    ? (numericCols as MobileColumns)
    : defaults.columns;

  const rawRows = raw?.rows ?? raw?.mobileRows;
  const numericRows = rawRows === undefined || rawRows === null || rawRows === '' ? Number.NaN : Number(rawRows);
  const rows: MobileRows =
    numericRows === 0 || numericRows === 1 || numericRows === 2 || numericRows === 3 || numericRows === 4
      ? (numericRows as MobileRows)
      : defaults.rows;

  return { mode, columns, rows };
};

export const mobileGridColsClass = (columns: MobileColumns): string => {
  switch (columns) {
    case 1: return 'grid-cols-1';
    case 3: return 'grid-cols-3';
    case 4: return 'grid-cols-4';
    case 2:
    default: return 'grid-cols-2';
  }
};

export const mobileItemBudget = (columns: MobileColumns, rows: MobileRows, total: number): number => {
  if (rows <= 0) return total;
  return Math.min(total, Math.max(1, columns * rows));
};

export const formatMobileLayoutBadge = (config: MobileLayoutConfig): string => {
  if (config.mode === 'slider') {
    return `Mobile: ${config.columns}-col Slider`;
  }
  const rowsLabel = config.rows === 0 ? 'All rows' : `${config.rows} row${config.rows === 1 ? '' : 's'}`;
  return `Mobile: ${config.columns} col × ${rowsLabel}`;
};
