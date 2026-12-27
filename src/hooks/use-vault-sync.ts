import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { useTauriEvent } from "@/hooks/use-tauri-event";
import { type Progress, type SyncReport, useSyncVault } from "@/lib/api/library";
import { reloadVault } from "@/lib/api/vault";
import { reported } from "@/lib/query-client";
import { activityStore } from "@/stores/activity-store";

/** A sync quicker than this shows no progress bar. */
const QUIET_FOR_MS = 1000;
const RELOAD_EVERY_MS = 1000;

/**
 * Sync the vault when it opens, and reload whenever the core finds files changed outside
 * the app (Finder, iCloud Drive, another Mac). A long sync shows in the top bar, and the
 * grid fills in as it goes.
 */
export function useVaultSync() {
  const queryClient = useQueryClient();
  const { mutateAsync } = useSyncVault();
  const showing = useRef(false);
  const started = useRef(0);
  const reloaded = useRef(0);
  const reload = useRef<number>(undefined);

  useEffect(() => {
    mutateAsync().catch(reported);
    // A vault closed mid-sync never hears that it finished.
    return () => {
      window.clearTimeout(reload.current);
      reload.current = undefined;
      activityStore.actions.setReadingPhotos(false);
      if (showing.current) activityStore.actions.setProgress(null);
      showing.current = false;
    };
  }, [mutateAsync]);

  useTauriEvent<Progress>("sync-progress", (progress) => {
    const now = Date.now();
    if (progress.done === 0) {
      started.current = now;
      activityStore.actions.setReadingPhotos(true);
      return;
    }
    // AI tagging runs alongside a sync and counts its photos in the same bar.
    const free = !activityStore.state.progress && progress.done < progress.total;
    if (showing.current || (free && now - started.current > QUIET_FOR_MS)) {
      showing.current = true;
      activityStore.actions.setProgress(progress);
    }
    reload.current ??= window.setTimeout(
      () => {
        reload.current = undefined;
        reloaded.current = Date.now();
        void queryClient.invalidateQueries({ queryKey: ["assets"] });
      },
      Math.max(0, reloaded.current + RELOAD_EVERY_MS - now),
    );
  });

  useTauriEvent<SyncReport>("library-changed", ({ merged }) => {
    window.clearTimeout(reload.current);
    reload.current = undefined;
    activityStore.actions.setReadingPhotos(false);
    if (showing.current) {
      showing.current = false;
      activityStore.actions.setProgress(null);
    }
    void reloadVault(queryClient);
    if (merged) {
      toast.success(
        `Merged changes from another Mac into ${merged.toLocaleString()} ${merged === 1 ? "photo" : "photos"}`,
      );
    }
  });
}
