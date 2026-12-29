import { invoke } from "@tauri-apps/api/core";
import {
  useIsMutating,
  useMutationState,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import { assetsQueryOptions } from "@/lib/api/assets";
import { reviewsQueryOptions } from "@/lib/api/reviews";
import { FOLDER_SCAN, SYNCS, sourcesQueryOptions, useSourcesSaved } from "@/lib/api/sources";
import { reloadVault } from "@/lib/api/vault";
import { withEvents } from "@/lib/tauri";

export type Progress = { done: number; total: number };

/** The key long-running library work shares, so the app can tell when any of it is running. */
const LIBRARY_WORK = ["library"];

/** An import, rebuild or a source's own sync is running: other library work waits. */
export function useLibraryBusy(): boolean {
  const working = useIsMutating({ mutationKey: LIBRARY_WORK }) > 0;
  // Only read from the cache: this is also asked with no vault open.
  const { data: syncing } = useQuery({
    ...sourcesQueryOptions,
    enabled: false,
    select: (sources) => sources.some((source) => source.syncing),
  });
  return working || !!syncing;
}

const IMPORT = [...LIBRARY_WORK, "import"];

export function useIsImporting(): boolean {
  return useIsMutating({ mutationKey: IMPORT }) > 0;
}

/** The source being synced, by itself or because someone asked. */
export function useSyncingSourceId(): string | null {
  const [asked] = useMutationState({
    filters: { mutationKey: IMPORT, status: "pending" },
    select: ({ state }) => {
      const args = state.variables as { id?: string; options?: ImportOptions } | undefined;
      return args?.id ?? args?.options?.sourceId;
    },
  });
  const { data: byItself } = useQuery({
    ...sourcesQueryOptions,
    enabled: false,
    select: (sources) => sources.find((source) => source.syncing)?.id,
  });
  return asked ?? byItself ?? null;
}

const STOP_IMPORT = ["stop-import"];

/** Stop the import or source sync that's running. Settles once it has stopped. */
export function useStopImport() {
  return useMutation({ mutationKey: STOP_IMPORT, mutationFn: () => invoke<void>("stop_import") });
}

export function useIsStoppingImport(): boolean {
  return useIsMutating({ mutationKey: STOP_IMPORT }) > 0;
}

/** What an import did (mirrors `ImportReport` in Rust). */
export type ImportReport = {
  imported: number;
  duplicates: number;
  /** Skipped because they were deleted from the vault before. */
  deleted: number;
  /** Taken back out of Recently Deleted. */
  restored: number;
  /** Skipped by a source with dates: when they were taken isn't known. */
  undated: number;
  videos: number;
  other: number;
  failed: string[];
  /** Someone stopped it before the end. What it had copied stays. */
  stopped: boolean;
  /** The id of the review opened for what it copied. */
  review: string | null;
};

const STOPPED_EARLY: ImportReport = {
  imported: 0,
  duplicates: 0,
  deleted: 0,
  restored: 0,
  undated: 0,
  videos: 0,
  other: 0,
  failed: [],
  stopped: true,
  review: null,
};

/** What to bring in from a folder (mirrors `ImportOptions` in Rust). Paths are relative to it. */
export type ImportOptions = {
  sourceId?: string;
  /** Exactly these, whatever the source's dates say. */
  photos?: string[];
  /** Of those, the ones to bring back though they were deleted before. */
  bringBackPhotos?: string[];
  /** New photos wait to be reviewed. A source's own setting wins. */
  review?: boolean;
};

/** Reload what an import changes. */
export function reloadImported(queryClient: QueryClient) {
  return Promise.all(
    [assetsQueryOptions.queryKey, reviewsQueryOptions.queryKey, SYNCS, FOLDER_SCAN].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}

type OnProgress = { onProgress: (p: Progress) => void };

export function useImportFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: IMPORT,
    mutationFn: ({ onProgress, ...args }: OnProgress & { source: string; options: ImportOptions }) =>
      withEvents("import-progress", onProgress, () => invoke<ImportReport>("import_folder", args)),
    onSuccess: () => reloadImported(queryClient),
  });
}

export function useSyncSource() {
  const queryClient = useQueryClient();
  const sourcesSaved = useSourcesSaved();

  return useMutation({
    mutationKey: IMPORT,
    mutationFn: async ({ onProgress, ...args }: OnProgress & { id: string; bringBack: boolean }) => {
      const asked = Date.now();
      // The sync reads the source's rules from disk.
      await sourcesSaved();
      // Rust can't stop a sync it hasn't been given yet.
      const stops = queryClient.getMutationCache().findAll({ mutationKey: STOP_IMPORT });
      if (stops.some(({ state }) => state.submittedAt >= asked)) return STOPPED_EARLY;
      return withEvents("import-progress", onProgress, () => invoke<ImportReport>("sync_source", args));
    },
    onSuccess: () => reloadImported(queryClient),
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
