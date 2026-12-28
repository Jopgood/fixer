import { toast } from "sonner";

import { useImportFolder, type ImportReport, type Progress } from "@/lib/api/library";
import { pluralize } from "@/lib/format";
import { isToastShowing, showProgressToast } from "@/lib/progress-toast";
import { reported } from "@/lib/query-client";
import { pickFolder } from "@/lib/tauri";
import { closeWithVault } from "@/lib/vault-toasts";
import { activityStore } from "@/stores/activity-store";

const IMPORT_TOAST = "import";

/** Long enough to read what was skipped and decide. */
const OFFER_MS = 20_000;

function skipped(report: ImportReport) {
  const parts = [
    report.duplicates && `${pluralize(report.duplicates, "duplicate")} skipped`,
    report.restored && `${report.restored.toLocaleString()} restored`,
    report.deleted && `${report.deleted.toLocaleString()} deleted before, skipped`,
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

  const run = async (source: string, bringBack: boolean) => {
    showProgressToast(IMPORT_TOAST, { title: "Importing photos", detail: "Getting ready…" });
    try {
      const report = await importFolder.mutateAsync({
        source,
        bringBack,
        onProgress: showProgress,
      });
      const show =
        report.imported || report.restored ? toast.success : report.failed.length ? toast.error : toast;
      closeWithVault(
        show(`Imported ${pluralize(report.imported, "photo")}`, {
          description: skipped(report),
          closeButton: true,
          ...(report.deleted && {
            action: { label: "Bring back", onClick: () => void run(source, true) },
            duration: OFFER_MS,
          }),
        }),
      );
    } catch {
      reported();
    } finally {
      toast.dismiss(IMPORT_TOAST);
      activityStore.actions.setProgress(null);
    }
  };

  return async () => {
    const source = await pickFolder("Choose a folder of photos to import").catch(() => null);
    if (source) await run(source, false);
  };
}
