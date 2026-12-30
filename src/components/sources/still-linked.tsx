import { LinkIcon } from "lucide-react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useCopyLinks } from "@/hooks/use-copy-links";
import type { Asset } from "@/lib/api/assets";
import { useLibraryBusy } from "@/lib/api/library";
import type { SourceState } from "@/lib/api/sources";
import { pluralize } from "@/lib/format";
import { copyable } from "@/lib/originals";

/** The photos a source linked before it was set to copy them. */
export function StillLinked({ source, assets }: { source: SourceState; assets: Asset[] }) {
  const { ask } = useCopyLinks();
  const busy = useLibraryBusy();
  const canCopy = copyable(assets, [source]).length > 0;

  return (
    <Alert>
      <LinkIcon />
      <AlertTitle>{pluralize(assets.length, "photo")} still linked</AlertTitle>
      <AlertDescription>
        {canCopy
          ? "New photos are copied into your vault. Earlier ones are not in it yet."
          : assets.length === 1
            ? "The original is missing. It can be copied when the file is back in the folder."
            : "The originals are missing. They can be copied when the files are back in the folder."}
      </AlertDescription>
      {canCopy && (
        <AlertAction>
          <Button variant="outline" size="sm" disabled={busy} onClick={() => void ask({ source: source.id })}>
            Copy into the vault
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
}
