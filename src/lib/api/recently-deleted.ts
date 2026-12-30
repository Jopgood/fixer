import { invoke } from "@tauri-apps/api/core";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";

import { assetsQueryOptions, PHOTO_EDITS } from "@/lib/api/assets";

/** How Recently Deleted looks after itself (mirrors `RecentlyDeleted` in Rust). */
export type RecentlyDeleted = {
  /** Null keeps photos until they're deleted for good by hand. */
  clearAfterDays: number | null;
};

export const recentlyDeletedQueryOptions = queryOptions({
  queryKey: ["recently-deleted"],
  queryFn: () => invoke<RecentlyDeleted>("get_recently_deleted"),
});

export function useRecentlyDeleted() {
  return useSuspenseQuery(recentlyDeletedQueryOptions).data;
}

export function useSaveRecentlyDeleted() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (settings: RecentlyDeleted) => invoke<void>("save_recently_deleted", { settings }),
    onSuccess: (_, settings) => queryClient.setQueryData(recentlyDeletedQueryOptions.queryKey, settings),
  });
}

/** What deleting for good did (mirrors `DeleteReport` in Rust). */
export type DeleteReport = { deleted: number; failed: string[] };

/** Move the files of photos in Recently Deleted to the Mac's Trash. Linked ones are left alone. */
export function useDeleteForGood() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: PHOTO_EDITS,
    mutationFn: (ids: number[]) => invoke<DeleteReport>("delete_for_good", { ids }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: assetsQueryOptions.queryKey }),
  });
}

/** Move one linked photo's original to the Trash, from Recently Deleted. */
export function useDeleteOriginal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: PHOTO_EDITS,
    mutationFn: (id: number) => invoke<DeleteReport>("delete_original", { id }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: assetsQueryOptions.queryKey }),
  });
}
