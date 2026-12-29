import { toast } from "sonner";

import { useEditAssets } from "@/lib/api/assets";
import { pluralize } from "@/lib/format";
import { neighbour } from "@/lib/neighbour";
import { reported } from "@/lib/query-client";
import { closeWithVault } from "@/lib/vault-toasts";
import { selectionStore } from "@/stores/selection-store";

import { useSelectedPhotos } from "@/hooks/use-selected-photos";
import { useViewAssets } from "@/hooks/use-view-assets";

/** Move the selected photos into Recently Deleted, or back out of it. */
export function useMovePhotos() {
  const { visible } = useViewAssets();
  const { focused, ids, targets } = useSelectedPhotos();
  const { mutateAsync } = useEditAssets();

  const setDeleted = (photos: number[], value: boolean) =>
    mutateAsync({ ids: photos, edit: { kind: "deleted", value } });

  /** Before they go, so the loupe carries on to the next photo instead of closing. */
  const focusNeighbour = () => {
    if (!focused) return;
    const next = neighbour(
      visible.map((asset) => asset.id),
      ids,
      focused.id,
    );
    if (next === null) selectionStore.actions.clear();
    else selectionStore.actions.focus(next);
  };

  return {
    remove: () => {
      const linked = targets.filter(({ link }) => link).length;
      focusNeighbour();
      setDeleted(ids, true)
        .then(() =>
          closeWithVault(
            toast(`Moved ${pluralize(ids.length, "photo")} to Recently Deleted`, {
              description:
                linked > 0
                  ? linked === ids.length
                    ? "Original files are not deleted."
                    : "Linked original files are not deleted."
                  : undefined,
              action: { label: "Undo", onClick: () => void setDeleted(ids, false).catch(reported) },
            }),
          ),
        )
        .catch(reported);
    },
    restore: () => {
      focusNeighbour();
      setDeleted(ids, false)
        .then(() => toast.success(`Restored ${pluralize(ids.length, "photo")}`))
        .catch(reported);
    },
  };
}
