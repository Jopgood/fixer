import { Link } from "@tanstack/react-router";
import { Trash2Icon, XIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useImportPhotos } from "@/hooks/use-import-photos";
import { useLibraryBusy } from "@/lib/api/library";
import type { SourceState } from "@/lib/api/sources";
import { pluralize } from "@/lib/format";
import { activityStore } from "@/stores/activity-store";

/** After a sync that brought in nothing because its photos were deleted before. */
export function SkippedNotice({ source, count }: { source: SourceState; count: number }) {
  const { syncSource } = useImportPhotos();
  const busy = useLibraryBusy();

  return (
    <Alert>
      <Trash2Icon />
      <AlertTitle>{pluralize(count, "photo")} skipped</AlertTitle>
      <AlertDescription className="gap-3">
        {count === 1 ? "It was" : "They were"} deleted from this vault before.
        {source.connected && (
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={() => void syncSource(source, true)}>
              {source.linked ? "Link" : "Import"} {count === 1 ? "it" : "all"}
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link to="/sources/$sourceId/deleted" params={{ sourceId: source.id }}>
                Choose photos
              </Link>
            </Button>
          </div>
        )}
      </AlertDescription>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Dismiss"
        className="absolute top-2 right-2"
        onClick={() => activityStore.actions.setSkipped(null)}
      >
        <XIcon />
      </Button>
    </Alert>
  );
}
