import { useCallback, useMemo } from "react";

import { useSmartScores } from "@/lib/api/smart-search";
import {
  filterOptions,
  offeredProperties,
  typedDateOptions,
  type FilterOption,
  type FilterProperty,
} from "@/lib/filters";
import { applySearch, parseQuery } from "@/lib/search";

import { useBrowseSearch } from "@/hooks/use-browse-search";
import { useFilterNames } from "@/hooks/use-filter-names";
import { useRollsById } from "@/hooks/use-rolls-by-id";
import { useViewAssets } from "@/hooks/use-view-assets";

/** What the filter menu offers for the photos in view, and each property's values matching some typed text. */
export function useFilterOptions() {
  const { inView } = useViewAssets();
  const { filter, q } = useBrowseSearch();
  const rollsById = useRollsById();
  const names = useFilterNames();
  const query = useMemo(() => parseQuery(q), [q]);
  const scores = useSmartScores(query.words);

  const candidates = useMemo(
    () => applySearch(inView, query, rollsById, scores),
    [inView, query, rollsById, scores],
  );
  const properties = useMemo(() => offeredProperties(inView, filter, rollsById), [inView, filter, rollsById]);
  // Counting every property is slow in a big library, so typing and moving the highlight reuse it.
  const existingFor = useMemo(() => {
    const counted = new Map<FilterProperty, FilterOption[]>();
    return (property: FilterProperty) => {
      const options =
        counted.get(property) ?? filterOptions(inView, candidates, filter, property, rollsById, names);
      counted.set(property, options);
      return options;
    };
  }, [inView, candidates, filter, rollsById, names]);
  const optionsFor = useCallback(
    (property: FilterProperty, typed: string) => {
      const text = typed.trim().toLowerCase();
      const dates = property === "date" ? typedDateOptions(text, candidates, filter, rollsById, names) : [];
      const existing = existingFor(property).filter(
        ({ value, label }) =>
          !dates.some((date) => date.value === value) &&
          (label.toLowerCase().includes(text) || (property === "date" && value.startsWith(text))),
      );
      return [...dates, ...existing];
    },
    [existingFor, candidates, filter, rollsById, names],
  );

  return { properties, optionsFor };
}
