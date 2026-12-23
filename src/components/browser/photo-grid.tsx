import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useEffect, useRef, type MouseEvent, type ReactNode } from "react";

import { GridEmpty, type GridEmptyProps } from "@/components/browser/grid-empty";
import { PhotoTile } from "@/components/browser/photo-tile";
import { CommandContextMenu } from "@/components/menu/command-context-menu";
import { PhotoMenu } from "@/components/menu/photo-menu";
import { useGridAnchor } from "@/hooks/use-grid-anchor";
import { useGridLayout } from "@/hooks/use-grid-layout";
import { useGridNavigation } from "@/hooks/use-grid-navigation";
import { usePhotoMenuRequest } from "@/hooks/use-photo-menu-request";
import type { Asset } from "@/lib/api/assets";
import { photoIdAt, photoMenuTarget } from "@/lib/context-menu";
import { cn } from "@/lib/utils";
import { selectionStore } from "@/stores/selection-store";
import { uiStore } from "@/stores/ui-store";

type PhotoGridProps = {
  assets: Asset[];
  /** Scrolls with the grid, above the first row. */
  header: ReactNode;
  empty?: GridEmptyProps;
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
export function PhotoGrid({ assets, header, empty, frameNumbers, hidden, scrollResetKey }: PhotoGridProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const { columns, rowHeight, headerHeight } = useGridLayout(scrollRef, headerRef);

  const rowCount = Math.ceil(assets.length / columns);

  const virtualizer = useVirtualizer<HTMLDivElement, Element>({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    scrollMargin: headerHeight,
    overscan: 4,
  });
  useGridAnchor(virtualizer, assets, { columns, rowHeight, headerHeight });
  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [scrollResetKey]);

  const scrollToRow = (row: number) => virtualizer.scrollToIndex(row);
  useGridNavigation({ assets, columns, scrollToRow });
  usePhotoMenuRequest({ assets, columns, scrollToRow });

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
  const handleContextMenu = (event: MouseEvent) => {
    const id = photoIdAt(event.target);
    if (id === null) event.preventDefault();
    else selectionStore.actions.focusForMenu(id);
  };
  const handleOpen = useCallback((id: number) => {
    selectionStore.actions.focus(id);
    uiStore.actions.setLoupe(true);
  }, []);

  return (
    <CommandContextMenu content={<PhotoMenu />}>
      <div
        ref={scrollRef}
        {...photoMenuTarget()}
        onContextMenu={handleContextMenu}
        hidden={hidden}
        className={cn("relative flex-1 overflow-y-auto", assets.length === 0 && "flex flex-col")}
      >
        <div ref={headerRef}>{header}</div>
        {assets.length === 0 ? (
          <GridEmpty {...empty} />
        ) : (
          <div className="relative mt-4" style={{ height: rowCount * rowHeight }}>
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
    </CommandContextMenu>
  );
}
