import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import type { Asset } from "@/lib/api/assets";
import { similarPhotosQueryOptions } from "@/lib/api/similar";
import { firstWaiting } from "@/lib/review";
import { ALIKE_LEVELS, sharpestOf, similarGroups, type SimilarGroup } from "@/lib/similar";
import { useSelection } from "@/stores/selection-store";

import { useReview } from "@/hooks/use-review";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { useReviewSearch } from "@/hooks/use-review-search";

const NONE: SimilarGroup[] = [];

/** The open review's photos still to decide, with those that look alike together, and the group it's at. */
export function useSimilarGroups() {
  const { review, current } = useReview();
  const { photos, ticked, latestDecision } = useReviewPhotos();
  const { view, alike } = useReviewSearch();
  const focusedId = useSelection((s) => s.focusedId);
  const ids = useMemo(() => photos.map((photo) => photo.id), [photos]);
  const open = review !== null && view === "similar";
  const { data: similar, isError, refetch } = useQuery({ ...similarPhotosQueryOptions(ids), enabled: open });

  /** Skipped photos only once they're all that's left, and the person has gone back to them. */
  const deciding = firstWaiting(photos, latestDecision)
    ? "waiting"
    : current && current.id === focusedId && latestDecision(current) === "skipped"
      ? "skipped"
      : null;

  const groups = useMemo(() => {
    if (!open || !similar || !deciding) return NONE;
    const left = photos.filter((photo) => latestDecision(photo) === deciding);
    return similarGroups(left, similar.groups[ALIKE_LEVELS.indexOf(alike)] ?? []);
  }, [open, similar, photos, latestDecision, deciding, alike]);

  const at = Math.max(
    0,
    groups.findIndex((group) => group.photos.some((photo) => photo.id === current?.id)),
  );
  const group = groups[at];
  const isTicked = new Set<Asset>(ticked);

  return {
    deciding,
    groups,
    at,
    group,
    sharpest: group && similar && sharpestOf(group, similar.sharpness),
    ticked: group?.photos.filter((photo) => isTicked.has(photo)) ?? [],
    unticked: group?.photos.filter((photo) => !isTicked.has(photo)) ?? [],
    isError,
    retry: () => void refetch(),
  };
}
