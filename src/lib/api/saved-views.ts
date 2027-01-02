import { invoke } from "@tauri-apps/api/core";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";

import { savedViewSchema, type SavedView } from "@/lib/saved-views";

export const savedViewsQueryOptions = queryOptions({
  queryKey: ["saved-views"],
  queryFn: async () => savedViewSchema.array().parse(await invoke("list_saved_views")),
});

export function useSavedViews() {
  return useSuspenseQuery(savedViewsQueryOptions).data;
}

/** Create (empty id) or update a view. Resolves to the saved one. */
export function useSaveView() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: { id: "save-view" },
    mutationFn: (view: SavedView) => invoke<SavedView>("save_view", { view }),
    onSuccess: () => queryClient.invalidateQueries(savedViewsQueryOptions),
  });
}

export function useRemoveSavedView() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: { id: "save-view" },
    mutationFn: (id: string) => invoke<void>("remove_saved_view", { id }),
    onSuccess: () => queryClient.invalidateQueries(savedViewsQueryOptions),
  });
}
