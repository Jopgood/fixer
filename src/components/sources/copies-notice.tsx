import { CopyCheckIcon, InfoIcon } from "lucide-react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useReplaceCommand } from "@/hooks/use-replace-command";
import { useIsStoppingImport, useKeptCopies, useReplacingSourceId, useStopImport } from "@/lib/api/library";
import { useCopies, type SourceState } from "@/lib/api/sources";
import { pluralize } from "@/lib/format";
import { useActivity } from "@/stores/activity-store";

/** A linked source's photos that the vault has copies of, and replacing those with links. */
export function CopiesNotice({ source }: { source: SourceState }) {
  const { count, replaceable } = useCopies(source);
  const replace = useReplaceCommand(source);
  const replacing = useReplacingSourceId() === source.id;
  const progress = useActivity((s) => s.importProgress);
  const { mutate: stop } = useStopImport();
  const stopping = useIsStoppingImport();
  const kept = Math.min(useKeptCopies(source.id), count);

  if (replacing) {
    return (
      <Alert>
        <CopyCheckIcon />
        <AlertTitle className="tabular-nums">
          {progress
            ? `Replacing ${(progress.done + 1).toLocaleString()} of ${progress.total.toLocaleString()}`
            : "Replacing copies"}
        </AlertTitle>
        <AlertDescription>Checking each original before its copy is moved to the Trash.</AlertDescription>
        <AlertAction>
          <Button variant="outline" size="sm" disabled={stopping} onClick={() => stop()}>
            {stopping ? "Stopping…" : "Stop"}
          </Button>
        </AlertAction>
        <Progress
          aria-label="Replacing progress"
          value={progress?.total ? (100 * progress.done) / progress.total : 0}
          className="col-span-full mt-3 h-1"
        />
      </Alert>
    );
  }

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
              ? "It is not identical to its original."
              : "They are not identical to their originals."}
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
