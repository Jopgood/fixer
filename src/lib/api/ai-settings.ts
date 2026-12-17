import { invoke } from "@tauri-apps/api/core";
import {
  queryOptions,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";

/** Per vault, on this Mac. AI is off until the person turns it on. */
export type AiSettings = { enabled: boolean; model: string; sendTags: boolean };

export type AiModel = { id: string; label: string; perRoll: number };

export type AiInfo = AiSettings & { hasKey: boolean; models: AiModel[] };

export const aiSettingsQueryOptions = queryOptions({
  queryKey: ["ai-settings"],
  queryFn: () => invoke<AiInfo>("get_ai"),
});

export function useAiSettings() {
  return useSuspenseQuery(aiSettingsQueryOptions).data;
}

export function useSaveAiSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ enabled, model, sendTags }: AiSettings) =>
      invoke<void>("save_ai", { settings: { enabled, model, sendTags } }),
    onMutate: (settings) =>
      queryClient.setQueryData(aiSettingsQueryOptions.queryKey, (info) =>
        info ? { ...info, ...settings } : info,
      ),
    onError: () => queryClient.invalidateQueries(aiSettingsQueryOptions),
  });
}

/** Store the API key in the Keychain; an empty key removes it. */
export function useSetApiKey() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (key: string) => invoke<void>("set_api_key", { key }),
    onSuccess: () => queryClient.invalidateQueries(aiSettingsQueryOptions),
  });
}
