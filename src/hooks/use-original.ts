import { useSuspenseQuery } from "@tanstack/react-query";

import type { Asset } from "@/lib/api/assets";
import { sourcesQueryOptions } from "@/lib/api/sources";
import { linkedSource, originalState } from "@/lib/originals";

/** Where a photo's original is, and the source it's linked from. */
export function useOriginal(asset: Pick<Asset, "link">) {
  return useSuspenseQuery({
    ...sourcesQueryOptions,
    select: (sources) => ({
      state: originalState(asset, sources),
      source: linkedSource(asset, sources),
    }),
  }).data;
}
