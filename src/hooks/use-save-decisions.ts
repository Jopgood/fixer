import { useQueryClient } from "@tanstack/react-query";

import { assetsQueryOptions, useDecidePhotos, type Asset, type ReviewDecision } from "@/lib/api/assets";
import { stepFor } from "@/lib/review";
import { reviewStore, type ReviewStep } from "@/stores/review-store";
import { selectionStore } from "@/stores/selection-store";

import { useReview } from "@/hooks/use-review";

const idsOf = (photos: Asset[]) => photos.map((photo) => photo.id);

/** Saves what was decided about some photos as one step to undo. */
export function useSaveDecisions() {
  const queryClient = useQueryClient();
  const { latestDecision, savedDecision } = useReview();
  const { mutateAsync: decide } = useDecidePhotos();

  /** These photos as last saved, for once a save has ended. */
  const asSaved = (photos: Asset[]) => {
    const saved = new Map(
      queryClient.getQueryData(assetsQueryOptions.queryKey)?.map((asset) => [asset.id, asset]),
    );
    return photos.map((photo) => saved.get(photo.id) ?? photo);
  };

  const save = async (...decided: { photos: Asset[]; decision: ReviewDecision }[]) => {
    const changes = decided.filter(({ photos }) => photos.length > 0);
    const chosen = changes.flatMap(({ photos }) => photos);
    const step: ReviewStep = [...new Set(chosen.map(latestDecision))].map((before) => ({
      ids: idsOf(chosen.filter((photo) => latestDecision(photo) === before)),
      decision: before,
    }));
    reviewStore.actions.add(step);
    selectionStore.actions.tick(idsOf(chosen), false);

    const results = await Promise.allSettled(
      changes.map(({ photos, decision }) => decide({ ids: idsOf(photos), decision })),
    );
    const failed = results.find((result) => result.status === "rejected");
    if (!failed) return;
    const saved = changes.flatMap(({ photos, decision }) =>
      asSaved(photos).filter((photo) => savedDecision(photo) === decision),
    );
    reviewStore.actions.trim(step, stepFor(step, new Set(idsOf(saved))));
    throw failed.reason;
  };

  return { save, asSaved };
}
