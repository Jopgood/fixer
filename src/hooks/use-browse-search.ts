import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";

import type { BrowseSearch } from "@/lib/browse-search";
import { EMPTY_FILTER } from "@/lib/filters";

/**
 * The grid's tab, filter, search and group from the URL. Read loosely, so pages that
 * aren't grids (the command menu is on every page) get the defaults.
 */
export function useBrowseSearch() {
  const { tab = "all", filter: setInUrl, q = "", group } = useSearch({ strict: false });
  const filter = useMemo(() => setInUrl && { ...EMPTY_FILTER, ...setInUrl }, [setInUrl]);
  return { tab, filter, q, group };
}

export function useUpdateBrowseSearch() {
  const navigate = useNavigate();

  return useCallback(
    (patch: Partial<BrowseSearch>) =>
      navigate({
        to: ".",
        search: (prev) => ({ ...prev, ...patch }),
        replace: true,
      }),
    [navigate],
  );
}
