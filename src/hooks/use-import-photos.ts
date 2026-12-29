import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";

import {
  useImportFolder,
  useStopImport,
  useSyncSource,
  type ImportOptions,
  type ImportReport,
  type Progress,
} from "@/lib/api/library";
import { reviewsQueryOptions } from "@/lib/api/reviews";
import type { Source } from "@/lib/api/sources";
import { added, progressDetail, reportDetail, reportTitle } from "@/lib/import-report";
import { isToastShowing, showProgressToast } from "@/lib/progress-toast";
import { reported } from "@/lib/query-client";
import { isFromImport } from "@/lib/review";
import { closeWithVault } from "@/lib/vault-toasts";
import { activityStore } from "@/stores/activity-store";

const IMPORT_TOAST = "import";

async function withProgress(
  start: (onProgress: (progress: Progress) => void) => Promise<ImportReport>,
  stop: () => Promise<void>,
  title: string,
  nothingNew: string,
  /** Opens the review, if the new photos wait for one. */
  review: (() => void) | null,
) {
  let latest: Progress | null = null;
  let stopping = false;
  const show = () =>
    showProgressToast(IMPORT_TOAST, {
      title,
      detail: progressDetail(latest),
      progress: latest,
      action: {
        label: stopping ? "Stopping…" : "Stop",
        disabled: stopping,
        onClick: () => {
          stopping = true;
          show();
          void stop().catch(reported);
        },
      },
    });

  activityStore.actions.setImportProgress(null);
  show();
  try {
    const report = await start((progress) => {
      latest = progress;
      activityStore.actions.setProgress(progress);
      activityStore.actions.setImportProgress(progress);
      if (isToastShowing(IMPORT_TOAST)) show();
    });
    const showResult = added(report) ? toast.success : report.failed.length ? toast.error : toast;
    const worthSaying = added(report) || report.failed.length || report.stopped;
    closeWithVault(
      showResult(worthSaying ? reportTitle(report) : nothingNew, {
        description: reportDetail(report),
        closeButton: true,
        action: review && report.imported > 0 && { label: "Review", onClick: review },
      }),
    );
  } catch {
    reported();
  } finally {
    toast.dismiss(IMPORT_TOAST);
    activityStore.actions.setProgress(null);
  }
}

/** Copy photos into the vault, with progress across the top and in a toast. */
export function useImportPhotos() {
  const importFolder = useImportFolder();
  const syncSource = useSyncSource();
  const { mutateAsync: stop } = useStopImport();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const goToNewest = async () => {
    const review = (await queryClient.fetchQuery(reviewsQueryOptions)).find(isFromImport);
    await (review
      ? navigate({ to: "/review/$reviewId", params: { reviewId: review.id } })
      : navigate({ to: "/review" }));
  };
  const openReview = () => void goToNewest().catch(reported);

  return {
    importPhotos: (source: string, options: ImportOptions) =>
      withProgress(
        (onProgress) => importFolder.mutateAsync({ source, options, onProgress }),
        stop,
        "Importing photos",
        "Nothing new to import",
        options.review ? openReview : null,
      ),
    syncSource: ({ id, name, review }: Source, bringBack = false) =>
      withProgress(
        (onProgress) => syncSource.mutateAsync({ id, bringBack, onProgress }),
        stop,
        `Syncing ${name}`,
        `Nothing new in ${name}`,
        review ? openReview : null,
      ),
  };
}
