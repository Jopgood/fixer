import { toast } from "sonner";

import { TrashConfirmDialog } from "@/components/browser/trash-confirm-dialog";
import { useLastValue } from "@/hooks/use-last-value";
import { useDeletedAssets } from "@/lib/api/assets";
import { useDeleteOriginal } from "@/lib/api/recently-deleted";
import { reported } from "@/lib/query-client";
import { selectionStore } from "@/stores/selection-store";
import { uiStore, useUi } from "@/stores/ui-store";

const DESCRIPTIONS = {
  here: "The file will be moved to the Trash. If cloud storage syncs this folder, it is deleted there too. Fixer has no other copy.",
  onlineOnly:
    "The file will be deleted from your cloud storage and all synced devices. Fixer has no other copy.",
  missing: "The original was not found. Its tags and ratings will be moved to the Trash.",
};

export function DeleteOriginalDialog() {
  const requested = useUi((s) => s.deleteOriginalRequest);
  const photo = useDeletedAssets().find(({ id }) => id === requested) ?? null;
  const shown = useLastValue(photo);
  const { mutateAsync } = useDeleteOriginal();
  const name = shown?.originalFilename;

  const confirm = () => {
    if (!photo) return;
    selectionStore.actions.clear();
    mutateAsync(photo.id)
      .then(({ failed }) => {
        if (failed.length) toast.error(`${name} couldn't be moved to the Trash`, { description: failed[0] });
        else toast.success(`${name} moved to the Trash.`);
      })
      .catch(reported);
  };

  return (
    <TrashConfirmDialog
      open={photo !== null}
      title={`Delete the original of ${name}?`}
      description={DESCRIPTIONS[shown?.link?.original ?? "here"]}
      action="Delete the original"
      onConfirm={confirm}
      onClose={uiStore.actions.dismissDeleteOriginal}
    />
  );
}
