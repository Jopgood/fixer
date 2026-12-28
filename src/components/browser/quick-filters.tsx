import { Button } from "@/components/ui/button";
import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useViewAssets } from "@/hooks/use-view-assets";
import { applyQuickFilter, QUICK_FILTERS, usefulQuickFilters, type QuickFilterId } from "@/lib/quick-filters";
import { cn } from "@/lib/utils";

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
        <Button
          key={id ?? "all"}
          variant="outline"
          size="sm"
          aria-pressed={id === quick}
          onClick={() => void updateSearch({ quick: id })}
          className={cn(
            "rounded-full bg-transparent font-normal text-muted-foreground shadow-none focus-visible:ring-inset dark:bg-transparent",
            id === quick && "bg-accent text-foreground dark:bg-accent",
          )}
        >
          {id ? QUICK_FILTERS[id].label : "All"}
          <span className="text-muted-foreground">
            {applyQuickFilter(filtered, id).length.toLocaleString()}
          </span>
        </Button>
      ))}
    </div>
  );
}
