import { FilterPill } from "@/components/filter-pill";
import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useViewAssets } from "@/hooks/use-view-assets";
import { applyQuickFilter, QUICK_FILTERS, usefulQuickFilters, type QuickFilterId } from "@/lib/quick-filters";

/** All, then the view's one-click filters, each with its count after the chips and search. */
export function QuickFilters({ ids }: { ids: readonly QuickFilterId[] }) {
  const { inView, filtered } = useViewAssets();
  const { quick } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();

  return (
    <div
      role="group"
      aria-label="Quick filters"
      className="flex min-w-0 flex-1 [scrollbar-width:none] items-center gap-2 overflow-x-auto"
    >
      {[undefined, ...usefulQuickFilters(ids, inView, quick)].map((id) => (
        <FilterPill
          key={id ?? "all"}
          pressed={id === quick}
          count={applyQuickFilter(filtered, id).length}
          onClick={() => void updateSearch({ quick: id })}
        >
          {id ? QUICK_FILTERS[id].label : "All"}
        </FilterPill>
      ))}
    </div>
  );
}
