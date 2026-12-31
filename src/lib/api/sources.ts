import { invoke } from "@tauri-apps/api/core";
import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { useState } from "react";

import { assetsQueryOptions } from "@/lib/api/assets";
import type { ImportReport, Progress } from "@/lib/api/library";
import { reviewsQueryOptions } from "@/lib/api/reviews";
import { STORAGE } from "@/lib/api/storage";
import { withEvents } from "@/lib/tauri";

export type LeftOut = { path: string; takenAt: string | null };

/** A folder or card Fixer goes back to for new photos, stored in `.fixer/sources` (mirrors `Source`). */
export type Source = {
  /** Empty for a source not saved yet; the backend assigns one. */
  id: string;
  name: string;
  path: string;
  /** Only photos taken between these are synced; either can be empty. */
  from: string;
  to: string;
  /** Sync whenever it's connected and has something new, not only when asked. */
  automatic: boolean;
  /** Photos it brings in wait to be reviewed. */
  review: boolean;
  /** Photos a sync leaves alone. */
  leftOut: LeftOut[];
  /** New photos stay in the folder instead of being copied. Changed with `useSetSourceLinked`. */
  linked: boolean;
  /** Set by the backend when a linked source is taken out and its photos' tags are kept. */
  disconnected: boolean;
};

export type SourceState = Source & {
  connected: boolean;
  /** It's syncing by itself now. */
  syncing: boolean;
  /** On a camera's card, whose photos are always copied. */
  memoryCard: boolean;
};

/** One time a source brought photos in, or had its links replaced with copies. */
export type SourceSync = ImportReport & {
  importedAt: string;
  /** Where its photos went, relative to the vault. Only this source's photos go there. */
  folders: string[];
  replacedLinks: boolean;
};

/** A photo in a folder outside the vault. */
export type FolderPhoto = {
  /** Relative to the folder. */
  path: string;
  takenAt: string | null;
  status: "new" | "inVault" | "recentlyDeleted" | "deletedForGood";
  size: number;
  /** A cloud service keeps it elsewhere, so reading it means downloading it. */
  onlineOnly: boolean;
};

export type FolderScan = {
  path: string;
  name: string;
  photos: FolderPhoto[];
  videos: number;
  /** When the newest photo in the last import from here was taken. */
  lastImport: string | null;
  /** Linking it brings back photos that were linked before. */
  wasLinked: boolean;
  memoryCard: boolean;
};

export type SourcePreview = {
  photos: FolderPhoto[];
  /** There are others after these. */
  more: boolean;
};

export const sourcesQueryOptions = queryOptions({
  queryKey: ["sources"],
  queryFn: () => invoke<SourceState[]>("list_sources"),
});

export function useSources() {
  return useSuspenseQuery(sourcesQueryOptions).data;
}

export const SYNCS = ["source-syncs"];
export const FOLDER_SCAN = ["folder-scan"];

/** Newest first. */
export const syncsQueryOptions = (id: string) =>
  queryOptions({
    queryKey: [...SYNCS, id],
    queryFn: () => invoke<SourceSync[]>("list_syncs", { id }),
  });

/** Photos in a source's folder that the vault has copies of (mirrors `Copies` in Rust). */
export type Copies = {
  count: number;
  /** An online-only original can't be compared with its copy, so its copy can't be replaced. */
  replaceable: number;
  /** Bytes the replaceable ones take up in the vault. */
  size: number;
};

const NO_COPIES: Copies = { count: 0, replaceable: 0, size: 0 };

export function useCopies(source: SourceState | undefined): Copies {
  const { data = NO_COPIES } = useQuery({
    queryKey: [...SYNCS, source?.id, "copies"],
    queryFn: () => invoke<Copies>("get_copies", { id: source?.id }),
    enabled: !!source?.connected,
    // Deleting or restoring a copy changes it.
    staleTime: 0,
  });
  return data;
}

/** Linked photos to copy into the vault: some, or every one a source has. */
export type LinkedPhotos = { photos: number[] } | { source: string };

/** What copying linked photos would take (mirrors `Links` in Rust). */
export type Links = {
  /** How many can be copied now, the online-only ones among them. */
  count: number;
  /** Bytes, of all `count`. */
  size: number;
  onlineOnly: number;
  downloadSize: number;
  /** Their originals are missing or not connected. */
  unavailable: number;
  /** Bytes free on the vault's disk. */
  free: number;
};

export const linksQueryOptions = (photos: LinkedPhotos) =>
  queryOptions({
    queryKey: ["links", photos],
    queryFn: () => invoke<Links>("get_links", { photos }),
    staleTime: 0,
    gcTime: 0,
  });

/** Read a folder, stopping when `signal` says nobody is waiting for it any more. */
function readFolder<T>(
  signal: AbortSignal,
  onProgress: (progress: Progress | null) => void,
  read: () => Promise<T>,
) {
  signal.addEventListener("abort", () => void invoke("stop_scan").catch(() => {}), { once: true });
  onProgress(null);
  return withEvents("scan-progress", onProgress, () => {
    signal.throwIfAborted();
    return read();
  });
}

/** What decides how a folder can be added. Photos on a camera's card are always copied. */
export function checkNewFolder(path: string) {
  return invoke<Pick<FolderScan, "wasLinked" | "memoryCard">>("new_folder", { path });
}

/** What's in a folder now: read again each time a screen opens on it, until it's left. */
export function useFolderScan(path: string, enabled = true) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const scan = useQuery({
    queryKey: [...FOLDER_SCAN, path],
    queryFn: ({ signal }) =>
      readFolder(signal, setProgress, () => invoke<FolderScan>("scan_folder", { path })),
    enabled,
    gcTime: 0,
    meta: { quiet: true },
  });
  return { ...scan, progress };
}

/** The first `count` photos a sync could bring in; none are read while it's 0. */
export function useSourcePreview({ id, from, to }: Source, count: number) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const preview = useQuery({
    queryKey: [...FOLDER_SCAN, id, from, to, count],
    queryFn: ({ signal }) =>
      readFolder(signal, setProgress, () => invoke<SourcePreview>("preview_source", { id, count })),
    enabled: count > 0,
    placeholderData: count > 0 ? keepPreviousData : undefined,
    gcTime: 0,
    meta: { quiet: true },
  });
  return { ...preview, progress };
}

export const folderThumbQueryOptions = (path: string) =>
  queryOptions({
    queryKey: ["folder-thumb", path],
    queryFn: () => invoke<string>("folder_thumb", { path }),
    // Another card can have a different photo at the same path.
    gcTime: 0,
    meta: { quiet: true },
  });

/** Changes to sources are saved one at a time, in order. */
const SAVE_SOURCE = { id: "save-source" };

/** Resolves once every change to a source made so far is saved, or has failed. */
export function useSourcesSaved() {
  return useMutation({ scope: SAVE_SOURCE, mutationFn: () => Promise.resolve() }).mutateAsync;
}

/** Create (empty id) or update a source. Resolves to the saved one. */
export function useSaveSource() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: SAVE_SOURCE,
    mutationFn: (source: Source) => invoke<SourceState>("save_source", { source }),
    onSuccess: () => reloadSources(queryClient, true),
  });
}

/** Linking and disconnecting put photos in the library or take them out. */
function reloadSources(queryClient: QueryClient, photos: boolean) {
  return Promise.all([
    queryClient.invalidateQueries(sourcesQueryOptions),
    queryClient.invalidateQueries({ queryKey: STORAGE }),
    photos && queryClient.invalidateQueries({ queryKey: assetsQueryOptions.queryKey }),
    photos && queryClient.invalidateQueries({ queryKey: reviewsQueryOptions.queryKey }),
  ]);
}

/** Change some of a saved source. Changes made in quick succession add up. */
export function useUpdateSource(id: string) {
  const queryClient = useQueryClient();
  const { queryKey } = sourcesQueryOptions;

  return useMutation({
    scope: SAVE_SOURCE,
    mutationFn: (change: Partial<Source> | ((saved: Source) => Partial<Source>)) => {
      const saved = queryClient.getQueryData(queryKey)?.find((source) => source.id === id);
      if (!saved) throw new Error("That source was removed.");
      return invoke<SourceState>("save_source", {
        source: { ...saved, ...(typeof change === "function" ? change(saved) : change) },
      });
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKey, (old) => old?.map((source) => (source.id === id ? saved : source)));
      return queryClient.invalidateQueries({ queryKey });
    },
  });
}

/** Copy a source's new photos, or link them. The ones it has brought in stay as they are. */
export function useSetSourceLinked() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: SAVE_SOURCE,
    mutationFn: (args: { id: string; linked: boolean }) => invoke<SourceState>("set_source_linked", args),
    onSuccess: () => reloadSources(queryClient, false),
  });
}

/** How many photos from a source's folder were deleted for good, so syncs skip them. */
export function useDeletionCount(sourceId: string | undefined) {
  return useQuery({
    queryKey: [...SYNCS, sourceId, "deletions"],
    queryFn: () => invoke<number>("count_deletions", { sourceId }),
    enabled: sourceId !== undefined,
    // Deleting a photo changes it.
    staleTime: 0,
  }).data;
}

/**
 * Take a source out of Fixer. Photos it copied stay; ones it linked go. `forget` also throws
 * away the linked photos' sidecars, and lets photos deleted from it be imported again.
 */
export function useRemoveSource() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: SAVE_SOURCE,
    mutationFn: (args: { id: string; forget: boolean }) => invoke<void>("remove_source", args),
    onSuccess: () => reloadSources(queryClient, true),
  });
}
