import { CopyCheckIcon, InfoIcon } from "lucide-react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useReplaceCommand } from "@/hooks/use-replace-command";
import { useKeptCopies } from "@/lib/api/library";
import { useCopies, type SourceState } from "@/lib/api/sources";
import { pluralize } from "@/lib/format";

/** A linked source's photos that the vault has copies of, and replacing those with links. */
export function CopiesNotice({ source }: { source: SourceState }) {
  const { count, replaceable } = useCopies(source);
  const replace = useReplaceCommand(source);
  const kept = Math.min(useKeptCopies(source.id), count);

  return (
    <>
      {count > kept && (
        <Alert>
          <CopyCheckIcon />
          <AlertTitle>{pluralize(count, "photo")} already in your vault</AlertTitle>
          <AlertDescription>
            {count === 1
              ? "It was copied in earlier, so it is not linked."
              : "They were copied in earlier, so they are not linked."}
          </AlertDescription>
          {replaceable > 0 && (
            <AlertAction>
              <Button variant="outline" size="sm" disabled={!replace.enabled} onClick={replace.run}>
                Replace with {count === 1 ? "link" : "links"}
              </Button>
            </AlertAction>
          )}
        </Alert>
      )}
      {kept > 0 && (
        <Alert>
          <InfoIcon />
          <AlertTitle>{pluralize(kept, "copy", "copies")} kept</AlertTitle>
          <AlertDescription>
            {kept === 1
              ? "The original has changed since it was copied in."
              : "The originals have changed since they were copied in."}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
