import { useMemo } from "react";

import { useAssets, useDeletedAssets } from "@/lib/api/assets";
import { isUndecided } from "@/lib/review";

export function useLibraryCounts() {
  const assets = useAssets();
  const deleted = useDeletedAssets().length;

  return useMemo(() => {
    const byCollection = new Map<string, number>();
    let favourites = 0;
    let waiting = 0;
    let toReview = 0;
    for (const asset of assets) {
      if (asset.favorite) favourites += 1;
      if (asset.suggestions.length) waiting += 1;
      if (isUndecided(asset)) toReview += 1;
      for (const id of asset.collections) byCollection.set(id, (byCollection.get(id) ?? 0) + 1);
    }
    return { all: assets.length, favourites, waiting, toReview, deleted, byCollection };
  }, [assets, deleted]);
}
