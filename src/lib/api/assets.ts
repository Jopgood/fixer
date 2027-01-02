import { invoke } from "@tauri-apps/api/core";
import {
  queryOptions,
  useIsMutating,
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
} from "@tanstack/react-query";
import { useMemo } from "react";

import { recentCollectionsStore } from "@/stores/recent-collections-store";

type DateSource = "set" | "exif" | "unknown";

export type ReviewDecision = "kept" | "removed" | "skipped" | "waiting";

export type Suggestion = {
  kind: "tag" | "caption" | "place";
  value: string;
  confidence: number;
  status: string;
  model: string;
  created: string;
};

/** Where a photo left in its own folder is (mirrors `Link` in Rust). */
export type Link = {
  /** The source it's linked from. */
  source: string;
  /** Relative to the source's folder. */
  path: string;
  /** As last seen, while its source was connected. */
  original: "here" | "onlineOnly" | "missing";
  size: number;
};

/** One photo, as the index knows it (mirrors `index::Asset` in Rust). */
export type Asset = {
  id: number;
  path: string;
  /** Kept forever: Fixer never renames a file. `title` is the display name. */
  originalFilename: string;
  thumb: string | null;
  favorite: boolean;
  capturedAt: string | null;
  camera: string | null;
  lens: string | null;
  width: number | null;
  height: number | null;
  stock: string | null;
  /** The effective date: what a person set, or else the file's. */
  shotDate: string | null;
  dateSource: DateSource;
  /** What a person set, over what the file says. */
  setShotDate: string | null;
  setCamera: string | null;
  setLens: string | null;
  rating: number;
  title: string | null;
  tags: string[];
  collections: string[];
  caption: string | null;
  suggestions: Suggestion[];
  importedAt: string;
  /** When it went to Recently Deleted; null for a photo in the library. */
  deletedAt: string | null;
  /** What a review last decided; null before any has. */
  review: string | null;
  reviewedAt: string | null;
  /** Null for a photo whose file is in the vault. */
  link: Link | null;
};

/** A change to one or more photos' sidecars (mirrors `Edit` in Rust). */
export type AssetEdit =
  | { kind: "rating"; value: number }
  | { kind: "favorite"; value: boolean }
  /** Into Recently Deleted, or back out of it. */
  | { kind: "deleted"; value: boolean }
  | { kind: "review"; value: Exclude<ReviewDecision, "waiting"> }
  | { kind: "title"; value: string }
  | { kind: "caption"; value: string }
  | { kind: "place"; value: string }
  /** Empty goes back to what the file says. */
  | { kind: "stock" | "camera" | "lens" | "shotDate"; value: string }
  | { kind: "addTags"; value: string[] }
  | { kind: "removeTags"; value: string[] }
  | { kind: "addToCollection"; value: string }
  | { kind: "removeFromCollection"; value: string };

export const assetsQueryOptions = queryOptions({
  queryKey: ["assets"],
  queryFn: () => invoke<Asset[]>("list_assets"),
});

const inLibrary = (assets: Asset[]) => assets.filter((asset) => !asset.deletedAt);

const recentlyDeleted = (assets: Asset[]) =>
  assets
    .filter((asset) => asset.deletedAt)
    .sort((a, b) => (b.deletedAt ?? "").localeCompare(a.deletedAt ?? ""));

/** Every photo in the library. The vault route loads them before rendering. */
export function useAssets() {
  return useSuspenseQuery({ ...assetsQueryOptions, select: inLibrary }).data;
}

/** The library and Recently Deleted together. */
export function useAllAssets() {
  return useSuspenseQuery(assetsQueryOptions).data;
}

/** Every photo in Recently Deleted, the last one deleted first. */
export function useDeletedAssets() {
  return useSuspenseQuery({ ...assetsQueryOptions, select: recentlyDeleted }).data;
}

/**
 * Change cached photos in place, rather than reloading the whole library
 * after every keypress. Only for changes the sidecars already hold.
 */
export function updateCachedAssets(
  queryClient: QueryClient,
  ids: Iterable<number>,
  update: (asset: Asset) => Asset,
) {
  const targets = new Set(ids);
  queryClient.setQueryData(assetsQueryOptions.queryKey, (assets) =>
    assets?.map((asset) => (targets.has(asset.id) ? update(asset) : asset)),
  );
}

/** Put photos the backend sent back after writing their sidecars into the cache. */
export function replaceCachedAssets(queryClient: QueryClient, updated: Asset[]) {
  const byId = new Map(updated.map((asset) => [asset.id, asset]));
  updateCachedAssets(queryClient, byId.keys(), (asset) => byId.get(asset.id) ?? asset);
}

/** The key edits that can rewrite many photos share. */
export const PHOTO_EDITS = ["photo-edits"];

export function useIsEditingPhotos(): boolean {
  return useIsMutating({ mutationKey: PHOTO_EDITS }) > 0;
}

export function useEditAssets() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: PHOTO_EDITS,
    mutationFn: ({ ids, edit }: { ids: number[]; edit: AssetEdit }) =>
      invoke<Asset[]>("edit_assets", { ids, edit }),
    onSuccess: (updated, { edit }) => {
      replaceCachedAssets(queryClient, updated);
      if (edit.kind === "addToCollection") recentCollectionsStore.actions.used(edit.value);
    },
  });
}

const DECISIONS = [...PHOTO_EDITS, "review"];

/** What a photo's sidecar said before a decision (mirrors `Before` in Rust). */
export type Before = Pick<Asset, "id" | "review" | "reviewedAt">;

export type Decide = { ids: number[] } & (
  | { decision: Exclude<ReviewDecision, "waiting"> }
  /** Takes a decision back. */
  | { decision: "waiting"; before: Before[] }
);

/** One at a time, so an undo can't overtake the decision it undoes. */
export function useDecidePhotos() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: DECISIONS,
    scope: { id: "photo-review" },
    mutationFn: (decide: Decide) =>
      decide.decision === "waiting"
        ? invoke<Asset[]>("undecide_photos", { photos: decide.before })
        : invoke<Asset[]>("edit_assets", {
            ids: decide.ids,
            edit: { kind: "review", value: decide.decision } satisfies AssetEdit,
          }),
    onSuccess: (updated) => replaceCachedAssets(queryClient, updated),
    // It stops at the first photo that fails, with the ones before it saved.
    onError: () => queryClient.invalidateQueries({ queryKey: assetsQueryOptions.queryKey }),
  });
}

/** The latest decision still being saved for each photo; the cached photo doesn't have it yet. */
export function useUnsavedDecisions(): Map<number, Decide> {
  const saving = useMutationState({
    filters: { mutationKey: DECISIONS, status: "pending" },
    select: ({ state }) => state.variables as Decide,
  });
  return useMemo(
    () => new Map(saving.flatMap((decide) => decide.ids.map((id) => [id, decide] as const))),
    [saving],
  );
}

/**
 * A screen-sized copy of one photo, made on first request and cached on disk.
 * Quiet on failure: the thumbnail stays up instead.
 */
export function previewQueryOptions(id: number) {
  return queryOptions({
    queryKey: ["preview", id],
    queryFn: () => invoke<string>("preview", { id }),
    meta: { quiet: true },
  });
}

/**
 * A full-size copy of one photo, for zooming in past what the preview holds.
 * Made on first request and cached on disk; quiet on failure, so the preview stays up.
 */
export function fullPreviewQueryOptions(id: number) {
  return queryOptions({
    queryKey: ["full-preview", id],
    queryFn: () => invoke<string>("full_preview", { id }),
    meta: { quiet: true },
  });
}

/** Ask for every preview and full-size copy again, once their files have been deleted. */
export function resetPreviews(queryClient: QueryClient) {
  void queryClient.resetQueries({ queryKey: ["preview"] });
  void queryClient.resetQueries({ queryKey: ["full-preview"] });
}

/** Fetch a linked original its cloud service keeps online, and make its preview. */
export function useDownloadOriginal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => invoke<Asset[]>("download_original", { id }),
    onSuccess: (updated, id) => {
      replaceCachedAssets(queryClient, updated);
      void queryClient.resetQueries({ queryKey: previewQueryOptions(id).queryKey });
      void queryClient.resetQueries({ queryKey: fullPreviewQueryOptions(id).queryKey });
    },
  });
}

/** Where a photo in the vault was copied from (mirrors `CopiedFrom` in Rust). */
export type CopiedFrom = {
  /** The file, or the folder it was imported from if that's all that's known. */
  path: string;
  isFile: boolean;
  /** The source may have been removed since. */
  sourceId: string | null;
};

/** Null for a photo no import covers, such as one put in the vault by hand. */
export function useCopiedFrom(asset: Pick<Asset, "id" | "path" | "link">) {
  return useQuery({
    // The path changes when a link becomes a copy.
    queryKey: ["copied-from", asset.id, asset.path],
    queryFn: () => invoke<CopiedFrom | null>("get_copied_from", { id: asset.id }),
    enabled: asset.link === null,
    meta: { quiet: true },
  }).data;
}
