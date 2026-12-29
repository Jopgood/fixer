import { Link } from "@tanstack/react-router";

import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { useFinishReview } from "@/hooks/use-finish-review";
import { useReview } from "@/hooks/use-review";
import { progressText, reviewedPercent, startedText, undecidedIn, type Review } from "@/lib/review";
import { fileSrc } from "@/lib/tauri";
import { cn } from "@/lib/utils";

/** An open review, and how far through it is. */
export function ReviewListRow({ review }: { review: Review }) {
  const { countsOf } = useReview();
  const { done } = useFinishReview();
  const counts = countsOf(review);
  const undecided = undecidedIn(counts);
  const cover = review.photos.find((photo) => !photo.deletedAt && photo.thumb)?.thumb;

  return (
    <Item role="listitem" className="rounded-none px-5">
      <ItemMedia className="relative h-14 w-21">
        <span aria-hidden className="absolute inset-x-1.5 -top-1 h-3 rounded-t bg-foreground/20" />
        <span className="relative size-full overflow-hidden rounded bg-muted">
          {cover && (
            <img src={fileSrc(cover)} alt="" draggable={false} className="block size-full object-cover" />
          )}
        </span>
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="max-w-full">
          <span className="truncate">{review.name}</span>
        </ItemTitle>
        <ItemDescription className="truncate">{startedText(review)}</ItemDescription>
        <Progress
          aria-label={`${review.name}: reviewed`}
          value={reviewedPercent(counts)}
          className="mt-1 h-0.5 max-w-80"
        />
      </ItemContent>
      <span className={cn("tabular-nums", undecided === 0 ? "text-primary" : "text-muted-foreground")}>
        {progressText(counts)}
      </span>
      <ItemActions>
        <Button variant="outline" size="sm" asChild>
          <Link to="/review/$reviewId" params={{ reviewId: review.id }}>
            {counts.waiting === review.photos.length && undecided > 0 ? "Start" : "Continue"}
          </Link>
        </Button>
        <Button variant={undecided === 0 ? "default" : "outline"} size="sm" onClick={() => done(review)}>
          Done
        </Button>
      </ItemActions>
    </Item>
  );
}
