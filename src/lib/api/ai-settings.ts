import { invoke } from "@tauri-apps/api/core";
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";

/** Per vault, on this Mac. AI is off until the person turns it on. */
type AiSettings = {
  enabled: boolean;
  provider: AiProvider;
  /** AWS region; only Bedrock uses it. */
  region: string;
  model: string;
  sendTags: boolean;
};

export type AiProvider = "anthropic" | "bedrock";

export type AiModel = { id: string; label: string; perRoll: number };

type AiInfo = AiSettings & { hasKey: boolean; models: AiModel[] };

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
    mutationFn: ({ enabled, provider, region, model, sendTags }: AiSettings) =>
      invoke<void>("save_ai", { settings: { enabled, provider, region, model, sendTags } }),
    onMutate: (settings) =>
      queryClient.setQueryData(aiSettingsQueryOptions.queryKey, (info) =>
        info ? { ...info, ...settings } : info,
      ),
    // `hasKey` depends on the provider, so it has to come back from Rust.
    onSettled: () => queryClient.invalidateQueries(aiSettingsQueryOptions),
  });
}

/** Store a provider's API key in the Keychain; an empty key removes it. */
export function useSetApiKey(provider: AiProvider) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (key: string) => invoke<void>("set_api_key", { provider, key }),
    onSuccess: () => queryClient.invalidateQueries(aiSettingsQueryOptions),
  });
}
