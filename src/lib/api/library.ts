import { invoke } from "@tauri-apps/api/core";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";

import { invalidateRolls } from "@/lib/api/rolls";
import { withEvents } from "@/lib/tauri";

export type Progress = { done: number; total: number };

/** The key long-running library work shares, so the app can tell when any of it is running. */
const LIBRARY_WORK = ["library"];

/** An import, rebuild or roll-making is running: other library work waits. */
export function useLibraryBusy(): boolean {
  return useIsMutating({ mutationKey: LIBRARY_WORK }) > 0;
}

/** What an import did (mirrors `ImportReport` in Rust). */
export type ImportReport = {
  /** The folder it copied into, offered as a roll afterwards. */
  folder: string | null;
  imported: number;
  duplicates: number;
  videos: number;
  other: number;
  failed: string[];
};

export function useImportFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...LIBRARY_WORK, "import"],
    mutationFn: ({ source, onProgress }: { source: string; onProgress: (p: Progress) => void }) =>
      withEvents("import-progress", onProgress, () =>
        invoke<ImportReport>("import_folder", { source }),
      ),
    onSuccess: () => invalidateRolls(queryClient),
  });
}

/** Rebuild the index from the sidecars alone. Resolves to how many photos it found. */
export function useRebuildIndex() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...LIBRARY_WORK, "rebuild"],
    mutationFn: () => invoke<number>("rebuild_index"),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

/** Make a roll of each folder of an import. Resolves to how many were made. */
export function useMarkFolderAsRoll() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...LIBRARY_WORK, "mark-roll"],
    mutationFn: (folder: string) => invoke<number>("mark_folder_as_roll", { folder }),
    onSuccess: () => invalidateRolls(queryClient),
  });
}
