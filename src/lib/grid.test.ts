import { describe, expect, it } from "vitest";

import { anchorIndex, gridLayout, rowTop, MIN_TILE_WIDTH, TILE_GAP, TILE_LABEL_HEIGHT } from "@/lib/grid";

describe("gridLayout", () => {
  it("always has at least one column, never narrower than the minimum", () => {
    const { columns, rowHeight } = gridLayout(80);
    expect(columns).toBe(1);
    expect(rowHeight).toBe(Math.round((MIN_TILE_WIDTH * 2) / 3 + TILE_LABEL_HEIGHT + TILE_GAP));
  });

  it("fits as many minimum-width tiles as it can and stretches them", () => {
    // Exactly four minimum tiles and three gaps.
    expect(gridLayout(4 * MIN_TILE_WIDTH + 3 * TILE_GAP).columns).toBe(4);
    expect(gridLayout(4 * MIN_TILE_WIDTH + 3 * TILE_GAP - 1).columns).toBe(3);
  });
});

describe("anchorIndex", () => {
  const shape = { columns: 5, rowHeight: 100, headerHeight: 60 };

  it("holds the focused photo while it is in view", () => {
    expect(rowTop(shape, 12)).toBe(260);
    expect(anchorIndex(shape, { offset: 200, height: 400, focused: 12 })).toBe(12);
  });

  it("falls back to the first photo in view", () => {
    expect(anchorIndex(shape, { offset: 1065, height: 400, focused: 12 })).toBe(50);
    expect(anchorIndex(shape, { offset: 1065, height: 400, focused: -1 })).toBe(50);
  });

  it("holds nothing at the top", () => {
    expect(anchorIndex(shape, { offset: 0, height: 400, focused: -1 })).toBeNull();
  });
});
