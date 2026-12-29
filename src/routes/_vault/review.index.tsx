import { createFileRoute } from "@tanstack/react-router";
import { SquareCheckIcon } from "lucide-react";

import { BrowserTopbar } from "@/components/browser/browser-topbar";
import { ReviewList } from "@/components/review/review-list";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { useReview } from "@/hooks/use-review";

export const Route = createFileRoute("/_vault/review/")({ component: ReviewsPage });

function ReviewsPage() {
  const { reviews } = useReview();

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <BrowserTopbar crumbs={{ section: "Library", page: "To review" }} />
      {reviews.length > 0 ? (
        <ReviewList reviews={reviews} />
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SquareCheckIcon />
            </EmptyMedia>
            <EmptyTitle>Nothing to review</EmptyTitle>
            <EmptyDescription>
              Choose Review above any list of photos to go through them. Imports and sources can put new
              photos here too.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  );
}
