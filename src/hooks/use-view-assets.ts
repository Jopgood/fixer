import { useMemo } from "react";

import { useAssets } from "@/lib/api/assets";
import { useSmartScores } from "@/lib/api/smart-search";
import { applyFilter } from "@/lib/filters";
import { applyQuickFilter } from "@/lib/quick-filters";
import { applySearch, parseQuery } from "@/lib/search";
import { selectViewAssets } from "@/lib/views";

import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useCurrentView } from "@/hooks/use-current-view";
import { useRollsById } from "@/hooks/use-rolls-by-id";

/**
 * The photos on screen, in three stages:
 * `inView` is everything the view holds, `filtered` is what the filter chips
 * and search let through, and `visible` is what the quick filter leaves of those.
 */
export function useViewAssets() {
  const view = useCurrentView();
  const assets = useAssets();
  const rollsById = useRollsById();
  const { quick, filter, q } = useBrowseSearch();
  const query = useMemo(() => parseQuery(q), [q]);
  const scores = useSmartScores(query.words);

  const inView = useMemo(() => (view ? selectViewAssets(assets, view) : []), [assets, view]);
  const filtered = useMemo(
    () => applySearch(applyFilter(inView, filter, rollsById), query, rollsById, scores),
    [inView, filter, query, rollsById, scores],
  );
  const visible = useMemo(() => applyQuickFilter(filtered, quick), [filtered, quick]);

  return { view, inView, filtered, visible };
}
