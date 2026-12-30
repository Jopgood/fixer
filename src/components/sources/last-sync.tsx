import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { useReview } from "@/hooks/use-review";
import type { SourceState, SourceSync } from "@/lib/api/sources";
import { pluralize } from "@/lib/format";
import { added, addedVerb } from "@/lib/import-report";
import { isFromImport, undecidedIn } from "@/lib/review";

/** What the latest sync did, and what it skipped because it was deleted before. */
export function LastSync({ sync, source }: { sync: SourceSync; source: SourceState }) {
  const { reviews, countsOf } = useReview();
  const review = reviews.find((open) => isFromImport(open) && open.startedAt === sync.importedAt);
  const toReview = review ? undecidedIn(countsOf(review)) : 0;

  return (
    <section aria-label="Last sync" className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">
            {pluralize(added(sync), "photo")} {addedVerb(sync)}
          </h2>
          {sync.restored > 0 && (
            <p className="text-muted-foreground">
              {sync.imported > 0 && `${sync.restored.toLocaleString()} restored `}
              {sync.imported > 0 ? "from" : "From"} Recently Deleted.
            </p>
          )}
          {sync.stopped && (
            <p className="text-muted-foreground">
              Stopped before the end. The next sync continues from here.
            </p>
          )}
          {sync.duplicates > 0 && (
            <p className="text-muted-foreground">
              {sync.duplicates.toLocaleString()} {sync.duplicates === 1 ? "was" : "were"} already here.
            </p>
          )}
          {sync.failed.length > 0 && (
            <p className="text-destructive">
              {pluralize(sync.failed.length, "photo")} couldn’t be added: {sync.failed[0]}
            </p>
          )}
        </div>
        {review && toReview > 0 && (
          <Button size="sm" asChild>
            <Link to="/review/$reviewId" params={{ reviewId: review.id }}>
              Review the {toReview === review.photos.length ? "new" : "remaining"} {toReview.toLocaleString()}
            </Link>
          </Button>
        )}
      </div>
      {sync.deleted > 0 && (
        <>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted-foreground">
              {sync.deleted.toLocaleString()} skipped because you deleted {sync.deleted === 1 ? "it" : "them"}{" "}
              before
            </p>
            {source.connected && (
              <Button variant="outline" size="sm" asChild>
                <Link to="/sources/$sourceId/deleted" params={{ sourceId: source.id }}>
                  Bring some back
                </Link>
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
