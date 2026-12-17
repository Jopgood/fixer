/** Smallest a tile may be; tiles grow to fill the row. */
export const MIN_TILE_WIDTH = 150;
export const TILE_GAP = 12;
/** The filename row under a tile, with its gap. */
export const TILE_LABEL_HEIGHT = 19;
/** Space either side of the grid. */
export const GRID_PADDING = 20;

/**
 * How many tiles fit in `width`, and how tall a row is. Tiles are 3:2, the
 * shape of a 35mm frame.
 */
export function gridLayout(width: number): { columns: number; rowHeight: number } {
  const columns = Math.max(1, Math.floor((width + TILE_GAP) / (MIN_TILE_WIDTH + TILE_GAP)));
  const tileWidth = Math.max(MIN_TILE_WIDTH, (width - (columns - 1) * TILE_GAP) / columns);
  return { columns, rowHeight: Math.round((tileWidth * 2) / 3 + TILE_LABEL_HEIGHT + TILE_GAP) };
}
