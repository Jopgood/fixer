import { MenuCommands } from "@/components/menu/menu-commands";
import { useDeletedCommands } from "@/hooks/use-deleted-commands";
import { useSelectedPhotos } from "@/hooks/use-selected-photos";
import { pluralize } from "@/lib/format";

/** For the photos selected in Recently Deleted. */
export function DeletedMenu() {
  const { many, ids } = useSelectedPhotos();
  const { restore, deleteForGood, deleteOriginal } = useDeletedCommands();

  return (
    <MenuCommands
      heading={many ? pluralize(ids.length, "photo") : undefined}
      sections={[[restore], [deleteForGood, deleteOriginal]]}
    />
  );
}
