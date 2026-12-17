import { describe, expect, it } from "vitest";

import { gridLayout, MIN_TILE_WIDTH, TILE_GAP, TILE_LABEL_HEIGHT } from "@/lib/grid";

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
