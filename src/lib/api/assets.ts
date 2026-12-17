import { invoke } from "@tauri-apps/api/core";
import {
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
  type QueryClient,
} from "@tanstack/react-query";

import { applyEdit } from "@/lib/asset-edits";

/** Where a photo's shot date came from: its own, its roll's, EXIF, or nowhere. */
export type DateSource = "frame" | "roll" | "exif" | "unknown";

/** An AI suggestion waiting for a person to accept or reject it. */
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
  rollId: string | null;
  frameNo: number | null;
  /** The effective shot date, after inheritance from the roll. */
  shotDate: string | null;
  dateSource: DateSource;
  /** Set on this frame itself, overriding the roll. */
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

export function useEditAssets() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ ids, edit }: { ids: number[]; edit: AssetEdit }) =>
      invoke<void>("edit_assets", { ids, edit }),
    // Sidecars are written first; the grid changes once they have been.
    onSuccess: (_, { ids, edit }) =>
      updateCachedAssets(queryClient, ids, (asset) => applyEdit(asset, edit)),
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
