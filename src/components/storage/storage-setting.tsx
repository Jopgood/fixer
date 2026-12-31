import { toast } from "sonner";

import { ConfirmButton } from "@/components/storage/confirm-button";
import { StorageRow } from "@/components/storage/storage-row";
import { Button } from "@/components/ui/button";
import { ItemGroup } from "@/components/ui/item";
import { useLibraryBusy } from "@/lib/api/library";
import { useRemoveSource } from "@/lib/api/sources";
import { useClearStorage, useStorage } from "@/lib/api/storage";
import { homePath } from "@/lib/folder-photos";
import { formatSize, pluralize } from "@/lib/format";
import { reported } from "@/lib/query-client";

/** What Fixer keeps besides photos, and clearing it. */
export function StorageSetting() {
  const storage = useStorage();
  const clear = useClearStorage();
  const removeSource = useRemoveSource();
  const libraryBusy = useLibraryBusy();
  if (!storage) return null;

  const { pictures, kept, oldVaults, disconnected, deletions } = storage;
  const busy = libraryBusy || clear.isPending || removeSource.isPending;
  const run = (work: Promise<void>, done: string) => void work.then(() => toast(done)).catch(reported);

  return (
    <ItemGroup className="w-full rounded-lg border [&>*+*]:rounded-t-none [&>*+*]:border-t-border">
      <StorageRow
        title="Cached pictures"
        note={
          pictures > 0
            ? `${formatSize(pictures)} of previews and full-size pictures, made again when needed.${
                kept > 0 ? ` ${formatSize(kept)} is kept because the originals are not available.` : ""
              }`
            : "No previews or full-size pictures are cached."
        }
      >
        <Button
          variant="outline"
          size="sm"
          disabled={busy || pictures <= kept}
          onClick={() => run(clear.mutateAsync("clear_pictures"), "Cached pictures cleared")}
        >
          Clear
        </Button>
      </StorageRow>
      {oldVaults > 0 && (
        <StorageRow
          title="Other vaults"
          note={`${formatSize(oldVaults)} of cached files from vaults that were not found on this Mac.`}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => run(clear.mutateAsync("clear_old_vaults"), "Cached files cleared")}
          >
            Clear
          </Button>
        </StorageRow>
      )}
      {disconnected.map(({ id, name, path, photos, size }) => (
        <StorageRow
          key={id}
          title={`${name}, disconnected`}
          path={homePath(path)}
          note={`${pluralize(photos, "photo")}. ${formatSize(size)} of tags and ratings.`}
        >
          <ConfirmButton
            label="Erase"
            title={`Erase tags and ratings for ${name}?`}
            description={`The tags and ratings of ${pluralize(photos, "photo")} move to the Trash. Original files are not deleted. If you add this folder again, photos you deleted come back.`}
            disabled={busy}
            onConfirm={() => run(removeSource.mutateAsync({ id, forget: true }), "Tags and ratings erased")}
          />
        </StorageRow>
      ))}
      <StorageRow
        title="Remembered deletions"
        note={
          deletions > 0
            ? `${pluralize(deletions, "photo")} deleted from this vault. Syncs and imports skip ${deletions === 1 ? "it" : "them"}.`
            : "No deleted photos are remembered."
        }
      >
        {deletions > 0 && (
          <ConfirmButton
            label="Forget"
            title={`Forget ${pluralize(deletions, "deleted photo")}?`}
            description={`Syncs and imports will no longer skip ${deletions === 1 ? "it" : "them"}. No files are deleted.`}
            disabled={busy}
            onConfirm={() => run(clear.mutateAsync("forget_deletions"), "Deleted photos forgotten")}
          />
        )}
      </StorageRow>
    </ItemGroup>
  );
}
