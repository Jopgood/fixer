import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { useAssets } from "@/lib/api/assets";
import type { Progress } from "@/lib/api/library";
import { useEmbedPhotos, useSmartSearch } from "@/lib/api/smart-search";
import {
  finishProgressToast,
  isToastShowing,
  SMART_SEARCH_TOASTS,
  showProgressToast,
} from "@/lib/progress-toast";
import { reported } from "@/lib/query-client";
import { activityStore } from "@/stores/activity-store";

const { photos } = SMART_SEARCH_TOASTS;

/** Only right after turning smart search on is there a toast to update; later runs stay quiet. */
function report(progress: Progress) {
  activityStore.actions.setProgress(progress.total ? progress : null);
  if (!isToastShowing(photos)) return;
  showProgressToast(photos, {
    title: "Looking through your photos",
    detail: `${progress.done.toLocaleString()} of ${progress.total.toLocaleString()}`,
    progress,
  });
}

function finish() {
  finishProgressToast(photos, "Smart search is on", "Try describing a photo in the search box.");
}

/**
 * While smart search is on, give it each photo it hasn't seen: the whole
 * library once, then whatever an import brings in.
 */
export function useEmbedPhotosInBackground() {
  const installed = useSmartSearch()?.installed ?? false;
  const count = useAssets().length;
  const { mutateAsync } = useEmbedPhotos();
  // Photos that arrive during a run get a run of their own once it ends.
  const running = useRef(false);
  const again = useRef(false);

  useEffect(() => {
    if (!installed) return;
    if (count === 0) return finish();
    if (running.current) {
      again.current = true;
      return;
    }
    const run = (): Promise<void> => {
      again.current = false;
      return mutateAsync(report).then(() => (again.current ? run() : finish()));
    };
    running.current = true;
    run()
      .catch(() => {
        toast.dismiss(photos);
        reported();
      })
      .finally(() => {
        running.current = false;
        activityStore.actions.setProgress(null);
      });
  }, [installed, count, mutateAsync]);
}
