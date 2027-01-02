import {
  flipCondition,
  onlyValue,
  toggleValue,
  withEdited,
  withoutProperty,
  type Filter,
  type FilterProperty,
} from "@/lib/filters";
import { uiStore } from "@/stores/ui-store";

import { useBrowseSearch, useUpdateBrowseSearch } from "@/hooks/use-browse-search";
import { useCurrentView } from "@/hooks/use-current-view";

/** The filter chips and what can be done to them. */
export function useFilters() {
  const { quick, filter, q } = useBrowseSearch();
  const updateSearch = useUpdateBrowseSearch();
  const inSavedView = useCurrentView()?.kind === "saved";
  const change = (apply: (filter: Filter) => Filter) => {
    if (inSavedView) uiStore.actions.editView();
    void updateSearch(({ filter: prev = [] }) => {
      const next = apply(prev);
      return { filter: next.length ? next : undefined };
    });
  };

  return {
    filter,
    active: filter.length > 0 || q !== "" || quick !== undefined,
    toggle: (property: FilterProperty, value: string) =>
      change((prev) => toggleValue(withEdited(prev, uiStore.state.editedFilter), property, value)),
    only: (property: FilterProperty, value: string) => change((prev) => onlyValue(prev, property, value)),
    flip: (property: FilterProperty) => change((prev) => flipCondition(prev, property)),
    remove: (property: FilterProperty) => change((prev) => withoutProperty(prev, property)),
    clear: () => {
      uiStore.actions.closeSearch();
      void updateSearch({ quick: undefined, filter: undefined, q: undefined });
    },
  };
}
