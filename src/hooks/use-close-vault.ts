import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";

import { recentVaultsQueryOptions } from "@/lib/api/vault";
import { selectionStore } from "@/stores/selection-store";
import { uiStore } from "@/stores/ui-store";
import { vaultStore } from "@/stores/vault-store";

/** Back to the welcome screen, forgetting everything about this vault. */
export function useCloseVault() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  return async () => {
    vaultStore.actions.close();
    selectionStore.actions.clear();
    uiStore.actions.reset();
    // Leave first, so nothing on screen refetches what is being cleared.
    await navigate({ to: "/" });
    queryClient.removeQueries({
      predicate: ({ queryKey }) => queryKey[0] !== recentVaultsQueryOptions.queryKey[0],
    });
  };
}
