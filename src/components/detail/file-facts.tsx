import { Link } from "@tanstack/react-router";

import { CopyIntoVaultButton } from "@/components/detail/copy-into-vault-button";
import { linkedSource } from "@/lib/originals";
import { useCopiedFrom, type Asset } from "@/lib/api/assets";
import { useSources } from "@/lib/api/sources";
import { homePath } from "@/lib/folder-photos";
import { formatDate } from "@/lib/format";

/** Whether a photo is in the vault or linked, and where it came from. */
export function FileFacts({ asset }: { asset: Asset }) {
  const sources = useSources();
  const copiedFrom = useCopiedFrom(asset);
  const { link } = asset;
  const source = link ? linkedSource(asset, sources) : sources.find(({ id }) => id === copiedFrom?.sourceId);
  const original = link && source ? `${source.path}/${link.path}` : copiedFrom?.path;

  return (
    <section aria-label="File" className="flex flex-col gap-3">
      <h2 className="font-semibold">File</h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-xs [&>dt]:text-muted-foreground">
        <dt>Stored</dt>
        <dd>{link ? "Linked, not in the vault" : "In the vault"}</dd>
        {source && (
          <>
            <dt>From</dt>
            <dd>
              <Link
                to="/sources/$sourceId"
                params={{ sourceId: source.id }}
                className="underline underline-offset-2 hover:text-primary"
              >
                {source.name}
              </Link>
            </dd>
          </>
        )}
        {original && (
          <>
            <dt>{link || copiedFrom?.isFile ? "Original" : "Import folder"}</dt>
            <dd className="font-mono text-[11px] wrap-anywhere">{homePath(original)}</dd>
          </>
        )}
        <dt>Imported</dt>
        <dd>{formatDate(asset.importedAt)}</dd>
      </dl>
      <CopyIntoVaultButton />
    </section>
  );
}
