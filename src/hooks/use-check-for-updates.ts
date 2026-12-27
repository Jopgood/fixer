import { toast } from "sonner";

import { useCheckForUpdate } from "@/lib/api/updates";
import { finishProgressToast, isToastShowing, showProgressToast } from "@/lib/progress-toast";
import { reported } from "@/lib/query-client";
import { uiStore } from "@/stores/ui-store";

const TOAST = "update-check";

/** A check the person asked for: it says how it's going, then opens the notes. */
export function useCheckForUpdates() {
  const { mutateAsync } = useCheckForUpdate();

  return () => {
    showProgressToast(TOAST, { title: "Checking for updates…", detail: "Asking GitHub" });
    return mutateAsync(({ version, ...progress }) => {
      if (!isToastShowing(TOAST)) return;
      showProgressToast(TOAST, {
        title: `Downloading Fixer ${version}`,
        detail: "You can keep working.",
        progress,
      });
    })
      .then((ready) => {
        if (!ready) return finishProgressToast(TOAST, "Fixer is up to date");
        if (isToastShowing(TOAST)) uiStore.actions.setUpdateOpen(true);
        toast.dismiss(TOAST);
      })
      .catch(() => {
        toast.dismiss(TOAST);
        reported();
      });
  };
}
