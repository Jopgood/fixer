import { useParams } from "@tanstack/react-router";
import { useMemo } from "react";

import { useAllAssets } from "@/lib/api/assets";
import { firstWaiting, reviewBatches } from "@/lib/review";
import { useSelection } from "@/stores/selection-store";

/** Every import up for review, and the one that's open with the photo it's at. */
export function useReview() {
  const assets = useAllAssets();
  const { importedAt } = useParams({ strict: false });
  const focusedId = useSelection((s) => s.focusedId);

  const batches = useMemo(() => reviewBatches(assets), [assets]);
  const batch = batches.find((batch) => batch.importedAt === importedAt) ?? null;
  const current =
    batch?.photos.find((photo) => photo.id === focusedId) ?? (batch && firstWaiting(batch.photos)) ?? null;

  return { batches, batch, current };
}
