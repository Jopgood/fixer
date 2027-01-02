import { useMatches, useParams, useSearch } from "@tanstack/react-router";
import { useMemo } from "react";

import type { View } from "@/lib/views";

/**
 * The grid view the router is showing, or null on a page that isn't one
 * (Kit, Settings). Each browse route names its view in `staticData`.
 */
export function useCurrentView(): View | null {
  const kind = useMatches({
    select: (matches) => matches.findLast((match) => match.staticData.view)?.staticData.view,
  });
  const { collectionId, viewId } = useParams({ strict: false });
  const { group } = useSearch({ strict: false });

  return useMemo((): View | null => {
    switch (kind) {
      case undefined:
        return null;
      case "collection":
        return collectionId ? { kind, collectionId } : null;
      case "saved":
        return viewId ? { kind, viewId } : null;
      case "suggestions":
        return { kind, group: group ?? null };
      default:
        return { kind };
    }
  }, [kind, collectionId, viewId, group]);
}
