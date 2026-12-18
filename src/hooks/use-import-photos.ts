import { toast } from "sonner";

import { useImportFolder, useMakeRoll, type ImportReport } from "@/lib/api/library";
import { reported } from "@/lib/query-client";
import { pickFolder } from "@/lib/tauri";
import { activityStore } from "@/stores/activity-store";

function summarise(report: ImportReport) {
  const parts = [
    `Imported ${report.imported}`,
    `${report.duplicates} duplicates skipped`,
    `${report.videos} videos skipped`,
    `${report.other} other files skipped`,
  ];
  if (report.failed.length) parts.push(`${report.failed.length} failed`);
  return parts.join(" · ");
}

/**
 * Pick a folder and copy it into the vault, with progress across the top.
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
    try {
      const report = await importFolder.mutateAsync({
        source,
        onProgress: activityStore.actions.setProgress,
      });
      const folder = report.folder;
      toast(summarise(report), {
        duration: folder ? Infinity : undefined,
        closeButton: true,
        action: folder ? { label: "Make a roll", onClick: () => void makeRoll(folder) } : undefined,
      });
    } catch {
      reported();
    } finally {
      activityStore.actions.setProgress(null);
    }
  };
}
