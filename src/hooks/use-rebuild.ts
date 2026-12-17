import { toast } from "sonner";

import { useRebuildIndex } from "@/lib/api/library";
import { reported } from "@/lib/query-client";

export function useRebuild() {
  const rebuildIndex = useRebuildIndex();

  return () =>
    rebuildIndex
      .mutateAsync()
      .then((count) => toast.success(`Index rebuilt: ${count.toLocaleString()} photos`))
      .catch(reported);
}
