import { useMemo } from "react";

import { useCollections } from "@/lib/api/collections";

/** What to call the collections that filters hold by id. */
export function useFilterNames(): ReadonlyMap<string, string> {
  const collections = useCollections();
  return useMemo(() => new Map(collections.map(({ id, name }) => [id, name])), [collections]);
}
