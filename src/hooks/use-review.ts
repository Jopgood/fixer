import { useParams } from "@tanstack/react-router";
import { useCallback } from "react";

import { useAllAssets, useUnsavedDecisions, type Asset } from "@/lib/api/assets";
import { useOpenReviews } from "@/lib/api/reviews";
import { countDecisions, decisionOf, firstWaiting, reviewsOf, type Review } from "@/lib/review";
import { useSelection } from "@/stores/selection-store";

/** Every open review, and the one on screen with the photo it's at. */
export function useReview() {
  const reviews = reviewsOf(useAllAssets(), useOpenReviews());
  const { reviewId } = useParams({ strict: false });
  const focusedId = useSelection((s) => s.focusedId);
  const unsaved = useUnsavedDecisions();

  const review = reviews.find(({ id }) => id === reviewId) ?? null;
  const startedAt = review?.startedAt ?? "";

  const savedDecision = useCallback((photo: Asset) => decisionOf(photo, startedAt), [startedAt]);
  /** Counts decisions before they're saved: many at once take a while. */
  const latestDecision = useCallback(
    (photo: Asset) => unsaved.get(photo.id)?.decision ?? savedDecision(photo),
    [unsaved, savedDecision],
  );
  const countsOf = ({ photos, startedAt }: Review) =>
    countDecisions(photos, (photo) => unsaved.get(photo.id)?.decision ?? decisionOf(photo, startedAt));

  const current =
    review?.photos.find((photo) => photo.id === focusedId) ??
    (review && firstWaiting(review.photos, latestDecision)) ??
    review?.photos[0] ??
    null;

  return { reviews, review, current, savedDecision, latestDecision, unsaved, countsOf };
}
