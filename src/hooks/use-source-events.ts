import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useTauriEvent } from "@/hooks/use-tauri-event";
import { reloadImported, type ImportReport, type Progress } from "@/lib/api/library";
import { sourcesQueryOptions } from "@/lib/api/sources";
import { pluralize } from "@/lib/format";
import { added } from "@/lib/import-report";
import { activityStore } from "@/stores/activity-store";

/** Keep up with sources being plugged in and out, and with the ones that sync by themselves. */
export function useSourceEvents() {
  const queryClient = useQueryClient();

  useTauriEvent("sources-changed", () => void queryClient.invalidateQueries(sourcesQueryOptions));

  useTauriEvent<Progress>("source-progress", activityStore.actions.setImportProgress);

  useTauriEvent<{ name: string; error: string }>("source-sync-failed", ({ name, error }) =>
    toast.error(`Couldn’t sync ${name}`, { description: `${error} Fixer will keep trying.` }),
  );

  useTauriEvent<{ name: string; report: ImportReport }>("source-synced", ({ name, report }) => {
    void reloadImported(queryClient);
    const failed = report.failed.length;
    if (added(report)) toast.success(`Added ${pluralize(added(report), "photo")} from ${name}`);
    if (failed) {
      toast.error(`${pluralize(failed, "photo")} from ${name} couldn’t be copied`, {
        description: report.failed[0],
      });
    }
  });
}
