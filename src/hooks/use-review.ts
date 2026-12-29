import { useParams } from "@tanstack/react-router";
import { useCallback } from "react";

import { useAllAssets, useUnsavedDecisions, type Asset } from "@/lib/api/assets";
import { decisionOf, firstWaiting, reviewBatches } from "@/lib/review";
import { useSelection } from "@/stores/selection-store";

/** Every import up for review, and the one that's open with the photo it's at. */
export function useReview() {
  const assets = useAllAssets();
  const { importedAt } = useParams({ strict: false });
  const focusedId = useSelection((s) => s.focusedId);
  const unsaved = useUnsavedDecisions();
  /** Counts decisions before they're saved: many at once take a while. */
  const latestDecision = useCallback((photo: Asset) => unsaved.get(photo.id) ?? decisionOf(photo), [unsaved]);

  const batches = reviewBatches(assets);
  const batch = batches.find((batch) => batch.importedAt === importedAt) ?? null;
  const current =
    batch?.photos.find((photo) => photo.id === focusedId) ??
    (batch && firstWaiting(batch.photos, latestDecision)) ??
    null;

  return { batches, batch, current, latestDecision };
}
