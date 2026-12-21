import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";

import type { BrowseSearch } from "@/lib/browse-search";
import type { Filter } from "@/lib/filters";

const NO_FILTER: Filter = [];

/**
 * The grid's quick filter, filter chips, search and group from the URL. Read loosely, so pages that
 * aren't grids (the command menu is on every page) get the defaults.
 */
export function useBrowseSearch() {
  const { quick, filter = NO_FILTER, q = "", group } = useSearch({ strict: false });
  return { quick, filter, q, group };
}

type Patch = Partial<BrowseSearch>;

/** Pass a function when the change builds on what's there: it gets the latest, not the last rendered. */
export function useUpdateBrowseSearch() {
  const navigate = useNavigate();

  return useCallback(
    (patch: Patch | ((prev: BrowseSearch) => Patch)) =>
      navigate({
        to: ".",
        search: (prev) => ({ ...prev, ...(typeof patch === "function" ? patch(prev) : patch) }),
        replace: true,
      }),
    [navigate],
  );
}
