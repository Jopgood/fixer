import { CopyCheckIcon } from "lucide-react";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useIsStoppingImport, useStopImport } from "@/lib/api/library";
import { useActivity } from "@/stores/activity-store";

/** How far a source's copies are being swapped for links, or its links for copies. */
export function SwapProgress({ verb, note }: { verb: "Copying" | "Replacing"; note: string }) {
  const progress = useActivity((s) => s.importProgress);
  const { mutate: stop } = useStopImport();
  const stopping = useIsStoppingImport();

  return (
    <Alert>
      <CopyCheckIcon />
      <AlertTitle className="tabular-nums">
        {verb}
        {progress && ` ${(progress.done + 1).toLocaleString()} of ${progress.total.toLocaleString()}`}
      </AlertTitle>
      <AlertDescription>{note}</AlertDescription>
      <AlertAction>
        <Button variant="outline" size="sm" disabled={stopping} onClick={() => stop()}>
          {stopping ? "Stopping…" : "Stop"}
        </Button>
      </AlertAction>
      <Progress
        aria-label={`${verb} progress`}
        value={progress?.total ? (100 * progress.done) / progress.total : 0}
        className="col-span-full mt-3 h-1"
      />
    </Alert>
  );
}
