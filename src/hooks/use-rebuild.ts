import { toast } from "sonner";

import { useRebuildIndex } from "@/lib/api/library";
import { reported } from "@/lib/query-client";

/** Rebuild the index from the sidecars, then say how many photos it found. */
export function useRebuild() {
  const rebuildIndex = useRebuildIndex();

  return () =>
    rebuildIndex
      .mutateAsync()
      .then((count) => toast.success(`Index rebuilt: ${count.toLocaleString()} photos`))
      .catch(reported);
}
