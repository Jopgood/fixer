import { toast } from "sonner";

import { useImportFolder, type ImportReport } from "@/lib/api/library";
import { useMarkFolderAsRoll } from "@/lib/api/rolls";
import { pluralize } from "@/lib/format";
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
 * Film scans arrive as plain photos; the result offers to make them a roll,
 * because Fixer never guesses that from folder names.
 */
export function useImportPhotos() {
  const importFolder = useImportFolder();
  const markFolderAsRoll = useMarkFolderAsRoll();

  const makeRoll = (folder: string) =>
    markFolderAsRoll
      .mutateAsync(folder)
      .then((count) =>
        toast.success(
          `Made ${pluralize(count, "roll")}. Fill in the film stock to finish ${count === 1 ? "it" : "them"}.`,
        ),
      )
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
