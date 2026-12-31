import { StorageChoice } from "@/components/sources/storage-choice";
import { useSourceStorage } from "@/hooks/use-source-storage";
import type { Asset } from "@/lib/api/assets";
import { useLibraryBusy } from "@/lib/api/library";
import type { SourceState } from "@/lib/api/sources";
import { placeNoun } from "@/lib/folder-photos";
import { formatSize } from "@/lib/format";
import { totalSize } from "@/lib/originals";

/** Whether a source's photos are copied or linked, and how many are which. */
export function SourceStorage({
  source,
  linked,
  copied,
}: {
  source: SourceState;
  linked: Asset[];
  copied: number;
}) {
  const setLinked = useSourceStorage(source);
  const busy = useLibraryBusy();
  const size = totalSize(linked);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-semibold">Photos</h2>
      {source.memoryCard ? (
        <p className="text-muted-foreground">Photos on memory cards are always copied into the vault.</p>
      ) : (
        <StorageChoice
          linked={source.linked}
          disabled={busy}
          onChange={setLinked}
          copyNote={`Deleting files from this ${placeNoun(source.path)} does not affect your vault.`}
          linkNote="These photos are not backed up by Fixer."
        />
      )}
      {linked.length > 0 && (
        <p className="text-muted-foreground">
          {linked.length.toLocaleString()} linked{size > 0 && ` (${formatSize(size)})`}
          {copied > 0 && `, ${copied.toLocaleString()} in your vault`}.
        </p>
      )}
    </section>
  );
}
