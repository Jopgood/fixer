import { useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useLayoutEffect, useMemo, useRef, type MouseEvent } from "react";

import { ReviewDay } from "@/components/review/review-day";
import { ReviewFilters } from "@/components/review/review-filters";
import { ReviewGridBar } from "@/components/review/review-grid-bar";
import { ReviewTile } from "@/components/review/review-tile";
import { Empty, EmptyDescription } from "@/components/ui/empty";
import { useGridLayout } from "@/hooks/use-grid-layout";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useReviewGridAnchor } from "@/hooks/use-review-grid-anchor";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { useReviewSearch, useUpdateReviewSearch } from "@/hooks/use-review-search";
import { useTauriEvent } from "@/hooks/use-tauri-event";
import { useTileFocus } from "@/hooks/use-tile-focus";
import { reviewRows, rowSize, rowsHeight, tickedInRange, tickedTogether } from "@/lib/review";
import { rangeTo, selectionStore } from "@/stores/selection-store";

/** The whole import by day, to keep, remove or skip many photos at once. */
export function ReviewGrid() {
  const { photos, shown, latestDecision } = useReviewPhotos();
  const { tickAll } = useReviewCommands();
  const { decision } = useReviewSearch();
  const updateSearch = useUpdateReviewSearch();
  const scrollRef = useRef<HTMLDivElement>(null);
  useTileFocus(scrollRef);
  const { columns, rowHeight, measured } = useGridLayout(scrollRef);
  const rows = useMemo(() => reviewRows(shown, columns), [shown, columns]);

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => (rows[index] ? rowSize(rows[index], rowHeight) : rowHeight),
    getItemKey: useCallback((index: number) => rows[index]?.key ?? index, [rows]),
    overscan: 4,
  });
  useReviewGridAnchor(virtualizer, rows, { columns, rowHeight });

  const placedFor = useRef<typeof decision | null>(null);
  useLayoutEffect(() => {
    if (!measured || placedFor.current === decision) return;
    const first = placedFor.current === null;
    placedFor.current = decision;
    if (!first) return void scrollRef.current?.scrollTo(0, 0);
    // Opens where it was left: at the photo last on show, or the first still to decide.
    const { focusedId } = selectionStore.state;
    const at =
      photos.find((photo) => photo.id === focusedId) ??
      photos.find((photo) => latestDecision(photo) === "waiting");
    const row = rows.findIndex((row) => row.kind === "photos" && at && row.photos.includes(at));
    if (row >= 0) virtualizer.scrollToIndex(row, { align: "center" });
  }, [measured, decision, photos, latestDecision, rows, virtualizer]);

  // ⌘A arrives from the app menu; in a field it's the field's.
  useTauriEvent("select-all", () => {
    if (!(document.activeElement instanceof HTMLInputElement) && tickAll.enabled) tickAll.run();
  });

  const tick = useCallback(
    (id: number, ticked: boolean, event: MouseEvent) => {
      const { tick } = selectionStore.actions;
      if (!event.shiftKey) return tick([id], ticked);
      const order = shown.map((photo) => photo.id);
      const range = new Set(rangeTo(id, selectionStore.state.anchorId, order));
      const inRange = tickedInRange(
        shown.filter((photo) => range.has(photo.id)),
        latestDecision,
      );
      tick([...inRange.map((photo) => photo.id), id], true);
    },
    [shown, latestDecision],
  );
  const open = useCallback(
    (id: number) => {
      selectionStore.actions.lookAt(id);
      void updateSearch({ view: "one" });
    },
    [updateSearch],
  );

  return (
    <>
      <ReviewFilters />
      <div
        ref={scrollRef}
        role="group"
        aria-label="Photos"
        className="group/grid relative flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        {rows.length === 0 ? (
          <Empty>
            <EmptyDescription>
              {decision === "waiting" ? "Nothing left to decide." : `No photos ${decision}.`}
            </EmptyDescription>
          </Empty>
        ) : (
          <div className="relative flex-none" style={{ height: rowsHeight(rows, rowHeight) }}>
            {virtualizer.getVirtualItems().map(({ key, index, start, size }) => {
              const row = rows[index];
              if (!row) return null;
              const place = { transform: `translateY(${start}px)`, height: size };
              return row.kind === "day" ? (
                <div key={key} className="absolute inset-x-0 top-0" style={place}>
                  <ReviewDay
                    title={row.title}
                    photos={row.photos}
                    together={tickedTogether(row.photos, latestDecision)}
                  />
                </div>
              ) : (
                <div
                  key={key}
                  className="absolute inset-x-0 top-0 grid gap-x-3 px-5 pt-1"
                  style={{ ...place, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
                >
                  {row.photos.map((photo) => (
                    <ReviewTile
                      key={photo.id}
                      photo={photo}
                      decision={latestDecision(photo)}
                      onTick={tick}
                      onOpen={open}
                    />
                  ))}
                </div>
              );
            })}
          </div>
        )}
      </div>
      <ReviewGridBar />
    </>
  );
}
