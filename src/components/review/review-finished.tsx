import { Link } from "@tanstack/react-router";
import { CheckIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { useReview } from "@/hooks/use-review";
import { useReviewCommands } from "@/hooks/use-review-commands";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { pluralize } from "@/lib/format";
import { batchLabel, undecidedIn, type ReviewBatch } from "@/lib/review";

/** Every photo has been looked at; any that were skipped can still be gone back to. */
export function ReviewFinished({ batch }: { batch: ReviewBatch }) {
  const { batches } = useReview();
  const { goThroughSkipped, keepRest, undo } = useReviewCommands();
  const { kept, removed, skipped } = useReviewPhotos().counts;
  const upNext = batches.find((other) => other !== batch && undecidedIn(other) > 0);

  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <CheckIcon />
        </EmptyMedia>
        <EmptyTitle>
          {skipped
            ? `${pluralize(skipped, "skipped photo")} left`
            : `${pluralize(batch.photos.length, "photo")} reviewed`}
        </EmptyTitle>
        <EmptyDescription>
          {kept.toLocaleString()} kept, {removed.toLocaleString()} removed.
          {removed > 0 && (
            <>
              {" "}
              Removed photos are in <Link to="/deleted">Recently Deleted</Link>.
            </>
          )}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <div className="flex flex-wrap justify-center gap-2">
          {undo.enabled && (
            <Button variant="ghost" onClick={undo.run}>
              {undo.label}
            </Button>
          )}
          {skipped > 0 ? (
            <>
              <Button variant="outline" onClick={keepRest.run}>
                {skipped === 1 ? "Keep it" : "Keep them all"}
              </Button>
              <Button onClick={goThroughSkipped.run}>
                {skipped === 1 ? "Go back to it" : "Go through them"}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" asChild>
                <Link to="/photos">All photos</Link>
              </Button>
              {upNext && (
                <Button asChild>
                  <Link
                    to="/review/$importedAt"
                    params={{ importedAt: upNext.importedAt }}
                    search={({ view, alike }) => ({ view, alike })}
                  >
                    Review {batchLabel(upNext)}
                  </Link>
                </Button>
              )}
            </>
          )}
        </div>
      </EmptyContent>
    </Empty>
  );
}
