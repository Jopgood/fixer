import { useMatches, useParams, useSearch } from "@tanstack/react-router";
import { useMemo } from "react";

import type { View } from "@/lib/views";

/**
 * The grid view the router is showing, or null on a page that isn't one
 * (Kit, AI settings). Each browse route names its view in `staticData`.
 */
export function useCurrentView(): View | null {
  const kind = useMatches({
    select: (matches) => matches.findLast((match) => match.staticData.view)?.staticData.view,
  });
  const { rollId, collectionId } = useParams({ strict: false });
  const { group } = useSearch({ strict: false });

  return useMemo((): View | null => {
    switch (kind) {
      case undefined:
        return null;
      case "roll":
        return rollId ? { kind, rollId } : null;
      case "collection":
        return collectionId ? { kind, collectionId } : null;
      case "suggestions":
        return { kind, group: group ?? null };
      default:
        return { kind };
    }
  }, [kind, rollId, collectionId, group]);
}
