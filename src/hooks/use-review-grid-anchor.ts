import type { Virtualizer } from "@tanstack/react-virtual";
import { useLayoutEffect, useRef } from "react";

import { rowAt, rowTopOf, type ReviewRow } from "@/lib/review";

type Laid = { rows: ReviewRow[]; rowHeight: number; columns: number };

/** Keeps the first photo in view where it is when the review grid's width changes. */
export function useReviewGridAnchor(
  virtualizer: Virtualizer<HTMLDivElement, Element>,
  rows: ReviewRow[],
  { columns, rowHeight }: { columns: number; rowHeight: number },
) {
  const previous = useRef<Laid | null>(null);
  // Kept until the user scrolls, so dragging the window's edge there and back returns to the same spot.
  const anchor = useRef<{ row: ReviewRow; past: number; scrollTop: number } | null>(null);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { rows, rowHeight, columns };
    if (before?.columns === columns && before.rowHeight === rowHeight) return;
    virtualizer.measure();

    const scroll = virtualizer.scrollElement;
    if (!scroll || !before) return;
    // The offset from before the change: the element's own may already be clamped to the new height.
    const offset = virtualizer.scrollOffset ?? 0;
    let held = anchor.current;
    if (!held || Math.abs(held.scrollTop - offset) > 1) {
      const top = rowAt(before.rows, before.rowHeight, offset);
      if (!top) return;
      held = { ...top, scrollTop: offset };
    }
    const top = rowTopOf(rows, rowHeight, held.row);
    if (top === null) return;
    scroll.scrollTop = top + held.past;
    anchor.current = { ...held, scrollTop: scroll.scrollTop };
    // The scroll event that would tell it comes a frame late, leaving a gap after a long jump.
    virtualizer.scrollOffset = scroll.scrollTop;
    virtualizer.measure();
  }, [virtualizer, rows, columns, rowHeight]);
}
