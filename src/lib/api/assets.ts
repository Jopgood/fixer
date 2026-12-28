import { invoke } from "@tauri-apps/api/core";
import {
  queryOptions,
  useIsMutating,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
} from "@tanstack/react-query";

type DateSource = "set" | "exif" | "unknown";

export type Suggestion = {
  kind: "tag" | "caption" | "place";
  value: string;
  confidence: number;
  status: string;
  model: string;
  created: string;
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
};

/** A change to one or more photos' sidecars (mirrors `Edit` in Rust). */
export type AssetEdit =
  | { kind: "rating"; value: number }
  | { kind: "favorite"; value: boolean }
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

/** Every photo in the vault. The vault route loads them before rendering. */
export function useAssets() {
  return useSuspenseQuery(assetsQueryOptions).data;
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
    onSuccess: (updated) => replaceCachedAssets(queryClient, updated),
  });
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
