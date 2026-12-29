import { Trash2Icon, Undo2Icon } from "lucide-react";
import { useCallback } from "react";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { ClearOutSelect } from "@/components/browser/clear-out-select";
import { DeleteForGoodDialog } from "@/components/browser/delete-for-good-dialog";
import { DeleteOriginalDialog } from "@/components/browser/delete-original-dialog";
import { PhotoGrid } from "@/components/browser/photo-grid";
import { DeletedMenu } from "@/components/menu/deleted-menu";
import { Button } from "@/components/ui/button";
import { useDeletedCommands } from "@/hooks/use-deleted-commands";
import { useDeletedHotkeys } from "@/hooks/use-deleted-hotkeys";
import { useSelectedPhotos } from "@/hooks/use-selected-photos";
import { useViewAssets } from "@/hooks/use-view-assets";
import type { Asset } from "@/lib/api/assets";
import { useSources } from "@/lib/api/sources";
import { formatDay, pluralize } from "@/lib/format";
import { linkedSource } from "@/lib/originals";

/** Recently Deleted: the shared grid, with ways back to the library or out to the Trash. */
export function DeletedBrowser() {
  useDeletedHotkeys();
  const { visible } = useViewAssets();
  const { ids } = useSelectedPhotos();
  const { restore, deleteForGood, deleteOriginal } = useDeletedCommands();
  const sources = useSources();
  const anyLinked = visible.some(({ link }) => link);

  const captionOf = useCallback(
    (asset: Asset) => {
      const day = formatDay(asset.deletedAt ?? "");
      if (!asset.link) return day;
      const source = linkedSource(asset, sources);
      return `${day} · ${source?.connected ? `Original in ${source.name}` : "Original not connected"}`;
    },
    [sources],
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BrowserTopbar crumbs={{ section: "Library", page: "Recently Deleted" }}>
        <ClearOutSelect />
      </BrowserTopbar>
      {visible.length > 0 && (
        <div className="flex flex-none items-center gap-2 px-5 pt-4">
          <p className="mr-auto max-w-prose text-muted-foreground">
            {pluralize(visible.length, "photo")} hidden from the library. Restoring a photo keeps its tags,
            rating and collections. Deleting for good moves the file to the Trash.
            {anyLinked && " Automatic clear-out does not delete linked originals. Delete them individually."}
          </p>
          {ids.length > 0 && (
            <span className="flex-none text-muted-foreground">{ids.length.toLocaleString()} selected</span>
          )}
          <Button variant="outline" size="sm" disabled={!deleteForGood.enabled} onClick={deleteForGood.run}>
            {deleteForGood.label}
          </Button>
          {deleteOriginal.enabled && (
            <Button variant="outline" size="sm" onClick={deleteOriginal.run}>
              {deleteOriginal.label}
            </Button>
          )}
          <Button size="sm" disabled={!restore.enabled} onClick={restore.run}>
            <Undo2Icon data-icon="inline-start" />
            {restore.label} {ids.length > 0 && ids.length.toLocaleString()}
          </Button>
        </div>
      )}
      <PhotoGrid
        assets={visible}
        header={null}
        empty={{
          Icon: Trash2Icon,
          title: "Nothing deleted",
          description: "Photos you delete stay here until you restore them or delete them for good.",
        }}
        menu={<DeletedMenu />}
        captionOf={captionOf}
        scrollResetKey="deleted"
      />
      <DeleteForGoodDialog />
      <DeleteOriginalDialog />
    </div>
  );
}
