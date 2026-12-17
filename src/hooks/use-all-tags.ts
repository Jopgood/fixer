import { useMemo } from "react";

import { useAssets } from "@/lib/api/assets";

/** Every tag in the library, sorted: what the tag field offers. */
export function useAllTags(): string[] {
  const assets = useAssets();
  return useMemo(() => [...new Set(assets.flatMap((asset) => asset.tags))].sort(), [assets]);
}
