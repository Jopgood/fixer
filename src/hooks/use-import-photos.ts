import { toast } from "sonner";

import {
  useImportFolder,
  useSyncSource,
  type ImportOptions,
  type ImportReport,
  type Progress,
} from "@/lib/api/library";
import type { Source } from "@/lib/api/sources";
import { added, reportDetail, reportTitle } from "@/lib/import-report";
import { isToastShowing, showProgressToast } from "@/lib/progress-toast";
import { reported } from "@/lib/query-client";
import { activityStore } from "@/stores/activity-store";

const IMPORT_TOAST = "import";

function showProgress(progress: Progress) {
  activityStore.actions.setProgress(progress);
  if (!progress.total || !isToastShowing(IMPORT_TOAST)) return;
  // Each photo counts twice: once looked at, once copied.
  const total = progress.total / 2;
  showProgressToast(IMPORT_TOAST, {
    title: "Importing photos",
    detail: `${Math.floor(progress.done / 2).toLocaleString()} of ${total.toLocaleString()}`,
    progress,
  });
}

async function withProgress(
  start: (onProgress: (progress: Progress) => void) => Promise<ImportReport>,
  nothingNew: string,
) {
  showProgressToast(IMPORT_TOAST, { title: "Importing photos", detail: "Getting ready…" });
  try {
    const report = await start(showProgress);
    const show = added(report) ? toast.success : report.failed.length ? toast.error : toast;
    show(added(report) || report.failed.length ? reportTitle(report) : nothingNew, {
      description: reportDetail(report),
      closeButton: true,
    });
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

  return {
    importPhotos: (source: string, options: ImportOptions) =>
      withProgress(
        (onProgress) => importFolder.mutateAsync({ source, options, onProgress }),
        "Nothing new to import",
      ),
    syncSource: ({ id, name }: Source, bringBack = false) =>
      withProgress(
        (onProgress) => syncSource.mutateAsync({ id, bringBack, onProgress }),
        `Nothing new in ${name}`,
      ),
  };
}
