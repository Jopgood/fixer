import { toast } from "sonner";

import { useImportFolder, useMakeRoll, type ImportReport, type Progress } from "@/lib/api/library";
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

/**
 * Pick a folder and copy it into the vault, with progress across the top and in a toast.
 * Film scans arrive as plain photos; the result offers to make the whole
 * import one roll, because Fixer never guesses rolls from folders.
 */
export function useImportPhotos() {
  const importFolder = useImportFolder();
  const makeRollFrom = useMakeRoll();

  const makeRoll = (folder: string) =>
    makeRollFrom
      .mutateAsync(folder)
      .then(() => toast.success("Made a roll. Fill in the film stock to finish it."))
      .catch(reported);

  return async () => {
    const source = await pickFolder("Choose a folder of photos to import").catch(() => null);
    if (!source) return;
    showProgressToast(IMPORT_TOAST, { title: "Importing photos", detail: "Getting ready…" });
    try {
      const report = await importFolder.mutateAsync({
        source,
        onProgress: showProgress,
      });
      const folder = report.folder;
      const into = folder ? ` into ${folder.split("/").pop()}` : "";
      const show = report.imported ? toast.success : report.failed.length ? toast.error : toast;
      show(`Imported ${pluralize(report.imported, "photo")}${into}`, {
        description: skipped(report),
        duration: folder ? Infinity : undefined,
        closeButton: true,
        action: folder ? { label: "Make a roll", onClick: () => void makeRoll(folder) } : undefined,
      });
    } catch {
      reported();
    } finally {
      toast.dismiss(IMPORT_TOAST);
      activityStore.actions.setProgress(null);
    }
  };
}
