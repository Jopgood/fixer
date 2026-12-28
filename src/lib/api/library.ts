import { invoke } from "@tauri-apps/api/core";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";

import { assetsQueryOptions } from "@/lib/api/assets";
import { reloadVault } from "@/lib/api/vault";
import { withEvents } from "@/lib/tauri";

export type Progress = { done: number; total: number };

/** The key long-running library work shares, so the app can tell when any of it is running. */
const LIBRARY_WORK = ["library"];

/** An import or rebuild is running: other library work waits. */
export function useLibraryBusy(): boolean {
  return useIsMutating({ mutationKey: LIBRARY_WORK }) > 0;
}

const IMPORT = [...LIBRARY_WORK, "import"];

export function useIsImporting(): boolean {
  return useIsMutating({ mutationKey: IMPORT }) > 0;
}

/** What an import did (mirrors `ImportReport` in Rust). */
export type ImportReport = {
  imported: number;
  duplicates: number;
  /** Skipped because they were deleted from the vault before. */
  deleted: number;
  /** Taken back out of Recently Deleted. */
  restored: number;
  videos: number;
  other: number;
  failed: string[];
};

export function useImportFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: IMPORT,
    mutationFn: ({
      source,
      bringBack,
      onProgress,
    }: {
      source: string;
      /** Include photos deleted from the vault before. */
      bringBack: boolean;
      onProgress: (p: Progress) => void;
    }) =>
      withEvents("import-progress", onProgress, () =>
        invoke<ImportReport>("import_folder", { source, bringBack }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: assetsQueryOptions.queryKey }),
  });
}

/** Rebuild the index from the sidecars alone. Resolves to how many photos it found. */
export function useRebuildIndex() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: [...LIBRARY_WORK, "rebuild"],
    mutationFn: () => invoke<number>("rebuild_index"),
    onSuccess: () => reloadVault(queryClient),
  });
}

/** What a sync found (mirrors `SyncReport` in Rust). */
export type SyncReport = { changed: number; merged: number };

const SYNC = ["sync"];

/** Bring the index up to date with the vault. Not library work: it runs alongside, quietly. */
export function useSyncVault() {
  return useMutation({
    mutationKey: SYNC,
    mutationFn: () => invoke<SyncReport>("sync_vault"),
  });
}

export function useIsSyncing(): boolean {
  return useIsMutating({ mutationKey: SYNC }) > 0;
}
