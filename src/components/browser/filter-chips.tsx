import { SearchIcon } from "lucide-react";

import { ConditionChip } from "@/components/browser/condition-chip";
import { FilterChip } from "@/components/browser/filter-chip";
import { Button } from "@/components/ui/button";
import { ButtonTooltip } from "@/components/ui/button-tooltip";
import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useFilters } from "@/hooks/use-filters";
import { withEdited } from "@/lib/filters";
import { SHORTCUTS } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";
import { uiStore, useUi } from "@/stores/ui-store";

/** What is narrowing the grid now. A search shows here once its field is put away. */
export function FilterChips({ clearable = true, className }: { clearable?: boolean; className?: string }) {
  const { filter, q } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  const { clear } = useFilters();
  const searchOpen = useUi((s) => s.searchOpen);
  const conditions = withEdited(
    filter,
    useUi((s) => s.editedFilter),
  );
  const keptSearch = searchOpen ? "" : q;
  if (!conditions.length && !keptSearch) return null;

  return (
    <div className={cn("flex items-center gap-4 rounded-lg border bg-muted/30 p-2.5", className)}>
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
        {keptSearch && (
          <FilterChip Icon={SearchIcon} label="Search" onRemove={() => void updateSearch({ q: undefined })}>
            <ButtonTooltip label={keptSearch} shortcut={SHORTCUTS.search}>
              <button type="button" onClick={uiStore.actions.openSearch} className="max-w-72 truncate">
                “{keptSearch}”
              </button>
            </ButtonTooltip>
          </FilterChip>
        )}
        {conditions.map((condition, index) => (
          <ConditionChip key={condition.property} condition={condition} index={index} />
        ))}
      </div>
      {clearable && (
        <Button variant="ghost" size="sm" onClick={clear}>
          Clear
        </Button>
      )}
    </div>
  );
}
