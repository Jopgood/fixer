import { useMemo } from "react";

import { useAssets } from "@/lib/api/assets";
import { applyFilter } from "@/lib/filters";
import { selectTab, selectViewAssets } from "@/lib/views";

import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useCurrentView } from "@/hooks/use-current-view";
import { useRollsById } from "@/hooks/use-rolls-by-id";

/**
 * The photos on screen, in three stages:
 * `inView` is everything the view holds, `filtered` is what the filter bar
 * lets through, and `visible` is what the current tab shows.
 */
export function useViewAssets() {
  const view = useCurrentView();
  const assets = useAssets();
  const rollsById = useRollsById();
  const { tab, filter } = useBrowseSearch();

  const inView = useMemo(() => (view ? selectViewAssets(assets, view) : []), [assets, view]);
  const filtered = useMemo(
    () => (filter ? applyFilter(inView, filter, rollsById) : inView),
    [inView, filter, rollsById],
  );
  const visible = useMemo(() => selectTab(filtered, tab), [filtered, tab]);

  return { view, inView, filtered, visible };
}
