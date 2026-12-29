import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import { previewQueryOptions, type Asset } from "@/lib/api/assets";
import { fileSrc } from "@/lib/tauri";

/** Has the next photo's preview made and loaded before it's needed. */
export function usePrepareNextPreview(next: Asset | undefined) {
  const queryClient = useQueryClient();
  const id = next?.id;

  useEffect(() => {
    if (id === undefined) return;
    queryClient
      .fetchQuery(previewQueryOptions(id))
      .then((path) => {
        new Image().src = fileSrc(path);
      })
      .catch(() => {});
  }, [queryClient, id]);
}
