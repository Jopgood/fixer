import { invoke } from "@tauri-apps/api/core";
import {
  queryOptions,
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";

import type { Progress } from "@/lib/api/library";
import { withEvents } from "@/lib/tauri";

const FOUR_HOURS = 4 * 60 * 60 * 1000;

/** A downloaded version, waiting for a restart. Notes are one change per line. */
type ReadyUpdate = { version: string; notes: string };

type UpdateInfo = {
  version: string;
  automatic: boolean;
  /** None until this launch's first check. */
  checkedAt: string | null;
  ready: ReadyUpdate | null;
};

const updateInfoQueryOptions = queryOptions({
  queryKey: ["update-info"],
  queryFn: () => invoke<UpdateInfo>("update_info"),
  meta: { appWide: true },
});

export function useUpdateInfo(): UpdateInfo | undefined {
  return useQuery(updateInfoQueryOptions).data;
}

async function checkForUpdate(client: QueryClient) {
  const ready = await invoke<ReadyUpdate | null>("check_for_update");
  await client.invalidateQueries({ queryKey: updateInfoQueryOptions.queryKey });
  return ready;
}

/** Look for a new version at launch and every few hours, and download it, all without a word. */
export function useAutomaticUpdates() {
  const automatic = useUpdateInfo()?.automatic ?? false;
  useQuery({
    queryKey: ["update-check"],
    queryFn: ({ client }) => checkForUpdate(client),
    enabled: automatic,
    refetchInterval: FOUR_HOURS,
    refetchIntervalInBackground: true,
    meta: { appWide: true, quiet: true },
  });
}

const CHECK_KEY = ["updates", "check"];

export function useCheckForUpdate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: CHECK_KEY,
    mutationFn: (onProgress: (progress: Progress & { version: string }) => void) =>
      withEvents("update-download", onProgress, () => checkForUpdate(queryClient)),
  });
}

export function useIsCheckingForUpdate(): boolean {
  return useIsMutating({ mutationKey: CHECK_KEY }) > 0;
}

export function useSaveUpdateAutomatically() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (automatic: boolean) => invoke<void>("save_update_automatically", { automatic }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: updateInfoQueryOptions.queryKey }),
  });
}

export function useRestartToUpdate() {
  return useMutation({ mutationFn: () => invoke<void>("restart_to_update") });
}

/** What an update left to do. Answers once per launch. */
export function takeLaunch() {
  return invoke<{ updatedTo: string | null; reopenVault: string | null }>("take_launch");
}
