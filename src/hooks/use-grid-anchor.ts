import type { Virtualizer } from "@tanstack/react-virtual";
import { useLayoutEffect, useRef } from "react";

import type { Asset } from "@/lib/api/assets";
import { anchorIndex, rowTop, type GridShape } from "@/lib/grid";
import { selectionStore } from "@/stores/selection-store";

type Anchor = {
  index: number;
  /** Pixels from the top of the view to the photo's row. */
  y: number;
  assets: Asset[];
  focusedId: number | null;
  scrollTop: number;
};

/**
 * Keeps the same photo in the same place when the grid's shape changes: the
 * selected one if it is on screen, otherwise the first on screen.
 */
export function useGridAnchor(
  virtualizer: Virtualizer<HTMLDivElement, Element>,
  assets: Asset[],
  { columns, rowHeight, headerHeight }: GridShape,
) {
  const previous = useRef<GridShape | null>(null);
  // Kept until the user scrolls or selects, so opening and closing the panel returns to the same spot.
  const anchor = useRef<Anchor | null>(null);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { columns, rowHeight, headerHeight };
    virtualizer.measure();

    const scroll = virtualizer.scrollElement;
    // The offset from before the change: the element's own may already be clamped to the new height.
    const offset = virtualizer.scrollOffset ?? 0;
    if (!scroll || !before?.headerHeight || assets.length === 0) return;

    const { focusedId } = selectionStore.state;
    let held = anchor.current;
    if (
      !held ||
      held.assets !== assets ||
      held.focusedId !== focusedId ||
      Math.abs(held.scrollTop - offset) > 1
    ) {
      const focused = assets.findIndex((asset) => asset.id === focusedId);
      const index = anchorIndex(before, { offset, height: scroll.clientHeight, focused });
      if (index === null) return;
      held = { index, y: rowTop(before, index) - offset, assets, focusedId, scrollTop: offset };
    }
    scroll.scrollTop = rowTop({ columns, rowHeight, headerHeight }, held.index) - held.y;
    anchor.current = { ...held, scrollTop: scroll.scrollTop };
    // The scroll event that would tell it comes a frame late, leaving a gap after a long jump.
    virtualizer.scrollOffset = scroll.scrollTop;
    virtualizer.measure();
    // Only a new shape moves the grid; a new list of photos doesn't.
  }, [columns, rowHeight, headerHeight, virtualizer]);
}
