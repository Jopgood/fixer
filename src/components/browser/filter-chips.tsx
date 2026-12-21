import { SearchIcon } from "lucide-react";

import { ConditionChip } from "@/components/browser/condition-chip";
import { FilterChip } from "@/components/browser/filter-chip";
import { Button } from "@/components/ui/button";
import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useFilters } from "@/hooks/use-filters";
import { uiStore, useUi } from "@/stores/ui-store";

/** What is narrowing the grid now. A search shows here once its field is put away. */
export function FilterChips() {
  const { filter, q } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  const { clear } = useFilters();
  const searchOpen = useUi((s) => s.searchOpen);
  const keptSearch = searchOpen ? "" : q;
  if (!filter.length && !keptSearch) return null;

  return (
    <div className="flex items-center gap-4 rounded-lg border bg-muted/30 p-2.5">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
        {keptSearch && (
          <FilterChip Icon={SearchIcon} label="Search" onRemove={() => void updateSearch({ q: undefined })}>
            <button
              type="button"
              title={keptSearch}
              onClick={uiStore.actions.openSearch}
              className="max-w-72 truncate"
            >
              “{keptSearch}”
            </button>
          </FilterChip>
        )}
        {filter.map((condition) => (
          <ConditionChip key={condition.property} condition={condition} />
        ))}
      </div>
      <Button variant="ghost" size="sm" onClick={clear}>
        Clear
      </Button>
    </div>
  );
}
