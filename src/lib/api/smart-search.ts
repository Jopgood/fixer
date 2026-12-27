import { invoke } from "@tauri-apps/api/core";
import {
  keepPreviousData,
  queryOptions,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { Progress } from "@/lib/api/library";
import type { Scores } from "@/lib/search";
import { withEvents } from "@/lib/tauri";

/** Smart search's model, on this Mac. Off until downloaded. */
type SmartSearchInfo = { installed: boolean; downloadBytes: number };

export const smartSearchQueryOptions = queryOptions({
  queryKey: ["smart-search"],
  queryFn: () => invoke<SmartSearchInfo>("smart_search_info"),
});

export function useSmartSearch(): SmartSearchInfo | undefined {
  return useQuery(smartSearchQueryOptions).data;
}

const INSTALL_KEY = ["smart-search", "install"];

export function useIsInstallingSmartSearch(): boolean {
  return useIsMutating({ mutationKey: INSTALL_KEY }) > 0;
}

export function useInstallSmartSearch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: INSTALL_KEY,
    mutationFn: (onProgress: (p: Progress) => void) =>
      withEvents("smart-search-download", onProgress, () => invoke<void>("install_smart_search")),
    onSettled: () => queryClient.invalidateQueries({ queryKey: smartSearchQueryOptions.queryKey }),
  });
}

export function useRemoveSmartSearch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => invoke<void>("remove_smart_search"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: smartSearchQueryOptions.queryKey }),
  });
}

/** Give smart search every photo it hasn't seen. Resolves to how many it took in. */
export function useEmbedPhotos() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["smart-search", "embed"],
    mutationFn: (onProgress: (p: Progress) => void) =>
      withEvents("embed-progress", onProgress, () => invoke<number>("embed_photos")),
    onSuccess: (count) => count > 0 && queryClient.invalidateQueries({ queryKey: ["smart-scores"] }),
  });
}

/** How well each photo matches `words`, while smart search is on. */
export function useSmartScores(words: string): Scores | undefined {
  const installed = useSmartSearch()?.installed ?? false;
  return useQuery({
    queryKey: ["smart-scores", words],
    queryFn: async () => new Map(await invoke<[number, number][]>("smart_scores", { text: words })),
    enabled: installed && words.length > 0,
    placeholderData: keepPreviousData,
    meta: { quiet: true },
  }).data;
}
