import { Spinner } from "@/components/ui/spinner";
import { useActivity } from "@/stores/activity-store";

/** How far a sync is, beside its source in the sidebar. */
export function SyncStatus() {
  const progress = useActivity((s) => s.importProgress);
  if (!progress?.total) return <Spinner aria-label="Syncing" className="size-3 text-muted-foreground" />;
  return (
    <span className="flex-none text-xs text-muted-foreground tabular-nums">
      <span className="sr-only">Syncing </span>
      {Math.floor((100 * progress.done) / progress.total)}%
    </span>
  );
}
