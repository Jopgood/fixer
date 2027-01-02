import { useMemo } from "react";

import { useAssets } from "@/lib/api/assets";
import { useSavedViews } from "@/lib/api/saved-views";
import { savedViewCount } from "@/lib/saved-views";

/** Each view's count by its id. Every view filters the whole library, so use this in one place only. */
export function useSavedViewCounts() {
  const assets = useAssets();
  const savedViews = useSavedViews();

  return useMemo(
    () => new Map(savedViews.map((view) => [view.id, savedViewCount(assets, view)])),
    [assets, savedViews],
  );
}
