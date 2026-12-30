import { toast } from "sonner";

import { useReplaceCopies as useReplaceCopiesMutation } from "@/lib/api/library";
import { reported } from "@/lib/query-client";
import { replaceDetail, replaceTitle } from "@/lib/replace-report";
import { activityStore } from "@/stores/activity-store";

/** Link a source's photos in place of the vault's copies, with progress on its page and across the top. */
export function useReplaceCopies() {
  const { mutateAsync } = useReplaceCopiesMutation();
  const { setProgress, setImportProgress } = activityStore.actions;

  return async (sourceId: string) => {
    setImportProgress(null);
    try {
      const report = await mutateAsync({
        sourceId,
        onProgress: (progress) => {
          setProgress(progress);
          setImportProgress(progress);
        },
      });
      const show = report.replaced ? toast.success : report.failed.length ? toast.error : toast;
      show(replaceTitle(report), { description: replaceDetail(report), closeButton: true });
    } catch {
      reported();
    } finally {
      setProgress(null);
    }
  };
}
