import { useCallback, type MouseEvent } from "react";

import type { Asset } from "@/lib/api/assets";
import { tickedInRange } from "@/lib/review";
import { rangeTo, selectionStore } from "@/stores/selection-store";

import { useReview } from "@/hooks/use-review";
import { useReviewSearch, useUpdateReviewSearch } from "@/hooks/use-review-search";

/** What a click does on the tiles of a review that shows these photos, in this order. */
export function useReviewTiles(shown: Asset[]) {
  const { latestDecision } = useReview();
  const { view } = useReviewSearch();
  const updateSearch = useUpdateReviewSearch();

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
      if (view === "similar") selectionStore.actions.untickAll();
      void updateSearch({ view: "one" });
    },
    [view, updateSearch],
  );

  return { tick, open };
}
