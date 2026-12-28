import { toast } from "sonner";

import { TrashConfirmDialog } from "@/components/browser/trash-confirm-dialog";
import { useLastValue } from "@/hooks/use-last-value";
import { useDeleteForGood } from "@/lib/api/recently-deleted";
import { pluralize } from "@/lib/format";
import { reported } from "@/lib/query-client";
import { selectionStore } from "@/stores/selection-store";
import { uiStore, useUi } from "@/stores/ui-store";

export function DeleteForGoodDialog() {
  const ids = useUi((s) => s.deleteForGoodRequest);
  const shown = useLastValue(ids);
  const { mutateAsync } = useDeleteForGood();

  const confirm = () => {
    if (!ids) return;
    selectionStore.actions.clear();
    mutateAsync(ids)
      .then(({ deleted, failed }) => {
        if (deleted) toast.success(`Moved ${pluralize(deleted, "photo")} to the Trash`);
        if (failed.length) {
          toast.error(`${pluralize(failed.length, "photo")} couldn't be moved to the Trash`, {
            description: failed[0],
          });
        }
      })
      .catch(reported);
  };

  return (
    <TrashConfirmDialog
      open={ids !== null}
      title={`Delete ${pluralize(shown?.length ?? 0, "photo")} for good?`}
      description="The files move to the Mac's Trash. Fixer can't restore them after that."
      action="Move to Trash"
      onConfirm={confirm}
      onClose={uiStore.actions.dismissDeleteForGood}
    />
  );
}
