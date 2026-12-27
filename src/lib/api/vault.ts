import { invoke } from "@tauri-apps/api/core";
import {
  queryOptions,
  useMutation,
  useQueryClient,
  type Query,
  type QueryClient,
} from "@tanstack/react-query";

import { vaultStore } from "@/stores/vault-store";

/** The open library: a folder the person chose (mirrors `vault::Vault`). */
export type Vault = { path: string; name: string; id: string };

export const recentVaultsQueryOptions = queryOptions({
  queryKey: ["recent-vaults"],
  queryFn: () => invoke<string[]>("recent_vaults"),
  // Vaults are moved, deleted and unplugged outside Fixer.
  staleTime: 0,
  refetchOnWindowFocus: true,
  meta: { appWide: true },
});

const aboutVault = { predicate: ({ meta }: Query) => !meta?.appWide };

/** Drop what is cached about the vault that was open. */
export function forgetVault(queryClient: QueryClient) {
  queryClient.removeQueries(aboutVault);
}

/** Reload everything about the open vault. App-wide queries stay put: one of them contacts GitHub. */
export function reloadVault(queryClient: QueryClient) {
  return queryClient.invalidateQueries(aboutVault);
}

/** Open a vault, or make one in an empty folder with `create`. */
export function useOpenVault() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ path, create }: { path: string; create: boolean }) =>
      invoke<Vault>(create ? "create_vault" : "open_vault", { path }),
    onSuccess: (vault) => {
      forgetVault(queryClient);
      vaultStore.actions.open(vault);
    },
    onError: () => queryClient.invalidateQueries(recentVaultsQueryOptions),
  });
}

export function useForgetRecentVault() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (path: string) => invoke<string[]>("forget_recent_vault", { path }),
    onSuccess: (recent) => queryClient.setQueryData(recentVaultsQueryOptions.queryKey, recent),
  });
}

export function revealInFinder(path: string) {
  return invoke<void>("reveal_in_finder", { path });
}

/** `path` from the vault's root, as photos and rolls store theirs. */
export function revealInVault(path: string) {
  return revealInFinder(`${vaultStore.state.vault?.path}/${path}`);
}
