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
import {
  FOLDER_SCAN,
  SYNCS,
  sourcesQueryOptions,
  useSourcesSaved,
  type LinkedPhotos,
} from "@/lib/api/sources";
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

/** Stop the import, source sync, or swapping of copies and links that's running. Settles once it has stopped. */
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

/** What replacing copies with links did (mirrors `ReplaceReport` in Rust). */
export type ReplaceReport = {
  replaced: number;
  /** Copies that aren't identical to their originals. */
  kept: number;
  failed: string[];
  stopped: boolean;
};

const REPLACE = [...LIBRARY_WORK, "replace"];

type ReplaceArgs = OnProgress & { sourceId: string };

/** How long to leave between showing photos as they're linked or copied. */
const SHOW_CHANGED_MS = 1000;

/** Run a command that changes photos one by one, showing them as it goes. */
function showingPhotos<T>(
  queryClient: QueryClient,
  onProgress: OnProgress["onProgress"],
  run: () => Promise<T>,
) {
  let shown = Date.now();
  const onChanged = (progress: Progress) => {
    onProgress(progress);
    if (Date.now() - shown < SHOW_CHANGED_MS) return;
    shown = Date.now();
    void queryClient.invalidateQueries(assetsQueryOptions, { cancelRefetch: false });
  };
  return withEvents("import-progress", onChanged, run);
}

export function useReplaceCopies() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: REPLACE,
    // Kept for `useKeptCopies`.
    gcTime: Infinity,
    mutationFn: ({ sourceId, onProgress }: ReplaceArgs) =>
      showingPhotos(queryClient, onProgress, () => invoke<ReplaceReport>("replace_copies", { id: sourceId })),
    // A failure part way leaves the ones before it replaced.
    onSettled: () => reloadImported(queryClient),
  });
}

export function useReplacingSourceId(): string | null {
  const [sourceId] = useMutationState({
    filters: { mutationKey: REPLACE, status: "pending" },
    select: ({ state }) => (state.variables as ReplaceArgs).sourceId,
  });
  return sourceId ?? null;
}

/** How many copies the last replacing of a source's left, since they aren't identical to their originals. */
export function useKeptCopies(sourceId: string): number {
  const kept = useMutationState({
    filters: {
      mutationKey: REPLACE,
      status: "success",
      predicate: ({ state }) => (state.variables as ReplaceArgs).sourceId === sourceId,
    },
    select: ({ state }) => (state.data as ReplaceReport).kept,
  });
  return kept.at(-1) ?? 0;
}

/** What copying linked photos into the vault did (mirrors `CopyReport` in Rust). */
export type CopyReport = {
  copied: number;
  /** Still linked: their originals are missing or not connected. */
  unavailable: number;
  /** `<file>: <reason>` for each. */
  failed: string[];
  stopped: boolean;
};

const COPY_LINKS = [...LIBRARY_WORK, "copy-links"];

type CopyLinksArgs = OnProgress & { photos: LinkedPhotos };

export function useCopyLinks() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: COPY_LINKS,
    mutationFn: ({ photos, onProgress }: CopyLinksArgs) =>
      showingPhotos(queryClient, onProgress, () => invoke<CopyReport>("copy_links", { photos })),
    // A failure part way leaves the ones before it copied.
    onSettled: () => reloadImported(queryClient),
  });
}

/** The source all of whose linked photos are being copied into the vault. */
export function useCopyingSourceId(): string | null {
  const [sourceId] = useMutationState({
    filters: { mutationKey: COPY_LINKS, status: "pending" },
    select: ({ state }) => {
      const { photos } = state.variables as CopyLinksArgs;
      return "source" in photos ? photos.source : null;
    },
  });
  return sourceId ?? null;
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
