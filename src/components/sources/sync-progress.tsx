import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useIsStoppingImport, useStopImport } from "@/lib/api/library";
import { progressDetail } from "@/lib/import-report";
import { useActivity } from "@/stores/activity-store";

/** On a source's page while it syncs. */
export function SyncProgress() {
  const progress = useActivity((s) => s.importProgress);
  const { mutate: stop } = useStopImport();
  const stopping = useIsStoppingImport();

  return (
    <section aria-label="Syncing" className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Syncing</h2>
          <p className="text-muted-foreground tabular-nums">{progressDetail(progress)}</p>
        </div>
        <Button variant="outline" size="sm" disabled={stopping} onClick={() => stop()}>
          {stopping ? "Stopping…" : "Stop"}
        </Button>
      </div>
      <Progress
        aria-label="Sync progress"
        value={progress?.total ? (100 * progress.done) / progress.total : 0}
        className="h-1"
      />
      <p className="text-muted-foreground">
        You can carry on using Fixer. If you stop, the photos already copied stay and the next sync picks up
        from there.
      </p>
    </section>
  );
}
