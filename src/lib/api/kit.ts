import { invoke } from "@tauri-apps/api/core";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";

export type Stock = { maker: string; name: string; kind: string; iso: number };
export type Gear = { maker: string; model: string; nickname: string };

/** Film stocks, cameras and lenses offered when filling in a photo (`.fixer/kit.json`). */
export type Kit = { stocks: Stock[]; cameras: Gear[]; lenses: Gear[] };

export const kitQueryOptions = queryOptions({
  queryKey: ["kit"],
  queryFn: () => invoke<Kit>("get_kit"),
});

export function useKit() {
  return useSuspenseQuery(kitQueryOptions).data;
}

/** Saves the whole kit. The cache changes at once, so the next save builds on this one. */
export function useSaveKit() {
  const queryClient = useQueryClient();

  return useMutation({
    scope: { id: "save-kit" },
    mutationFn: (kit: Kit) => invoke<void>("save_kit", { kit }),
    onMutate: (kit) => {
      // A reload already under way would put the kit back to how it was.
      void queryClient.cancelQueries(kitQueryOptions);
      queryClient.setQueryData(kitQueryOptions.queryKey, kit);
    },
    onError: () => queryClient.invalidateQueries(kitQueryOptions),
  });
}
