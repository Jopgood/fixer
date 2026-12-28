import { toast } from "sonner";

import { useImportFolder, type ImportReport, type Progress } from "@/lib/api/library";
import { pluralize } from "@/lib/format";
import { isToastShowing, showProgressToast } from "@/lib/progress-toast";
import { reported } from "@/lib/query-client";
import { pickFolder } from "@/lib/tauri";
import { activityStore } from "@/stores/activity-store";

const IMPORT_TOAST = "import";

function skipped(report: ImportReport) {
  const parts = [
    report.duplicates && `${pluralize(report.duplicates, "duplicate")} skipped`,
    report.videos && `${pluralize(report.videos, "video")} skipped`,
    report.other && `${pluralize(report.other, "other file")} skipped`,
    report.failed.length && `${report.failed.length.toLocaleString()} failed`,
  ];
  return parts.filter(Boolean).join(" · ") || undefined;
}

function showProgress(progress: Progress) {
  activityStore.actions.setProgress(progress);
  if (!progress.total || !isToastShowing(IMPORT_TOAST)) return;
  showProgressToast(IMPORT_TOAST, {
    title: `Importing ${pluralize(progress.total, "photo")}`,
    detail: `${progress.done.toLocaleString()} of ${progress.total.toLocaleString()}`,
    progress,
  });
}

/** Pick a folder and copy it into the vault, with progress across the top and in a toast. */
export function useImportPhotos() {
  const importFolder = useImportFolder();

  return async () => {
    const source = await pickFolder("Choose a folder of photos to import").catch(() => null);
    if (!source) return;
    showProgressToast(IMPORT_TOAST, { title: "Importing photos", detail: "Getting ready…" });
    try {
      const report = await importFolder.mutateAsync({
        source,
        onProgress: showProgress,
      });
      const show = report.imported ? toast.success : report.failed.length ? toast.error : toast;
      show(`Imported ${pluralize(report.imported, "photo")}`, {
        description: skipped(report),
        closeButton: true,
      });
    } catch {
      reported();
    } finally {
      toast.dismiss(IMPORT_TOAST);
      activityStore.actions.setProgress(null);
    }
  };
}
