import { useIsMutating } from "@tanstack/react-query";
import { toast } from "sonner";

import type { Progress } from "@/lib/api/library";
import { INSTALL_KEY, useInstallSmartSearch } from "@/lib/api/smart-search";
import { formatMegabytes } from "@/lib/format";
import { nextProgressToast, SMART_SEARCH_TOASTS, showProgressToast } from "@/lib/progress-toast";
import { reported } from "@/lib/query-client";
import { activityStore } from "@/stores/activity-store";

const { download, photos } = SMART_SEARCH_TOASTS;
const title = "Downloading smart search";

/**
 * Download smart search's model. Once it's in, the download's toast hands on
 * to one for the look through the photos (`useEmbedPhotosInBackground`).
 */
export function useTurnOnSmartSearch() {
  const install = useInstallSmartSearch();

  const onProgress = (progress: Progress) => {
    activityStore.actions.setProgress(progress);
    const { done, total } = progress;
    if (done < total)
      showProgressToast(download, {
        title,
        detail: `${formatMegabytes(done)} of ${formatMegabytes(total)}`,
        progress,
      });
    else
      nextProgressToast(download, photos, { title: "Looking through your photos", detail: "Getting ready…" });
  };

  const turnOn = () => {
    showProgressToast(download, { title, detail: "Starting…" });
    return install
      .mutateAsync(onProgress)
      .catch(() => {
        toast.dismiss(download);
        toast.dismiss(photos);
        reported();
      })
      .finally(() => activityStore.actions.setProgress(null));
  };

  const pending = useIsMutating({ mutationKey: INSTALL_KEY }) > 0;
  return { turnOn, pending };
}
