import { FilterChips } from "@/components/browser/filter-chips";
import { FilterMenu } from "@/components/browser/filter-menu";
import { QuickFilters } from "@/components/browser/quick-filters";
import { SearchField } from "@/components/browser/search-field";
import { DetailPanelTrigger } from "@/components/detail/detail-panel-trigger";
import { Button } from "@/components/ui/button";
import { useSavedViewCommands } from "@/hooks/use-saved-view-commands";
import type { QuickFilterId } from "@/lib/quick-filters";
import { useUi } from "@/stores/ui-store";

/** Under the top bar: the view's quick filters or the search field, then the filters in force. */
export function FilterBar({ quickFilters }: { quickFilters: readonly QuickFilterId[] }) {
  const searchOpen = useUi((s) => s.searchOpen);
  const { saveNew } = useSavedViewCommands();

  return (
    <div className="flex flex-none flex-col gap-2 p-2">
      <div className="flex h-7 items-center gap-2">
        {searchOpen ? <SearchField /> : <QuickFilters ids={quickFilters} />}
        {saveNew.enabled && (
          <Button variant="ghost" size="sm" onClick={saveNew.run}>
            Save view
          </Button>
        )}
        <FilterMenu />
        <DetailPanelTrigger />
      </div>
      <FilterChips />
    </div>
  );
}
