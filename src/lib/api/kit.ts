import { invoke } from "@tauri-apps/api/core";
import {
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";

export type Stock = { maker: string; name: string; kind: string; iso: number };
export type Gear = { maker: string; model: string; nickname: string };

/** Film stocks, cameras and lenses offered when filling in a roll (`.fixer/kit.json`). */
export type Kit = { stocks: Stock[]; cameras: Gear[]; lenses: Gear[] };

export const kitQueryOptions = queryOptions({
  queryKey: ["kit"],
  queryFn: () => invoke<Kit>("get_kit"),
});

export function useKit() {
  return useSuspenseQuery(kitQueryOptions).data;
}

/** Saves the whole kit. The cache changes at once, so typing never lags. */
export function useSaveKit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (kit: Kit) => invoke<void>("save_kit", { kit }),
    onMutate: (kit) => queryClient.setQueryData(kitQueryOptions.queryKey, kit),
    onError: () => queryClient.invalidateQueries(kitQueryOptions),
  });
}
