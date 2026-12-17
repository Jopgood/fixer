import { toast } from "sonner";

import { useRunSuggestions, useSuggestEstimate, type SuggestReport } from "@/lib/api/suggestions";
import { pluralize } from "@/lib/format";
import { reported } from "@/lib/query-client";
import { activityStore } from "@/stores/activity-store";
import { uiStore } from "@/stores/ui-store";

function announce(report: SuggestReport) {
  const parts = [`Suggestions ready for ${pluralize(report.done, "frame")}`];
  if (report.failed) parts.push(`${report.failed} failed: ${report.error}`);
  if (report.cancelled) parts.push("stopped");
  const message = parts.join(" · ");
  if (report.failed && !report.done) toast.error(message);
  else toast(message);
}

/**
 * AI tagging in two steps. `ask` fetches the count and cost and opens the
 * confirmation; nothing leaves the Mac until the person says `send`.
 */
export function useSuggestFlow() {
  const estimate = useSuggestEstimate();
  const runSuggestions = useRunSuggestions();

  const ask = (ids: number[], again = false) =>
    estimate
      .mutateAsync({ ids, again })
      .then((result) => uiStore.actions.askToSuggest({ ids, again, estimate: result }))
      .catch(reported);

  const send = (ids: number[], again: boolean) => {
    uiStore.actions.dismissSuggestRequest();
    activityStore.actions.startSuggesting();
    return runSuggestions
      .mutateAsync({
        ids,
        again,
        onProgress: (progress) => {
          activityStore.actions.setProgress(progress);
          if (!progress.error) activityStore.actions.markArrived(progress.id);
        },
      })
      .then(announce)
      .catch(reported)
      .finally(activityStore.actions.finishSuggesting);
  };

  return { ask, send };
}
