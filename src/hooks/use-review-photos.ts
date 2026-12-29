import { useMemo } from "react";

import type { Asset } from "@/lib/api/assets";
import { countDecisions } from "@/lib/review";
import { useSelection } from "@/stores/selection-store";

import { useReview } from "@/hooks/use-review";
import { useReviewSearch } from "@/hooks/use-review-search";

const NO_PHOTOS: Asset[] = [];

/** The open review's photos: how many were decided which way, those its grid shows and those ticked or ringed. */
export function useReviewPhotos() {
  const { review, latestDecision } = useReview();
  const { view, decision } = useReviewSearch();
  const pickedIds = useSelection((s) => s.pickedIds);
  const ringedId = useSelection((s) => s.ringedId);
  const photos = review?.photos ?? NO_PHOTOS;

  const counts = useMemo(() => countDecisions(photos, latestDecision), [photos, latestDecision]);

  const shown = useMemo(
    () =>
      view === "grid" && decision ? photos.filter((photo) => latestDecision(photo) === decision) : photos,
    [photos, view, decision, latestDecision],
  );

  // Only those on show, so nothing out of sight is decided.
  const ticked = useMemo(() => shown.filter((photo) => pickedIds.has(photo.id)), [shown, pickedIds]);

  const ringed = useMemo(
    () => (ticked.length === 0 ? shown.find((photo) => photo.id === ringedId) : undefined),
    [shown, ticked, ringedId],
  );

  return { photos, counts, shown, ticked, ringed, latestDecision };
}
