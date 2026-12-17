import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { assetsQueryOptions } from "@/lib/api/assets";
import { rollsQueryOptions } from "@/lib/api/rolls";
import { withEvents } from "@/lib/tauri";

export type Progress = { done: number; total: number };

/** What an import did (mirrors `import::Report`). */
export type ImportReport = {
  /** The folder it copied into, offered as a roll afterwards. */
  folder: string | null;
  imported: number;
  duplicates: number;
  videos: number;
  other: number;
  failed: string[];
};

/**
 * Copy a folder of photos into the vault. Long-running work in the library
 * shares the `library` mutation key, so the app can tell when any is busy.
 */
export function useImportFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["library", "import"],
    mutationFn: ({ source, onProgress }: { source: string; onProgress: (p: Progress) => void }) =>
      withEvents("import-progress", onProgress, () =>
        invoke<ImportReport>("import_folder", { source }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries(assetsQueryOptions);
      void queryClient.invalidateQueries(rollsQueryOptions);
    },
  });
}

/** Rebuild the index from the sidecars alone. Resolves to how many photos it found. */
export function useRebuildIndex() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ["library", "rebuild"],
    mutationFn: () => invoke<number>("rebuild_index"),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}
