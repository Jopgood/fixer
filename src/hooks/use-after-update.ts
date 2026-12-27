import { useEffect, useEffectEvent } from "react";
import { toast } from "sonner";

import { takeLaunch } from "@/lib/api/updates";
import { vaultStore } from "@/stores/vault-store";

/** After restarting to update: back into the vault that was open, and say it worked. */
export function useAfterUpdate(openVault: (path: string) => Promise<void>) {
  const resume = useEffectEvent(async () => {
    const { updatedTo, reopenVault } = await takeLaunch();
    if (reopenVault) await openVault(reopenVault);
    if (updatedTo)
      toast.success(`Updated to Fixer ${updatedTo}`, {
        description: vaultStore.state.vault ? "Your vault is as you left it." : undefined,
      });
  });

  useEffect(() => {
    // Without an answer the welcome screen is still right.
    resume().catch(() => {});
  }, []);
}
