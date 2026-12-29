import { Link } from "@tanstack/react-router";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { ReviewGrid } from "@/components/review/review-grid";
import { ReviewOneByOne } from "@/components/review/review-one-by-one";
import { ReviewSimilar } from "@/components/review/review-similar";
import { ReviewViewSwitch } from "@/components/review/review-view-switch";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useFinishReview } from "@/hooks/use-finish-review";
import { useReview } from "@/hooks/use-review";
import { useReviewHotkeys } from "@/hooks/use-review-hotkeys";
import { useReviewPhotos } from "@/hooks/use-review-photos";
import { useReviewSearch } from "@/hooks/use-review-search";
import { reviewedPercent, undecidedIn, type Review } from "@/lib/review";

/** Photos to keep, remove or skip: many at once in a grid, one by one, or by those that look alike. */
export function ReviewScreen({ review }: { review: Review }) {
  useReviewHotkeys();
  const { current } = useReview();
  const { counts } = useReviewPhotos();
  const { view } = useReviewSearch();
  const { done } = useFinishReview();

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BrowserTopbar crumbs={{ section: <Link to="/review">To review</Link>, page: review.name }}>
        <ReviewViewSwitch />
        <Button
          size="sm"
          variant={undecidedIn(counts) === 0 ? "default" : "outline"}
          onClick={() => done(review)}
        >
          Done
        </Button>
      </BrowserTopbar>
      <Progress
        aria-label="Reviewed"
        value={reviewedPercent(counts)}
        className="h-0.5 flex-none rounded-none bg-transparent"
      />
      {view === "grid" ? (
        <ReviewGrid key={review.id} />
      ) : view === "similar" ? (
        <ReviewSimilar />
      ) : (
        current && <ReviewOneByOne current={current} />
      )}
    </div>
  );
}
