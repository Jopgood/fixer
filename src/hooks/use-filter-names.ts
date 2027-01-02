import { useMemo } from "react";

import { useCollections } from "@/lib/api/collections";
import { useSources } from "@/lib/api/sources";

/** What to call the collections and sources that filters hold by id. */
export function useFilterNames(): ReadonlyMap<string, string> {
  const collections = useCollections();
  const sources = useSources();
  return useMemo(
    () => new Map([...collections, ...sources].map(({ id, name }) => [id, name])),
    [collections, sources],
  );
}
