import { useMemo } from "react";

import { useAssets } from "@/lib/api/assets";

/** The numbers beside each sidebar item. */
export function useLibraryCounts() {
  const assets = useAssets();

  return useMemo(() => {
    const byCollection = new Map<string, number>();
    let favourites = 0;
    let digital = 0;
    let waiting = 0;
    for (const asset of assets) {
      if (asset.favorite) favourites += 1;
      if (!asset.rollId) digital += 1;
      if (asset.suggestions.length) waiting += 1;
      for (const id of asset.collections) byCollection.set(id, (byCollection.get(id) ?? 0) + 1);
    }
    return { all: assets.length, favourites, digital, waiting, byCollection };
  }, [assets]);
}
