import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { useTauriEvent } from "@/hooks/use-tauri-event";
import { type Progress, type SyncReport, useSyncVault } from "@/lib/api/library";
import { reported } from "@/lib/query-client";
import { activityStore } from "@/stores/activity-store";

/** Fewer photos than this update without a progress bar. */
const QUIET_UP_TO = 20;

/**
 * Sync the vault when it opens, and reload whenever the core finds files changed outside
 * the app (Finder, iCloud Drive, another Mac). A long sync shows in the top bar, and the
 * grid fills in as it goes.
 */
export function useVaultSync() {
  const queryClient = useQueryClient();
  const { mutateAsync } = useSyncVault();
  const showing = useRef(false);
  const reloaded = useRef(0);

  useEffect(() => {
    mutateAsync().catch(reported);
  }, [mutateAsync]);

  useTauriEvent<Progress>("sync-progress", (progress) => {
    if (progress.total <= QUIET_UP_TO) return;
    showing.current = true;
    activityStore.actions.setProgress(progress);
    if (Date.now() - reloaded.current > 1000) {
      reloaded.current = Date.now();
      void queryClient.invalidateQueries({ queryKey: ["assets"] });
    }
  });

  useTauriEvent<SyncReport>("library-changed", ({ merged }) => {
    if (showing.current) {
      showing.current = false;
      activityStore.actions.setProgress(null);
    }
    void queryClient.invalidateQueries();
    if (merged) {
      toast.success(
        `Merged changes from another Mac into ${merged.toLocaleString()} ${merged === 1 ? "photo" : "photos"}`,
      );
    }
  });
}
