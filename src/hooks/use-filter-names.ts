import { useMemo } from "react";

import { useCollections } from "@/lib/api/collections";
import { useRolls } from "@/lib/api/rolls";

/** What to call the collections and rolls that filters hold by id. */
export function useFilterNames(): ReadonlyMap<string, string> {
  const collections = useCollections();
  const rolls = useRolls();
  return useMemo(
    () => new Map([...collections, ...rolls].map(({ id, name }) => [id, name])),
    [collections, rolls],
  );
}
