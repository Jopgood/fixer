import { useCallback, useMemo } from "react";

import { useUnsavedDecisions, type Asset, type ReviewDecision } from "@/lib/api/assets";
import { decisionOf } from "@/lib/review";
import { useSelection } from "@/stores/selection-store";

import { useReview } from "@/hooks/use-review";
import { useReviewSearch } from "@/hooks/use-review-search";

const NO_PHOTOS: Asset[] = [];

/** The open review's photos, with decisions counted before they're saved: many at once take a while. */
export function useReviewPhotos() {
  const { batch } = useReview();
  const { decision } = useReviewSearch();
  const unsaved = useUnsavedDecisions();
  const pickedIds = useSelection((s) => s.pickedIds);
  const photos = batch?.photos ?? NO_PHOTOS;

  const latestDecision = useCallback((photo: Asset) => unsaved.get(photo.id) ?? decisionOf(photo), [unsaved]);

  const counts = useMemo(() => {
    const counts: Record<ReviewDecision, number> = { kept: 0, removed: 0, skipped: 0, waiting: 0 };
    for (const photo of photos) counts[latestDecision(photo)] += 1;
    return counts;
  }, [photos, latestDecision]);

  const shown = useMemo(
    () => (decision ? photos.filter((photo) => latestDecision(photo) === decision) : photos),
    [photos, decision, latestDecision],
  );

  // Only those on show, so nothing out of sight is decided.
  const ticked = useMemo(() => shown.filter((photo) => pickedIds.has(photo.id)), [shown, pickedIds]);

  return { photos, counts, shown, ticked, latestDecision };
}
