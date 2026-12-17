import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useEffect, useRef, type MouseEvent, type ReactNode } from "react";

import { PhotoTile } from "@/components/browser/photo-tile";
import { useGridLayout } from "@/hooks/use-grid-layout";
import { useGridNavigation } from "@/hooks/use-grid-navigation";
import type { Asset } from "@/lib/api/assets";
import { selectionStore } from "@/stores/selection-store";
import { uiStore } from "@/stores/ui-store";

type PhotoGridProps = {
  assets: Asset[];
  /** Scrolls with the grid, above the first row. */
  header: ReactNode;
  emptyMessage: string;
  frameNumbers: boolean;
  /** Hidden rather than unmounted in the loupe, so the scroll position survives. */
  hidden: boolean;
  /** Back to the top whenever this changes (another view, another tab). */
  scrollResetKey: string;
};

/**
 * The virtualised grid: only rows near the viewport exist, so a vault of
 * tens of thousands of photos scrolls as lightly as a roll of 36.
 */
export function PhotoGrid({
  assets,
  header,
  emptyMessage,
  frameNumbers,
  hidden,
  scrollResetKey,
}: PhotoGridProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const { columns, rowHeight, headerHeight } = useGridLayout(scrollRef, headerRef);

  const virtualizer = useVirtualizer({
    count: Math.ceil(assets.length / columns),
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    scrollMargin: headerHeight,
    overscan: 4,
  });
  useEffect(() => {
    virtualizer.measure();
  }, [rowHeight, virtualizer]);
  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [scrollResetKey]);

  useGridNavigation({ assets, columns, scrollToRow: (row) => virtualizer.scrollToIndex(row) });

  const handleSelect = useCallback(
    (id: number, event: MouseEvent) => {
      if (event.shiftKey)
        selectionStore.actions.extendTo(
          id,
          assets.map((asset) => asset.id),
        );
      else if (event.metaKey) selectionStore.actions.toggle(id);
      else selectionStore.actions.focus(id);
    },
    [assets],
  );
  const handleOpen = useCallback((id: number) => {
    selectionStore.actions.focus(id);
    uiStore.actions.setLoupe(true);
  }, []);

  return (
    <div ref={scrollRef} hidden={hidden} className="relative flex-1 overflow-y-auto">
      <div ref={headerRef}>{header}</div>
      {assets.length === 0 ? (
        <p className="px-5 py-15 text-center text-muted-foreground">{emptyMessage}</p>
      ) : (
        <div className="relative mt-4" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((row) => (
            <div
              key={row.key}
              className="absolute inset-x-0 top-0 grid gap-x-3 px-5"
              style={{
                transform: `translateY(${row.start - headerHeight}px)`,
                height: row.size,
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
              }}
            >
              {assets.slice(row.index * columns, (row.index + 1) * columns).map((asset) => (
                <PhotoTile
                  key={asset.id}
                  asset={asset}
                  frameNumbers={frameNumbers}
                  onSelect={handleSelect}
                  onOpen={handleOpen}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
