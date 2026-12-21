import { flipCondition, toggleValue, withoutProperty, type Filter, type FilterProperty } from "@/lib/filters";
import { uiStore } from "@/stores/ui-store";

import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";

/** The filter chips and what can be done to them. */
export function useFilters() {
  const { quick, filter, q } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  const set = (next: Filter) => void updateSearch({ filter: next.length ? next : undefined });

  return {
    filter,
    active: filter.length > 0 || q !== "" || quick !== undefined,
    toggle: (property: FilterProperty, value: string) => set(toggleValue(filter, property, value)),
    flip: (property: FilterProperty) => set(flipCondition(filter, property)),
    remove: (property: FilterProperty) => set(withoutProperty(filter, property)),
    clear: () => {
      uiStore.actions.closeSearch();
      void updateSearch({ quick: undefined, filter: undefined, q: undefined });
    },
  };
}
