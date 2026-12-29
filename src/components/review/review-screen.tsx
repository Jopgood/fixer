import { Link, useNavigate } from "@tanstack/react-router";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { OptionSelect } from "@/components/option-select";
import { ReviewFinished } from "@/components/review/review-finished";
import { ReviewGrid } from "@/components/review/review-grid";
import { ReviewOneByOne } from "@/components/review/review-one-by-one";
import { ReviewSimilar } from "@/components/review/review-similar";
import { ReviewViewSwitch } from "@/components/review/review-view-switch";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useReview } from "@/hooks/use-review";
import { useReviewHotkeys } from "@/hooks/use-review-hotkeys";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { useReviewSearch } from "@/hooks/use-review-search";
import { batchLabel, undecidedIn, type ReviewBatch } from "@/lib/review";

/** One import, to keep, remove or skip its photos: many at once in a grid, one by one, or by those that look alike. */
export function ReviewScreen({ batch }: { batch: ReviewBatch }) {
  useReviewHotkeys();
  const navigate = useNavigate();
  const { batches, current } = useReview();
  const { photos, counts } = useReviewPhotos();
  const { view } = useReviewSearch();

  const choices = batches.filter((other) => other === batch || undecidedIn(other) > 0);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BrowserTopbar crumbs={{ section: "To review", page: batchLabel(batch) }}>
        {choices.length > 1 && (
          <OptionSelect
            label="Import to review"
            value={batch.importedAt}
            options={choices.map((choice) => ({
              value: choice.importedAt,
              label: `${batchLabel(choice)} (${undecidedIn(choice).toLocaleString()})`,
            }))}
            onValueChange={(importedAt) =>
              void navigate({
                to: "/review/$importedAt",
                params: { importedAt },
                search: ({ view, alike }) => ({ view, alike }),
              })
            }
            // Focused, it would take the next K, X or S for itself.
            onCloseAutoFocus={(event) => event.preventDefault()}
          />
        )}
        <ReviewViewSwitch />
        <Button variant="ghost" asChild>
          <Link to="/photos">Done</Link>
        </Button>
      </BrowserTopbar>
      <Progress
        aria-label="Reviewed"
        value={(100 * (photos.length - counts.waiting)) / photos.length}
        className="h-0.5 flex-none rounded-none bg-transparent"
      />
      {view === "grid" ? (
        <ReviewGrid key={batch.importedAt} />
      ) : view === "similar" ? (
        <ReviewSimilar batch={batch} />
      ) : current ? (
        <ReviewOneByOne current={current} />
      ) : (
        <ReviewFinished batch={batch} />
      )}
    </div>
  );
}
