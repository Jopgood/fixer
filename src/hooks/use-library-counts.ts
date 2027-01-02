import { useMemo } from "react";

import { useAssets, useDeletedAssets } from "@/lib/api/assets";

export function useLibraryCounts() {
  const assets = useAssets();
  const deleted = useDeletedAssets().length;

  return useMemo(() => {
    const byCollection = new Map<string, number>();
    let favourites = 0;
    let waiting = 0;
    for (const asset of assets) {
      if (asset.favorite) favourites += 1;
      if (asset.suggestions.length) waiting += 1;
      for (const id of asset.collections) byCollection.set(id, (byCollection.get(id) ?? 0) + 1);
    }
    return { all: assets.length, favourites, waiting, deleted, byCollection };
  }, [assets, deleted]);
}
