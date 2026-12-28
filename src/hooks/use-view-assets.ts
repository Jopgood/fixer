import { useMemo } from "react";

import { useAssets, useDeletedAssets } from "@/lib/api/assets";
import { useSmartScores } from "@/lib/api/smart-search";
import { applyFilter } from "@/lib/filters";
import { applyQuickFilter } from "@/lib/quick-filters";
import { applySearch, parseQuery } from "@/lib/search";
import { selectViewAssets } from "@/lib/views";

import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useCurrentView } from "@/hooks/use-current-view";

/**
 * The photos on screen, in three stages:
 * `inView` is everything the view holds, `filtered` is what the filter chips
 * and search let through, and `visible` is what the quick filter leaves of those.
 */
export function useViewAssets() {
  const view = useCurrentView();
  const library = useAssets();
  const deleted = useDeletedAssets();
  const assets = view?.kind === "deleted" ? deleted : library;
  const { quick, filter, q } = useBrowseSearch();
  const query = useMemo(() => parseQuery(q), [q]);
  const scores = useSmartScores(query.words);

  const inView = useMemo(() => (view ? selectViewAssets(assets, view) : []), [assets, view]);
  const filtered = useMemo(
    () => applySearch(applyFilter(inView, filter), query, scores),
    [inView, filter, query, scores],
  );
  const visible = useMemo(() => applyQuickFilter(filtered, quick), [filtered, quick]);

  return { view, inView, filtered, visible };
}
