import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useCopyLinks as useCopyLinksMutation, useStopImport, type Progress } from "@/lib/api/library";
import {
  linksQueryOptions,
  sourcesQueryOptions,
  useSetSourceLinked,
  type LinkedPhotos,
} from "@/lib/api/sources";
import { copyDetail, copyTitle, needsConfirming } from "@/lib/copy-report";
import { isToastShowing, showProgressToast } from "@/lib/progress-toast";
import { reported } from "@/lib/query-client";
import { activityStore } from "@/stores/activity-store";
import { uiStore } from "@/stores/ui-store";

const COPY_TOAST = "copy-links";

/** Copy linked photos into the vault. Copying all of a source's has it copy new ones too. */
export function useCopyLinks() {
  const queryClient = useQueryClient();
  const { mutateAsync } = useCopyLinksMutation();
  const { mutateAsync: setLinked } = useSetSourceLinked();
  const { mutateAsync: stopImport } = useStopImport();
  const { setProgress, setImportProgress } = activityStore.actions;

  const copyNewToo = async (id: string) => {
    const source = queryClient.getQueryData(sourcesQueryOptions.queryKey)?.find((one) => one.id === id);
    if (source?.linked) await setLinked({ id, linked: false });
  };

  const copy = async (photos: LinkedPhotos) => {
    let latest: Progress | null = null;
    let stopping = false;
    const show = () =>
      showProgressToast(COPY_TOAST, {
        title: "Copying into your vault",
        detail: latest?.total
          ? `${(latest.done + 1).toLocaleString()} of ${latest.total.toLocaleString()}`
          : undefined,
        progress: latest,
        action: {
          label: stopping ? "Stopping…" : "Stop",
          disabled: stopping,
          onClick: () => {
            stopping = true;
            show();
            void stopImport().catch(reported);
          },
        },
      });

    setImportProgress(null);
    // A whole source shows its progress on its own page.
    if ("photos" in photos) show();
    try {
      if ("source" in photos) await copyNewToo(photos.source);
      const report = await mutateAsync({
        photos,
        onProgress: (progress) => {
          latest = progress;
          setProgress(progress);
          setImportProgress(progress);
          if (isToastShowing(COPY_TOAST)) show();
        },
      });
      const result = report.copied ? toast.success : report.failed.length ? toast.error : toast;
      result(copyTitle(report), { description: copyDetail(report), closeButton: true });
    } catch {
      reported();
    } finally {
      toast.dismiss(COPY_TOAST);
      setProgress(null);
    }
  };

  /** Copy them now, or ask first if there's something to say about it. */
  const ask = async (photos: LinkedPhotos) => {
    try {
      const links = await queryClient.fetchQuery(linksQueryOptions(photos));
      if ("photos" in photos) {
        if (needsConfirming(links)) uiStore.actions.askToCopyLinks({ photos, links });
        else await copy(photos);
      } else if (links.count > 0) {
        uiStore.actions.askToCopyLinks({ photos, links });
      } else {
        await copyNewToo(photos.source);
        toast("New photos will be copied into your vault.");
      }
    } catch {
      reported();
    }
  };

  return { ask, copy };
}
