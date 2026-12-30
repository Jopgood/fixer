import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invoke } from "@tauri-apps/api/core";

/** A folder taken out of Fixer whose photos' tags and ratings were kept. */
export type DisconnectedFolder = { id: string; name: string; path: string; photos: number; size: number };

/** What Fixer keeps for the open vault (mirrors `Storage` in Rust). Sizes are in bytes. */
export type Storage = {
  /** Without the grid's thumbnails. */
  pictures: number;
  /** The part of `pictures` that clearing leaves, as it can't be made again now. */
  kept: number;
  /** Left on this Mac by vaults that have gone. */
  oldVaults: number;
  disconnected: DisconnectedFolder[];
  /** Photos deleted for good, which syncs and imports skip. */
  deletions: number;
};

const STORAGE = ["storage"];

export function useStorage() {
  return useQuery({
    queryKey: STORAGE,
    queryFn: () => invoke<Storage>("get_storage"),
    // Nearly everything in the app changes it.
    staleTime: 0,
  }).data;
}

type Clear = "clear_pictures" | "clear_old_vaults" | "forget_deletions";

export function useClearStorage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (what: Clear) => invoke<void>(what),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STORAGE }),
  });
}

/** Move the tags and ratings kept for a disconnected folder to the Mac's Trash. */
export function useEraseFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => invoke<void>("remove_source", { id, forget: true }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: STORAGE }),
  });
}
