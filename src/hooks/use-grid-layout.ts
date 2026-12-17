import { useEffect, useState, type RefObject } from "react";

import { GRID_PADDING, gridLayout } from "@/lib/grid";

/**
 * Columns and row height for the grid, kept in step with the scroll area's
 * width, plus the height of the header that scrolls above the rows.
 */
export function useGridLayout(
  scrollRef: RefObject<HTMLElement | null>,
  headerRef: RefObject<HTMLElement | null>,
) {
  const [width, setWidth] = useState(0);
  const [headerHeight, setHeaderHeight] = useState(0);

  useEffect(() => {
    const scroll = scrollRef.current;
    const header = headerRef.current;
    if (!scroll || !header) return;
    const observer = new ResizeObserver(() => {
      setWidth(scroll.clientWidth - 2 * GRID_PADDING);
      setHeaderHeight(header.offsetHeight);
    });
    observer.observe(scroll);
    observer.observe(header);
    return () => observer.disconnect();
  }, [scrollRef, headerRef]);

  return { ...gridLayout(width), headerHeight };
}
