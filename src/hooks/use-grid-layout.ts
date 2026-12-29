import { useEffect, useState, type RefObject } from "react";
import { flushSync } from "react-dom";

import { GRID_PADDING, gridLayout } from "@/lib/grid";

/**
 * Columns and row height for the grid, kept in step with the scroll area's
 * width, plus the height of any header that scrolls above the rows.
 */
export function useGridLayout(
  scrollRef: RefObject<HTMLElement | null>,
  headerRef?: RefObject<HTMLElement | null>,
) {
  const [width, setWidth] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(0);

  useEffect(() => {
    const scroll = scrollRef.current;
    const header = headerRef?.current;
    if (!scroll) return;
    const observer = new ResizeObserver(() => {
      // Hidden behind the loupe: keep the last shape.
      if (scroll.clientWidth === 0) return;
      // Before this frame paints, or the tiles show at the new width in rows of the old height.
      flushSync(() => {
        setWidth(scroll.clientWidth - 2 * GRID_PADDING);
        setHeaderHeight(header?.offsetHeight ?? 0);
      });
    });
    observer.observe(scroll);
    if (header) observer.observe(header);
    return () => observer.disconnect();
  }, [scrollRef, headerRef]);

  return { ...gridLayout(width), headerHeight, measured: width > 0 };
}
