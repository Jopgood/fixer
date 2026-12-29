import { useQueryClient } from "@tanstack/react-query";

import { assetsQueryOptions, useDecidePhotos, type Asset, type Decide } from "@/lib/api/assets";
import { stepBack, stepFor } from "@/lib/review";
import { reviewStore, type ReviewStep } from "@/stores/review-store";
import { selectionStore } from "@/stores/selection-store";

import { useReview } from "@/hooks/use-review";

export type Decision = Exclude<Decide["decision"], "waiting">;
export type Decided = { photos: Asset[]; decision: Decision };

const idsOf = (photos: Asset[]) => photos.map((photo) => photo.id);

/** Saves what was decided about some photos as one step to undo. */
export function useSaveDecisions() {
  const queryClient = useQueryClient();
  const { latestDecision, savedDecision, unsaved } = useReview();
  const { mutateAsync: decide } = useDecidePhotos();

  /** These photos as last saved, for once a save has ended. */
  const asSaved = (photos: Asset[]) => {
    const saved = new Map(
      queryClient.getQueryData(assetsQueryOptions.queryKey)?.map((asset) => [asset.id, asset]),
    );
    return photos.map((photo) => saved.get(photo.id) ?? photo);
  };

  const save = async (...decided: Decided[]) => {
    const changes = decided.filter(({ photos }) => photos.length > 0);
    const chosen = changes.flatMap(({ photos }) => photos);
    const step: ReviewStep = stepBack(chosen, latestDecision, unsaved);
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
